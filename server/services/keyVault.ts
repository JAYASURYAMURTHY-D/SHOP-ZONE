import { DefaultAzureCredential } from '@azure/identity';
import { SecretClient } from '@azure/keyvault-secrets';

export interface KeyVaultStatus {
  configured: boolean;
  connected: boolean;
  vaultUrlConfigured: boolean;
  loadedSecretsCount: number;
}

const SECRET_TO_ENV_MAP: Record<string, string> = {
  AzureSqlConnectionString: 'AZURE_SQL_CONNECTION_STRING',
  AzureSqlPassword: 'AZURE_SQL_PASSWORD',
  AzureStorageConnectionString: 'AZURE_STORAGE_CONNECTION_STRING',
  AppInsightsConnectionString: 'APPLICATIONINSIGHTS_CONNECTION_STRING',
  RazorpayKeyId: 'RAZORPAY_KEY_ID',
  RazorpayKeySecret: 'RAZORPAY_KEY_SECRET',
  StripeSecretKey: 'STRIPE_SECRET_KEY',
  SessionSecret: 'SESSION_SECRET',
  AdminBootstrapPassword: 'ADMIN_BOOTSTRAP_PASSWORD',
};

let status: KeyVaultStatus = {
  configured: false,
  connected: false,
  vaultUrlConfigured: false,
  loadedSecretsCount: 0,
};

export function getKeyVaultStatus(): KeyVaultStatus {
  return { ...status };
}

/**
 * Loads application secrets from Azure Key Vault using Managed Identity / DefaultAzureCredential.
 * Falls back gracefully to environment variables when AZURE_KEY_VAULT_URL is unset.
 */
export async function loadAzureSecrets(): Promise<KeyVaultStatus> {
  const vaultUrl = (process.env.AZURE_KEY_VAULT_URL || '').trim();
  if (!vaultUrl) {
    status = {
      configured: false,
      connected: false,
      vaultUrlConfigured: false,
      loadedSecretsCount: 0,
    };
    return getKeyVaultStatus();
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(vaultUrl);
  } catch {
    console.warn('[Azure Key Vault] Invalid AZURE_KEY_VAULT_URL format; skipping Key Vault hydration.');
    return getKeyVaultStatus();
  }

  if (parsedUrl.protocol !== 'https:' || !parsedUrl.hostname.endsWith('.vault.azure.net')) {
    console.warn('[Azure Key Vault] Unexpected vault host; expected https://<vault>.vault.azure.net.');
    return getKeyVaultStatus();
  }

  status.configured = true;
  status.vaultUrlConfigured = true;

  try {
    const credential = new DefaultAzureCredential();
    const client = new SecretClient(parsedUrl.toString(), credential);
    let loadedCount = 0;

    for (const [secretName, envKey] of Object.entries(SECRET_TO_ENV_MAP)) {
      if (process.env[envKey]) {
        continue;
      }
      try {
        const secret = await client.getSecret(secretName);
        if (secret?.value) {
          process.env[envKey] = secret.value;
          loadedCount += 1;
        }
      } catch {
        // Individual optional secret may not be present in vault; continue cleanly
      }
    }

    status.connected = true;
    status.loadedSecretsCount = loadedCount;
    console.log(`[Azure Key Vault] Connected. Hydrated ${loadedCount} secret(s) via Managed Identity.`);
  } catch (err) {
    status.connected = false;
    console.warn(
      '[Azure Key Vault] Unable to connect using DefaultAzureCredential. Using environment fallback.',
      err instanceof Error ? err.message : ''
    );
  }

  return getKeyVaultStatus();
}
