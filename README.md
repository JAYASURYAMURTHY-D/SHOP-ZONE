# ShopZone – Azure Cloud-Powered E-Commerce Application

**ShopZone (Secure Cloud Store)** is a full-stack, cloud-native e-commerce application architected for **Microsoft Azure**. It upgrades the original ShopZone storefront into a production-oriented Node.js + Express + React + TypeScript application backed by **Azure App Service**, **Azure SQL Database**, **Azure Blob Storage**, **Azure Key Vault**, and **Azure Application Insights**, with automated CI/CD via **GitHub Actions (OIDC)**.

---

## 1. Azure Cloud Architecture

```
                         ┌───────────────────────────┐
                         │     Customer / Admin      │
                         │      Web Browser SPA      │
                         └─────────────┬─────────────┘
                                       │ HTTPS
                                       ▼
                         ┌───────────────────────────┐
                         │     Azure App Service     │
                         │  (Node.js 22 / Express)   │
                         │  server.js + React dist/  │
                         └─┬───────┬───────┬───────┬─┘
                           │       │       │       │
        ┌──────────────────┘       │       │       └──────────────────┐
        ▼ (Managed Identity)       ▼       ▼                          ▼
┌───────────────┐   ┌──────────────────┐ ┌──────────────────┐ ┌───────────────────┐
│Azure Key Vault│   │Azure SQL Database│ │Azure Blob Storage│ │Application Insights│
│               │   │                  │ │                  │ │                   │
│• DB Strings   │   │• Users & Roles   │ │• Product Images  │ │• HTTP Requests    │
│• API Secrets  │   │• Categories      │ │• Secure Upload & │ │• Exceptions       │
│• Session Keys │   │• Products        │ │  Streaming Proxy │ │• Checkout Events  │
└───────────────┘   │• Orders & Txns   │ └──────────────────┘ └───────────────────┘
                    └──────────────────┘
```

### Architecture Flow (Mermaid)

```mermaid
flowchart LR
    Browser[Customer & Admin Browser] -->|HTTPS| AppService[Azure App Service\nNode.js + Express]
    AppService -->|Parameterized mssql Queries| AzureSQL[(Azure SQL Database)]
    AppService -->|Upload & Stream Media| BlobStorage[(Azure Blob Storage)]
    AppService -->|Managed Identity| KeyVault[(Azure Key Vault)]
    AppService -->|Telemetry & Exceptions| AppInsights[Azure Application Insights]
    AppService -->|Test Mode REST API| PaymentGW[Razorpay / Stripe Test Gateways]
```

---

## 2. Azure Services vs. Local Development Mode

| Service | Production (Azure Subscription Required) | Local Development (No Azure Credentials Needed) |
| :--- | :--- | :--- |
| **Hosting** | **Azure App Service** (Linux Node 22 LTS) | Local Express + Vite dev server (`npm run dev`) |
| **Database** | **Azure SQL Database** (`mssql` parameterized T-SQL) | Local JSON store (`data/shopzone.db.json`, auto-seeded) |
| **Media Storage** | **Azure Blob Storage** (`@azure/storage-blob`) | Local `/uploads` directory with path-confined serving |
| **Secrets** | **Azure Key Vault** (`@azure/keyvault-secrets` + Managed Identity) | `.env` file / environment variables |
| **Monitoring** | **Azure Application Insights** (`applicationinsights`) | Structured server console logging |
| **Payments** | **Razorpay Test API** / **Stripe Test API** (when test keys set) | Clearly labeled **Simulated Demo Mode** |

> **Note:** Provisioning live Azure resources requires an active Microsoft Azure subscription. All Azure SDK integrations are implemented in `server/services/` and activate automatically when configured.

---

## 3. Core Features Preserved & Upgraded

- **ShopZone Branding & UI**: Preserves the dark slate (`#020617` / `#0f172a`), gold (`#facc15`), and indigo (`#6366f1`) aesthetic, category sections (`Electronics`, `Accessories`, `Fashion`, `Home & Lifestyle`, `Gadgets`), and all 20 original products.
- **Secure Authentication & RBAC**:
  - Customer Registration (`POST /api/auth/register`) & Sign In (`POST /api/auth/login`).
  - Passwords hashed with Node `crypto.scryptSync` + per-user random salt and verified with `crypto.timingSafeEqual`.
  - Signed `Authorization: Bearer` tokens stored in React memory (never `localStorage`).
  - **First-Run Admin Setup**: If `ADMIN_BOOTSTRAP_PASSWORD` is unset and no admin exists yet, an inline **Admin Setup** tab lets you claim the initial administrator account once and then locks automatically.
