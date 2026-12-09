import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createApp } from './server/createApp.ts';
import { initAppInsights } from './server/services/appInsights.ts';
import { initBlobStorage } from './server/services/blobStorage.ts';
import { loadAzureSecrets } from './server/services/keyVault.ts';
import { LocalRepository } from './server/services/localRepository.ts';
import { AzureSqlRepository, isAzureSqlConfigured } from './server/services/sqlDatabase.ts';
import type { DatabaseRepository } from './server/types.ts';

async function bootstrapServer(): Promise<void> {
  // 1. Hydrate secrets from Azure Key Vault when AZURE_KEY_VAULT_URL is configured
  await loadAzureSecrets();

  // 2. Initialize Azure Application Insights telemetry when connection string is set
  initAppInsights();

  // 3. Initialize Azure Blob Storage (or local /uploads fallback)
  await initBlobStorage();

  // 4. Initialize Azure SQL Database (or local development JSON repository fallback)
  const sqlConfigured = isAzureSqlConfigured();
  let repo: DatabaseRepository;

  if (sqlConfigured) {
    const azureRepo = new AzureSqlRepository();
    try {
      await azureRepo.init();
      repo = azureRepo;
    } catch (err) {
      console.warn(
        '[Azure SQL Database] Connection failed; falling back to local development store.',
        err instanceof Error ? err.message : ''
      );
      repo = new LocalRepository();
      await repo.init();
    }
  } else {
    repo = new LocalRepository();
    await repo.init();
    console.log('[ShopZone Storage] Running with local development repository (Azure SQL not configured).');
  }

  const app = createApp(repo, sqlConfigured);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`ShopZone Azure Cloud Store listening on http://localhost:${port}`);
  });
}

bootstrapServer().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
