import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import multer from 'multer';
import { getAppInsightsStatus, trackEvent, trackException } from './services/appInsights.ts';
import {
  fetchBlobStream,
  getBlobStorageStatus,
  resolveLocalUploadPath,
  uploadProductImage,
  validateImageUpload,
} from './services/blobStorage.ts';
import { getKeyVaultStatus } from './services/keyVault.ts';
import {
  createRazorpayOrder,
  createStripeTestIntent,
  getPaymentCapabilities,
  resolveSimulatedOrTestPayment,
  verifyRazorpaySignature,
} from './services/payments.ts';
import {
  type AuthenticatedRequest,
  extractBearerToken,
  hashPassword,
  isSafeImageUrl,
  requireAdmin,
  requireAuth,
  signAuthToken,
  verifyAuthToken,
  verifyPassword,
} from './services/security.ts';
import type {
  AzureCloudRuntime,
  DatabaseRepository,
  GatewayMode,
  OrderStatus,
  PaymentGateway,
} from './types.ts';

const ALLOWED_ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped',
  'Delivered',
  'Cancelled',
];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function createApp(
  repo: DatabaseRepository,
  sqlConfigured: boolean
): express.Express {
  const app = express();

  app.set('trust proxy', 1);
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      frameguard: false,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  // ---------------------------------------------------------------------------
  // Health & Azure Cloud Diagnostics (no secrets exposed)
  // ---------------------------------------------------------------------------
  app.get('/api/health', async (_req: Request, res: Response) => {
    const kv = getKeyVaultStatus();
    const blob = getBlobStorageStatus();
    const ai = getAppInsightsStatus();
    const payments = getPaymentCapabilities();

    const runtime: AzureCloudRuntime = {
      keyVault: kv,
      sqlDatabase: {
        configured: sqlConfigured,
        connected: repo.provider === 'azure_sql',
        provider: repo.provider,
      },
      blobStorage: blob,
      appInsights: ai,
      payments,
    };

    res.json({
      status: 'ok',
      service: 'ShopZone Azure Cloud Store',
      timestamp: new Date().toISOString(),
      azure: runtime,
    });
  });

  // ---------------------------------------------------------------------------
  // Authentication & First-Run Admin Bootstrap
  // ---------------------------------------------------------------------------
  app.get('/api/auth/bootstrap-status', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const adminCount = await repo.countAdmins();
      const envAdminPassConfigured = Boolean((process.env.ADMIN_BOOTSTRAP_PASSWORD || '').trim());
      res.json({
        needsAdminSetup: adminCount === 0 && !envAdminPassConfigured,
        envAdminConfigured: envAdminPassConfigured,
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/admin-setup', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const envAdminPassConfigured = Boolean((process.env.ADMIN_BOOTSTRAP_PASSWORD || '').trim());
      if (envAdminPassConfigured) {
        res.status(403).json({
          error: 'Admin bootstrap is disabled because ADMIN_BOOTSTRAP_PASSWORD is configured on the server.',
        });
        return;
      }

      const existingAdmins = await repo.countAdmins();
      if (existingAdmins > 0) {
        res.status(409).json({
          error: 'An administrator account already exists. Please sign in.',
        });
        return;
      }

      const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!fullName || fullName.length < 2) {
        res.status(400).json({ error: 'Full name must be at least 2 characters.' });
        return;
      }
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Please provide a valid administrator email address.' });
        return;
      }
      if (password.length < 8) {
        res.status(400).json({ error: 'Administrator password must be at least 8 characters.' });
        return;
      }

      const passwordHash = hashPassword(password);
      const user = await repo.createUser({
        fullName,
        email,
        passwordHash,
        role: 'admin',
      });

      const token = signAuthToken(user);
      trackEvent('AdminBootstrapCompleted', { role: 'admin' });
      res.status(201).json({ token, user });
    } catch (err) {
      if (err instanceof Error && err.message === 'EMAIL_EXISTS') {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }
      next(err);
    }
  });

  app.post('/api/auth/register', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!fullName || fullName.length < 2) {
        res.status(400).json({ error: 'Full name must be at least 2 characters.' });
        return;
      }
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters.' });
        return;
      }

      const passwordHash = hashPassword(password);
      const user = await repo.createUser({
        fullName,
        email,
        passwordHash,
        role: 'customer', // Never trust client-supplied role
      });

      const token = signAuthToken(user);
      trackEvent('UserRegistered', { role: 'customer' });
      res.status(201).json({ token, user });
    } catch (err) {
      if (err instanceof Error && err.message === 'EMAIL_EXISTS') {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }
      next(err);
    }
  });

  app.post('/api/auth/login', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!isValidEmail(email) || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }

      // Check configured ADMIN_BOOTSTRAP_PASSWORD override if present
      const envAdminEmail = (process.env.ADMIN_BOOTSTRAP_EMAIL || 'admin@shopzone.azure').trim().toLowerCase();
      const envAdminPassword = (process.env.ADMIN_BOOTSTRAP_PASSWORD || '').trim();

      if (envAdminPassword && email === envAdminEmail && password === envAdminPassword) {
        let adminRecord = await repo.findUserByEmail(email);
        if (!adminRecord) {
          const created = await repo.createUser({
            fullName: 'ShopZone Administrator',
            email,
            passwordHash: hashPassword(envAdminPassword),
            role: 'admin',
          });
          const token = signAuthToken(created);
          res.json({ token, user: created });
          return;
        }
        const publicUser = {
          id: adminRecord.id,
          fullName: adminRecord.fullName,
          email: adminRecord.email,
          role: adminRecord.role,
          createdAt: adminRecord.createdAt,
        };
        const token = signAuthToken(publicUser);
        res.json({ token, user: publicUser });
        return;
      }

      const userRecord = await repo.findUserByEmail(email);
      if (!userRecord || !userRecord.isActive || !verifyPassword(password, userRecord.passwordHash)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const publicUser = {
        id: userRecord.id,
        fullName: userRecord.fullName,
        email: userRecord.email,
        role: userRecord.role,
        createdAt: userRecord.createdAt,
      };
      const token = signAuthToken(publicUser);
      trackEvent('UserSignedIn', { role: publicUser.role });
      res.json({ token, user: publicUser });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/auth/me', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const user = await repo.findUserById(req.user!.sub);
      if (!user || !user.isActive) {
        res.status(404).json({ error: 'User account not found.' });
        return;
      }
      res.json({
        user: {
          id: user.id,
          fullName: user.fullName,
          email: user.email,
          role: user.role,
          createdAt: user.createdAt,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // ---------------------------------------------------------------------------
  // Categories & Products Catalog
  // ---------------------------------------------------------------------------
  app.get('/api/categories', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const categories = await repo.listCategories();
      res.json({ categories });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/products', async (req: Request, res: Response, next: NextFunction) => {
    try {
      let includeInactive = false;
      if (req.query.includeInactive === 'true') {
        const token = extractBearerToken(req);
        const payload = token ? verifyAuthToken(token) : null;
        if (payload?.role === 'admin') {
          includeInactive = true;
        }
      }
      const products = await repo.listProducts(includeInactive);
      res.json({ products });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/products', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const category = typeof req.body?.category === 'string' ? req.body.category.trim() : 'Others';
      const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      const price = Number(req.body?.price);
      const stock = req.body?.stock !== undefined ? Number(req.body.stock) : 25;
      const img = typeof req.body?.img === 'string' ? req.body.img.trim() : '';
      const blobName = typeof req.body?.blobName === 'string' ? req.body.blobName.trim() : null;

      if (!name || name.length < 2) {
        res.status(400).json({ error: 'Product name is required (min 2 characters).' });
        return;
      }
      if (!Number.isFinite(price) || price < 0) {
        res.status(400).json({ error: 'Valid non-negative price is required.' });
        return;
      }
      if (!Number.isInteger(stock) || stock < 0) {
        res.status(400).json({ error: 'Stock must be a non-negative integer.' });
        return;
      }
      if (!isSafeImageUrl(img)) {
        res.status(400).json({ error: 'Valid image URL or uploaded image path is required.' });
        return;
      }

      const product = await repo.createProduct({
        categoryName: category || 'Others',
        name,
        description: description || `${name} available in ShopZone Azure Cloud Store.`,
        price,
        stock,
        img,
        blobName,
      });

      trackEvent('ProductCreated', { category: product.category });
      res.status(201).json({ product });
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/products/:id', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid product ID.' });
        return;
      }

      const updates: Record<string, unknown> = {};
      if (typeof req.body?.name === 'string' && req.body.name.trim()) {
        updates.name = req.body.name.trim();
      }
      if (typeof req.body?.category === 'string' && req.body.category.trim()) {
        updates.categoryName = req.body.category.trim();
      }
      if (typeof req.body?.description === 'string') {
        updates.description = req.body.description.trim();
      }
      if (req.body?.price !== undefined) {
        const price = Number(req.body.price);
        if (!Number.isFinite(price) || price < 0) {
          res.status(400).json({ error: 'Price must be a valid non-negative number.' });
          return;
        }
        updates.price = price;
      }
      if (req.body?.stock !== undefined) {
        const stock = Number(req.body.stock);
        if (!Number.isInteger(stock) || stock < 0) {
          res.status(400).json({ error: 'Stock must be a non-negative integer.' });
          return;
        }
        updates.stock = stock;
      }
      if (typeof req.body?.img === 'string') {
        if (!isSafeImageUrl(req.body.img)) {
          res.status(400).json({ error: 'Invalid image URL.' });
          return;
        }
        updates.img = req.body.img.trim();
      }

      const updated = await repo.updateProduct(id, updates);
      if (!updated) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }

      res.json({ product: updated });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/products/:id', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid product ID.' });
        return;
      }
      const deleted = await repo.deleteProduct(id);
      if (!deleted) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      res.json({ success: true });
    } catch (err) {
      next(err);
    }
  });

  // ---------------------------------------------------------------------------
  // Azure Blob Storage Image Upload & Secure Media Serving
  // ---------------------------------------------------------------------------
  app.post(
    '/api/upload',
    requireAdmin,
    upload.single('image'),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const file = req.file;
        if (!file) {
          res.status(400).json({ error: 'No image file provided.' });
          return;
        }

        const validationError = validateImageUpload(file.mimetype, file.size);
        if (validationError) {
          res.status(400).json({ error: validationError });
          return;
        }

        const result = await uploadProductImage(file.buffer, file.mimetype, file.originalname);
        trackEvent('ProductImageUploaded', { provider: result.provider });
        res.status(201).json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  app.get('/api/media/blob/:blobName', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawName = Array.isArray(req.params.blobName) ? req.params.blobName[0] : req.params.blobName;
      const result = await fetchBlobStream(decodeURIComponent(rawName || ''));
      if (!result) {
        res.status(404).json({ error: 'Image not found.' });
        return;
      }
      res.setHeader('Content-Type', result.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      result.stream.pipe(res);
    } catch (err) {
      next(err);
    }
  });

  app.get('/uploads/:filename', (req: Request, res: Response) => {
    const rawName = Array.isArray(req.params.filename) ? req.params.filename[0] : req.params.filename;
    const resolved = resolveLocalUploadPath(decodeURIComponent(rawName || ''));
    if (!resolved) {
      res.status(404).json({ error: 'Uploaded file not found.' });
      return;
    }
    res.sendFile(resolved);
  });

  // ---------------------------------------------------------------------------
  // Checkout, Payment Processing (Razorpay Test / Stripe Test / Simulated), Orders
  // ---------------------------------------------------------------------------
  app.post(
    '/api/payments/checkout',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const gateway = req.body?.gateway as PaymentGateway;
        if (gateway !== 'Razorpay' && gateway !== 'Stripe') {
          res.status(400).json({ error: 'Unsupported payment gateway. Choose Razorpay or Stripe.' });
          return;
        }

        const shippingAddress =
          typeof req.body?.shippingAddress === 'string' ? req.body.shippingAddress.trim() : '';
        if (shippingAddress.length < 6) {
          res.status(400).json({ error: 'Please provide a valid shipping address (min 6 characters).' });
          return;
        }

        const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
        if (rawItems.length === 0) {
          res.status(400).json({ error: 'Your cart is empty.' });
          return;
        }

        // Recompute prices and validate stock server-side (never trust client-supplied prices)
        const orderItems: Array<{
          productId: number;
          productName: string;
          unitPrice: number;
          quantity: number;
        }> = [];

        for (const item of rawItems) {
          const productId = Number(item?.productId);
          const quantity = Number(item?.quantity);
          if (!Number.isInteger(productId) || !Number.isInteger(quantity) || quantity <= 0 || quantity > 50) {
            res.status(400).json({ error: 'Invalid cart item or quantity.' });
            return;
          }
          const product = await repo.findProductById(productId);
          if (!product || !product.isActive) {
            res.status(404).json({ error: `Product #${productId} is no longer available.` });
            return;
          }
          if (product.stock < quantity) {
            res.status(400).json({ error: `Insufficient stock for "${product.name}".` });
            return;
          }
          orderItems.push({
            productId: product.id,
            productName: product.name,
            unitPrice: product.price,
            quantity,
          });
        }

        const totalAmount = orderItems.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
        const capabilities = getPaymentCapabilities();

        let gatewayMode: GatewayMode = 'simulated';
        let gatewayOrderId: string | null = null;
        let gatewayPaymentId = '';

        if (gateway === 'Razorpay' && capabilities.razorpayMode === 'razorpay_test') {
          const rzpOrderId =
            typeof req.body?.razorpayOrderId === 'string' ? req.body.razorpayOrderId : '';
          const rzpPaymentId =
            typeof req.body?.razorpayPaymentId === 'string' ? req.body.razorpayPaymentId : '';
          const rzpSignature =
            typeof req.body?.razorpaySignature === 'string' ? req.body.razorpaySignature : '';

          if (rzpOrderId && rzpPaymentId && rzpSignature) {
            const valid = verifyRazorpaySignature(rzpOrderId, rzpPaymentId, rzpSignature);
            if (!valid) {
              res.status(400).json({ error: 'Razorpay signature verification failed.' });
              return;
            }
            gatewayMode = 'razorpay_test';
            gatewayOrderId = rzpOrderId;
            gatewayPaymentId = rzpPaymentId;
          } else {
            const rzpOrder = await createRazorpayOrder(totalAmount, `sz_${Date.now()}`);
            gatewayMode = rzpOrder.mode;
            gatewayOrderId = rzpOrder.orderId;
            gatewayPaymentId = `rzp_test_pending_${Date.now()}`;
          }
        } else if (gateway === 'Stripe' && capabilities.stripeMode === 'stripe_test') {
          const intent = await createStripeTestIntent(
            totalAmount,
            `ShopZone Order (${orderItems.length} item(s))`
          );
          gatewayMode = intent.mode;
          gatewayOrderId = intent.intentId;
          gatewayPaymentId = intent.intentId;
        } else {
          const sim = resolveSimulatedOrTestPayment(gateway);
          gatewayMode = sim.gatewayMode;
          gatewayOrderId = sim.gatewayOrderId;
          gatewayPaymentId = sim.gatewayPaymentId;
        }

        const order = await repo.createOrder({
          userId: req.user!.sub,
          shippingAddress,
          items: orderItems,
          gateway,
          gatewayMode,
          gatewayOrderId,
          gatewayPaymentId,
        });

        trackEvent('OrderCompleted', {
          gateway,
          gatewayMode,
          totalAmount,
        });

        res.status(201).json({
          order,
          paymentMode: gatewayMode,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  app.get('/api/orders', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const orders = await repo.listOrdersByUser(req.user!.sub);
      res.json({ orders });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/admin/orders', requireAdmin, async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const orders = await repo.listAllOrders();
      res.json({ orders });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/admin/orders/:id', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = Number(req.params.id);
      const status = req.body?.status as OrderStatus;
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid order ID.' });
        return;
      }
      if (!ALLOWED_ORDER_STATUSES.includes(status)) {
        res.status(400).json({ error: 'Invalid order status.' });
        return;
      }
      const order = await repo.updateOrderStatus(id, status);
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      res.json({ order });
    } catch (err) {
      next(err);
    }
  });

  // ---------------------------------------------------------------------------
  // Global Error Handler (Logs to Azure Application Insights safely)
  // ---------------------------------------------------------------------------
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    trackException(err, { path: req.path, method: req.method });
    console.error(`[API Error] ${req.method} ${req.path}:`, err instanceof Error ? err.message : err);

    if (err instanceof multer.MulterError) {
      res.status(400).json({ error: `Upload error: ${err.message}` });
      return;
    }

    res.status(500).json({
      error: 'An internal server error occurred. Diagnostics have been recorded.',
    });
  });

  return app;
}