- **Admin Dashboard**:
  - Add, edit, and remove products.
  - Upload product images directly to **Azure Blob Storage** (`POST /api/upload`).
  - View customer orders and update fulfillment status (`Pending`, `Confirmed`, `Processing`, `Shipped`, `Delivered`, `Cancelled`).
  - Inspect active Azure service integration status.
- **Cart & Checkout**:
  - Slide-out cart drawer with quantity controls and server-side price/stock validation.
  - Supports **Razorpay Test Mode** (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`) and **Stripe Test Mode** (`STRIPE_SECRET_KEY`), or clearly labeled **Simulated Demo Mode** when test keys are absent.

---

## 4. Project Structure

```text
├── .github/workflows/
│   └── azure-deploy.yml       # GitHub Actions CI/CD (OIDC + Web App deploy)
├── database/
│   ├── schema.sql             # Azure SQL T-SQL relational schema
│   └── seed.sql               # Categories & 20 ShopZone products seed script
├── public/images/products/    # Original 20 ShopZone product images
├── server/
│   ├── createApp.ts           # Express REST API, validation, RBAC, error handler
│   ├── types.ts               # Backend domain & Azure status types
│   └── services/
│       ├── appInsights.ts     # Azure Application Insights integration
│       ├── blobStorage.ts     # Azure Blob Storage upload & streaming proxy
│       ├── keyVault.ts        # Azure Key Vault Managed Identity hydration
│       ├── localRepository.ts # Local dev repository fallback
│       ├── payments.ts        # Razorpay & Stripe test API + simulated fallback
│       ├── security.ts        # scrypt hashing, HMAC tokens, RBAC middleware
│       └── sqlDatabase.ts     # Parameterized Azure SQL (mssql) repository
├── src/
│   ├── components/            # AuthModal, CartDrawer, AdminDashboard, OrdersModal
│   ├── api.ts                 # Frontend API client (in-memory Bearer token)
│   ├── App.tsx                # ShopZone Storefront & Checkout UI
│   └── types.ts               # Shared frontend TypeScript types
├── server.ts                  # Primary TypeScript server entry point
├── server.js                  # Compiled Node.js bundle for Azure App Service (via npm run build)
├── .deployment                # Azure App Service deployment setting
├── web.config                 # Windows IISNode fallback config
├── .env.example               # Environment variables template
└── package.json               # Dependencies and build/start scripts
```

---

## 5. Running Locally (Without Azure Credentials)

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Create environment file:**
   ```bash
   cp .env.example .env
   ```
   *(Optional)* Set `ADMIN_BOOTSTRAP_EMAIL` and `ADMIN_BOOTSTRAP_PASSWORD` in `.env`, or leave them blank and use the **Admin Setup** button in the UI on first run.
3. **Start the development server:**
   ```bash
   npm run dev
   ```
4. Open `http://localhost:3000`.
5. **Production build verification:**
   ```bash
   npm run lint
   npm run build
   NODE_ENV=production node server.js
   ```

---

## 6. Step-by-Step Deployment via Microsoft Azure Portal

Follow these beginner-friendly steps to deploy **ShopZone** to Microsoft Azure using an active Azure subscription.

### Step A: Create a Resource Group
1. Sign in to the [Microsoft Azure Portal](https://portal.azure.com).
2. Search for **Resource groups** → click **+ Create**.
3. Name it `rg-shopzone-prod`, choose your nearest region (e.g., `Central India` or `East US`), and click **Review + create** → **Create**.

### Step B: Provision Azure SQL Database & Run Schema Scripts
1. Search for **SQL databases** → click **+ Create**.
2. Resource group: `rg-shopzone-prod`.
3. Database name: `shopzone-db`.
4. Click **Create new** under Server:
   - Server name: `shopzone-sql-server-<unique>`
   - Authentication method: **Use SQL authentication** (create admin login & strong password; save them securely).
5. Under **Networking** tab, enable **Allow Azure services and resources to access this server** (`Yes`) and add your current client IP so you can run the SQL scripts.
6. Create the database, open **Query editor (preview)** in the Azure Portal for `shopzone-db`, sign in, and execute:
   1. `database/schema.sql`
   2. `database/seed.sql`

### Step C: Provision Azure Blob Storage
1. Search for **Storage accounts** → click **+ Create**.
2. Resource group: `rg-shopzone-prod`, Storage account name: `shopzonemedia<unique>`, Redundancy: `LRS`.
3. Once created, open **Data storage → Containers** → click **+ Container** and create a private container named `product-images`.
4. Copy the connection string from **Security + networking → Access keys** (or grant your App Service Managed Identity the **Storage Blob Data Contributor** role on the Storage Account).

### Step D: Provision Application Insights
1. Search for **Application Insights** → click **+ Create**.
2. Resource group: `rg-shopzone-prod`, Name: `shopzone-insights`, Resource Mode: **Workspace-based**.
3. After creation, open **Overview** and copy the **Connection String**.

### Step E: Provision Azure Key Vault & Store Secrets
1. Search for **Key vaults** → click **+ Create**.
2. Resource group: `rg-shopzone-prod`, Name: `shopzone-kv-<unique>`, Permission model: **Azure role-based access control (RBAC)**.
3. Once created, copy the **Vault URI** (e.g., `https://shopzone-kv-123.vault.azure.net/`).
4. Under **Objects → Secrets**, add these secrets:
   - `AzureSqlConnectionString` *(your ADO.NET / Node mssql connection string)*
   - `AzureStorageConnectionString` *(from Step C)*
   - `AppInsightsConnectionString` *(from Step D)*
   - `SessionSecret` *(a strong 32+ character random string)*
   - *(Optional)* `RazorpayKeyId`, `RazorpayKeySecret`, `StripeSecretKey` (test mode keys)

### Step F: Create Azure App Service & Enable Managed Identity
1. Search for **App Services** → click **+ Create → Web App**.
2. Resource group: `rg-shopzone-prod`, Name: `shopzone-cloud-store-<unique>`.
3. Publish: **Code**, Runtime stack: **Node 22 LTS**, Operating System: **Linux**.
4. After creation, go to **Settings → Identity → System assigned** → toggle Status to **On** → click **Save**.
5. Go back to your **Azure Key Vault → Access control (IAM) → + Add role assignment**:
   - Role: **Key Vault Secrets User**
   - Assign access to: **Managed identity** → select your Web App.
6. In the Web App, go to **Settings → Environment variables → App settings** and add:
   - `NODE_ENV` = `production`
   - `AZURE_KEY_VAULT_URL` = `https://<your-vault-name>.vault.azure.net/`
   - `AZURE_BLOB_CONTAINER` = `product-images`
7. Under **Settings → Configuration → General settings**, set Startup Command to:
   ```bash
   npm run start:azure
   ```

### Step G: Configure GitHub Actions CI/CD (Azure OIDC)
1. In Azure Portal, open **Microsoft Entra ID → App registrations → + New registration** (e.g., `shopzone-github-oidc`).
2. Under **Certificates & secrets → Federated credentials → + Add credential**, choose **GitHub Actions deploying Azure resources** for your repository and branch `main`.
3. Grant the App Registration the **Contributor** (or **Website Contributor**) role on `rg-shopzone-prod`.
4. In your GitHub repository **Settings → Secrets and variables → Actions**, add:
   - **Secrets**: `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`
   - **Variables**: `AZURE_WEBAPP_NAME` (your Web App name)
5. Push to `main` — GitHub Actions (`.github/workflows/azure-deploy.yml`) will automatically lint, build `dist/` and `server.js`, and deploy to Azure App Service!

---

## 7. Security Safeguards

- Parameterized SQL queries (`mssql` `.input(...)`) across all database operations.
- Server-side `scrypt` password hashing with per-user salts and timing-safe verification.
- In-memory HMAC-SHA256 `Authorization: Bearer` tokens (no credentials or tokens stored in `localStorage`).
- Role-based access control (`admin` vs `customer`) enforced on all privileged backend endpoints.
- Validated image uploads (MIME type allowlist, 5MB limit) streamed safely from Azure Blob Storage without exposing storage access keys to the frontend.
- Security HTTP headers via `helmet` and server-side authoritative price/stock verification on checkout.
