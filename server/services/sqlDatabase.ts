import sql from 'mssql';
import type {
  CategoryRecord,
  DatabaseRepository,
  GatewayMode,
  OrderItemRecord,
  OrderRecord,
  OrderStatus,
  PaymentGateway,
  ProductRecord,
  PublicUser,
  TransactionRecord,
  UserRecord,
  UserRole,
} from '../types.ts';

function createSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'category';
}

export function isAzureSqlConfigured(): boolean {
  const connStr = (process.env.AZURE_SQL_CONNECTION_STRING || '').trim();
  const server = (process.env.AZURE_SQL_SERVER || '').trim();
  const database = (process.env.AZURE_SQL_DATABASE || '').trim();
  const user = (process.env.AZURE_SQL_USER || '').trim();
  const password = (process.env.AZURE_SQL_PASSWORD || '').trim();
  return Boolean(connStr || (server && database && user && password));
}

export class AzureSqlRepository implements DatabaseRepository {
  public readonly provider = 'azure_sql' as const;
  private pool: sql.ConnectionPool | null = null;

  private async getPool(): Promise<sql.ConnectionPool> {
    if (this.pool && this.pool.connected) {
      return this.pool;
    }

    const connStr = (process.env.AZURE_SQL_CONNECTION_STRING || '').trim();
    if (connStr) {
      this.pool = await new sql.ConnectionPool(connStr).connect();
      return this.pool;
    }

    const config: sql.config = {
      server: (process.env.AZURE_SQL_SERVER || '').trim(),
      database: (process.env.AZURE_SQL_DATABASE || '').trim(),
      user: (process.env.AZURE_SQL_USER || '').trim(),
      password: (process.env.AZURE_SQL_PASSWORD || '').trim(),
      options: {
        encrypt: true,
        trustServerCertificate: false,
      },
      pool: {
        max: 10,
        min: 0,
        idleTimeoutMillis: 30000,
      },
    };

    this.pool = await new sql.ConnectionPool(config).connect();
    return this.pool;
  }

  async init(): Promise<void> {
    const pool = await this.getPool();
    await pool.request().query('SELECT 1 AS ok');
    console.log('[Azure SQL Database] Connected successfully.');
  }

  async countAdmins(): Promise<number> {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .query("SELECT COUNT(*) AS Total FROM dbo.Users WHERE Role = 'admin' AND IsActive = 1");
    return Number(res.recordset[0]?.Total || 0);
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .input('Email', sql.NVarChar(255), email.trim().toLowerCase())
      .query(
        'SELECT Id, FullName, Email, PasswordHash, Role, IsActive, CreatedAt FROM dbo.Users WHERE Email = @Email'
      );
    const row = res.recordset[0];
    if (!row) return null;
    return {
      id: row.Id,
      fullName: row.FullName,
      email: row.Email,
      passwordHash: row.PasswordHash,
      role: row.Role as UserRole,
      isActive: Boolean(row.IsActive),
      createdAt: new Date(row.CreatedAt).toISOString(),
    };
  }

  async findUserById(id: number): Promise<UserRecord | null> {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .input('Id', sql.Int, id)
      .query(
        'SELECT Id, FullName, Email, PasswordHash, Role, IsActive, CreatedAt FROM dbo.Users WHERE Id = @Id'
      );
    const row = res.recordset[0];
    if (!row) return null;
    return {
      id: row.Id,
      fullName: row.FullName,
      email: row.Email,
      passwordHash: row.PasswordHash,
      role: row.Role as UserRole,
      isActive: Boolean(row.IsActive),
      createdAt: new Date(row.CreatedAt).toISOString(),
    };
  }

  async createUser(input: {
    fullName: string;
    email: string;
    passwordHash: string;
    role: UserRole;
  }): Promise<PublicUser> {
    const pool = await this.getPool();
    const existing = await this.findUserByEmail(input.email);
    if (existing) {
      throw new Error('EMAIL_EXISTS');
    }

    const res = await pool
      .request()
      .input('FullName', sql.NVarChar(120), input.fullName.trim())
      .input('Email', sql.NVarChar(255), input.email.trim().toLowerCase())
      .input('PasswordHash', sql.NVarChar(512), input.passwordHash)
      .input('Role', sql.NVarChar(20), input.role)
      .query(`
        INSERT INTO dbo.Users (FullName, Email, PasswordHash, Role)
        OUTPUT INSERTED.Id, INSERTED.FullName, INSERTED.Email, INSERTED.Role, INSERTED.CreatedAt
        VALUES (@FullName, @Email, @PasswordHash, @Role)
      `);

    const row = res.recordset[0];
    return {
      id: row.Id,
      fullName: row.FullName,
      email: row.Email,
      role: row.Role as UserRole,
      createdAt: new Date(row.CreatedAt).toISOString(),
    };
  }

  async listCategories(): Promise<CategoryRecord[]> {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .query('SELECT Id, Name, Slug, Description FROM dbo.Categories ORDER BY Id ASC');
    return res.recordset.map((r) => ({
      id: r.Id,
      name: r.Name,
      slug: r.Slug,
      description: r.Description || '',
    }));
  }

  async ensureCategory(name: string): Promise<CategoryRecord> {
    const pool = await this.getPool();
    const trimmed = name.trim();
    const slug = createSlug(trimmed);

    const existing = await pool
      .request()
      .input('Name', sql.NVarChar(100), trimmed)
      .input('Slug', sql.NVarChar(120), slug)
      .query('SELECT Id, Name, Slug, Description FROM dbo.Categories WHERE Name = @Name OR Slug = @Slug');

    if (existing.recordset[0]) {
      const r = existing.recordset[0];
      return { id: r.Id, name: r.Name, slug: r.Slug, description: r.Description || '' };
    }

    const inserted = await pool
      .request()
      .input('Name', sql.NVarChar(100), trimmed)
      .input('Slug', sql.NVarChar(120), slug)
      .input('Description', sql.NVarChar(500), `${trimmed} products`)
      .query(`
        INSERT INTO dbo.Categories (Name, Slug, Description)
        OUTPUT INSERTED.Id, INSERTED.Name, INSERTED.Slug, INSERTED.Description
        VALUES (@Name, @Slug, @Description)
      `);

    const r = inserted.recordset[0];
    return { id: r.Id, name: r.Name, slug: r.Slug, description: r.Description || '' };
  }

  async listProducts(includeInactive = false): Promise<ProductRecord[]> {
    const pool = await this.getPool();
    const query = `
      SELECT p.Id, p.CategoryId, c.Name AS CategoryName, p.Name, p.Description,
             p.Price, p.Stock, p.ImageUrl, p.BlobName, p.IsActive, p.CreatedAt
      FROM dbo.Products p
      INNER JOIN dbo.Categories c ON p.CategoryId = c.Id
      ${includeInactive ? '' : 'WHERE p.IsActive = 1'}
      ORDER BY p.Id ASC
    `;
    const res = await pool.request().query(query);
    return res.recordset.map((r) => ({
      id: r.Id,
      categoryId: r.CategoryId,
      category: r.CategoryName,
      name: r.Name,
      description: r.Description || '',
      price: Number(r.Price),
      stock: Number(r.Stock),
      img: r.ImageUrl,
      blobName: r.BlobName || null,
      isActive: Boolean(r.IsActive),
      createdAt: new Date(r.CreatedAt).toISOString(),
    }));
  }

  async findProductById(id: number): Promise<ProductRecord | null> {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .input('Id', sql.Int, id)
      .query(`
        SELECT p.Id, p.CategoryId, c.Name AS CategoryName, p.Name, p.Description,
               p.Price, p.Stock, p.ImageUrl, p.BlobName, p.IsActive, p.CreatedAt
        FROM dbo.Products p
        INNER JOIN dbo.Categories c ON p.CategoryId = c.Id
        WHERE p.Id = @Id
      `);
    const r = res.recordset[0];
    if (!r) return null;
    return {
      id: r.Id,
      categoryId: r.CategoryId,
      category: r.CategoryName,
      name: r.Name,
      description: r.Description || '',
      price: Number(r.Price),
      stock: Number(r.Stock),
      img: r.ImageUrl,
      blobName: r.BlobName || null,
      isActive: Boolean(r.IsActive),
      createdAt: new Date(r.CreatedAt).toISOString(),
    };
  }

  async createProduct(input: {
    categoryName: string;
    name: string;
    description: string;
    price: number;
    stock: number;
    img: string;
    blobName?: string | null;
  }): Promise<ProductRecord> {
    const pool = await this.getPool();
    const category = await this.ensureCategory(input.categoryName);

    const res = await pool
      .request()
      .input('CategoryId', sql.Int, category.id)
      .input('Name', sql.NVarChar(200), input.name.trim())
      .input('Description', sql.NVarChar(1000), input.description.trim())
      .input('Price', sql.Decimal(12, 2), Number(input.price))
      .input('Stock', sql.Int, Number(input.stock))
      .input('ImageUrl', sql.NVarChar(1000), input.img.trim())
      .input('BlobName', sql.NVarChar(500), input.blobName || null)
      .query(`
        INSERT INTO dbo.Products (CategoryId, Name, Description, Price, Stock, ImageUrl, BlobName)
        OUTPUT INSERTED.Id, INSERTED.CreatedAt
        VALUES (@CategoryId, @Name, @Description, @Price, @Stock, @ImageUrl, @BlobName)
      `);

    const inserted = res.recordset[0];
    return {
      id: inserted.Id,
      categoryId: category.id,
      category: category.name,
      name: input.name.trim(),
      description: input.description.trim(),
      price: Number(input.price),
      stock: Number(input.stock),
      img: input.img.trim(),
      blobName: input.blobName || null,
      isActive: true,
      createdAt: new Date(inserted.CreatedAt).toISOString(),
    };
  }

  async updateProduct(
    id: number,
    input: Partial<{
      categoryName: string;
      name: string;
      description: string;
      price: number;
      stock: number;
      img: string;
      blobName: string | null;
      isActive: boolean;
    }>
  ): Promise<ProductRecord | null> {
    const existing = await this.findProductById(id);
    if (!existing) return null;

    let categoryId = existing.categoryId;
    if (input.categoryName) {
      const cat = await this.ensureCategory(input.categoryName);
      categoryId = cat.id;
    }

    const pool = await this.getPool();
    await pool
      .request()
      .input('Id', sql.Int, id)
      .input('CategoryId', sql.Int, categoryId)
      .input('Name', sql.NVarChar(200), input.name !== undefined ? input.name.trim() : existing.name)
      .input(
        'Description',
        sql.NVarChar(1000),
        input.description !== undefined ? input.description.trim() : existing.description
      )
      .input('Price', sql.Decimal(12, 2), input.price !== undefined ? Number(input.price) : existing.price)
      .input('Stock', sql.Int, input.stock !== undefined ? Number(input.stock) : existing.stock)
      .input('ImageUrl', sql.NVarChar(1000), input.img !== undefined ? input.img.trim() : existing.img)
      .input('BlobName', sql.NVarChar(500), input.blobName !== undefined ? input.blobName : existing.blobName || null)
      .input('IsActive', sql.Bit, input.isActive !== undefined ? input.isActive : existing.isActive)
      .query(`
        UPDATE dbo.Products
        SET CategoryId = @CategoryId,
            Name = @Name,
            Description = @Description,
            Price = @Price,
            Stock = @Stock,
            ImageUrl = @ImageUrl,
            BlobName = @BlobName,
            IsActive = @IsActive,
            UpdatedAt = SYSUTCDATETIME()
        WHERE Id = @Id
      `);

    return this.findProductById(id);
  }

  async deleteProduct(id: number): Promise<boolean> {
    const pool = await this.getPool();
    const res = await pool
      .request()
      .input('Id', sql.Int, id)
      .query('UPDATE dbo.Products SET IsActive = 0, UpdatedAt = SYSUTCDATETIME() WHERE Id = @Id');
    return (res.rowsAffected[0] || 0) > 0;
  }

  async createOrder(input: {
    userId: number;
    shippingAddress: string;
    items: Array<{
      productId: number;
      productName: string;
      unitPrice: number;
      quantity: number;
    }>;
    gateway: PaymentGateway;
    gatewayMode: GatewayMode;
    gatewayOrderId: string | null;
    gatewayPaymentId: string;
  }): Promise<OrderRecord> {
    const pool = await this.getPool();
    const tx = new sql.Transaction(pool);
    await tx.begin();

    try {
      const totalAmount = input.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
      const orderNumber = `SZ-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;

      const orderRes = await new sql.Request(tx)
        .input('OrderNumber', sql.NVarChar(64), orderNumber)
        .input('UserId', sql.Int, input.userId)
        .input('TotalAmount', sql.Decimal(12, 2), totalAmount)
        .input('Currency', sql.NVarChar(10), 'INR')
        .input('OrderStatus', sql.NVarChar(30), 'Confirmed')
        .input('ShippingAddress', sql.NVarChar(500), input.shippingAddress.trim())
        .query(`
          INSERT INTO dbo.Orders (OrderNumber, UserId, TotalAmount, Currency, OrderStatus, ShippingAddress)
          OUTPUT INSERTED.Id, INSERTED.CreatedAt
          VALUES (@OrderNumber, @UserId, @TotalAmount, @Currency, @OrderStatus, @ShippingAddress)
        `);

      const orderId = orderRes.recordset[0].Id as number;
      const createdAt = new Date(orderRes.recordset[0].CreatedAt).toISOString();

      const orderItems: OrderItemRecord[] = [];
      for (const item of input.items) {
        const lineTotal = item.unitPrice * item.quantity;
        const itemRes = await new sql.Request(tx)
          .input('OrderId', sql.Int, orderId)
          .input('ProductId', sql.Int, item.productId)
          .input('ProductName', sql.NVarChar(200), item.productName)
          .input('UnitPrice', sql.Decimal(12, 2), item.unitPrice)
          .input('Quantity', sql.Int, item.quantity)
          .input('LineTotal', sql.Decimal(12, 2), lineTotal)
          .query(`
            INSERT INTO dbo.OrderItems (OrderId, ProductId, ProductName, UnitPrice, Quantity, LineTotal)
            OUTPUT INSERTED.Id
            VALUES (@OrderId, @ProductId, @ProductName, @UnitPrice, @Quantity, @LineTotal)
          `);

        await new sql.Request(tx)
          .input('ProductId', sql.Int, item.productId)
          .input('Quantity', sql.Int, item.quantity)
          .query('UPDATE dbo.Products SET Stock = CASE WHEN Stock >= @Quantity THEN Stock - @Quantity ELSE 0 END WHERE Id = @ProductId');

        orderItems.push({
          id: itemRes.recordset[0].Id,
          orderId,
          productId: item.productId,
          productName: item.productName,
          unitPrice: item.unitPrice,
          quantity: item.quantity,
          lineTotal,
        });
      }

      const txRes = await new sql.Request(tx)
        .input('OrderId', sql.Int, orderId)
        .input('Gateway', sql.NVarChar(30), input.gateway)
        .input('GatewayMode', sql.NVarChar(30), input.gatewayMode)
        .input('GatewayOrderId', sql.NVarChar(200), input.gatewayOrderId)
        .input('GatewayPaymentId', sql.NVarChar(200), input.gatewayPaymentId)
        .input('Amount', sql.Decimal(12, 2), totalAmount)
        .input('Currency', sql.NVarChar(10), 'INR')
        .input('Status', sql.NVarChar(30), 'Succeeded')
        .query(`
          INSERT INTO dbo.Transactions (OrderId, Gateway, GatewayMode, GatewayOrderId, GatewayPaymentId, Amount, Currency, Status)
          OUTPUT INSERTED.Id, INSERTED.CreatedAt
          VALUES (@OrderId, @Gateway, @GatewayMode, @GatewayOrderId, @GatewayPaymentId, @Amount, @Currency, @Status)
        `);

      await tx.commit();

      const transaction: TransactionRecord = {
        id: txRes.recordset[0].Id,
        orderId,
        gateway: input.gateway,
        gatewayMode: input.gatewayMode,
        gatewayOrderId: input.gatewayOrderId,
        gatewayPaymentId: input.gatewayPaymentId,
        amount: totalAmount,
        currency: 'INR',
        status: 'Succeeded',
        createdAt: new Date(txRes.recordset[0].CreatedAt).toISOString(),
      };

      return {
        id: orderId,
        orderNumber,
        userId: input.userId,
        totalAmount,
        currency: 'INR',
        orderStatus: 'Confirmed',
        shippingAddress: input.shippingAddress.trim(),
        createdAt,
        items: orderItems,
        transaction,
      };
    } catch (err) {
      await tx.rollback();
      throw err;
    }
  }

  private async fetchOrders(userIdFilter?: number): Promise<OrderRecord[]> {
    const pool = await this.getPool();
    const req = pool.request();
    let whereClause = '';
    if (userIdFilter !== undefined) {
      req.input('UserId', sql.Int, userIdFilter);
      whereClause = 'WHERE o.UserId = @UserId';
    }

    const ordersRes = await req.query(`
      SELECT o.Id, o.OrderNumber, o.UserId, u.Email AS CustomerEmail, u.FullName AS CustomerName,
             o.TotalAmount, o.Currency, o.OrderStatus, o.ShippingAddress, o.CreatedAt
      FROM dbo.Orders o
      INNER JOIN dbo.Users u ON o.UserId = u.Id
      ${whereClause}
      ORDER BY o.CreatedAt DESC
    `);

    const itemsRes = await pool.request().query(`
      SELECT Id, OrderId, ProductId, ProductName, UnitPrice, Quantity, LineTotal FROM dbo.OrderItems
    `);
    const txRes = await pool.request().query(`
      SELECT Id, OrderId, Gateway, GatewayMode, GatewayOrderId, GatewayPaymentId, Amount, Currency, Status, CreatedAt
      FROM dbo.Transactions
    `);

    const itemsByOrder = new Map<number, OrderItemRecord[]>();
    for (const r of itemsRes.recordset) {
      const arr = itemsByOrder.get(r.OrderId) || [];
      arr.push({
        id: r.Id,
        orderId: r.OrderId,
        productId: r.ProductId,
        productName: r.ProductName,
        unitPrice: Number(r.UnitPrice),
        quantity: Number(r.Quantity),
        lineTotal: Number(r.LineTotal),
      });
      itemsByOrder.set(r.OrderId, arr);
    }

    const txByOrder = new Map<number, TransactionRecord>();
    for (const r of txRes.recordset) {
      txByOrder.set(r.OrderId, {
        id: r.Id,
        orderId: r.OrderId,
        gateway: r.Gateway as PaymentGateway,
        gatewayMode: r.GatewayMode as GatewayMode,
        gatewayOrderId: r.GatewayOrderId || null,
        gatewayPaymentId: r.GatewayPaymentId,
        amount: Number(r.Amount),
        currency: r.Currency,
        status: r.Status,
        createdAt: new Date(r.CreatedAt).toISOString(),
      });
    }

    return ordersRes.recordset.map((o) => ({
      id: o.Id,
      orderNumber: o.OrderNumber,
      userId: o.UserId,
      customerEmail: o.CustomerEmail,
      customerName: o.CustomerName,
      totalAmount: Number(o.TotalAmount),
      currency: o.Currency,
      orderStatus: o.OrderStatus as OrderStatus,
      shippingAddress: o.ShippingAddress,
      createdAt: new Date(o.CreatedAt).toISOString(),
      items: itemsByOrder.get(o.Id) || [],
      transaction: txByOrder.get(o.Id) || null,
    }));
  }

  async listOrdersByUser(userId: number): Promise<OrderRecord[]> {
    return this.fetchOrders(userId);
  }

  async listAllOrders(): Promise<OrderRecord[]> {
    return this.fetchOrders();
  }

  async updateOrderStatus(orderId: number, status: OrderStatus): Promise<OrderRecord | null> {
    const pool = await this.getPool();
    await pool
      .request()
      .input('Id', sql.Int, orderId)
      .input('OrderStatus', sql.NVarChar(30), status)
      .query('UPDATE dbo.Orders SET OrderStatus = @OrderStatus, UpdatedAt = SYSUTCDATETIME() WHERE Id = @Id');

    const all = await this.fetchOrders();
    return all.find((o) => o.id === orderId) || null;
  }
}
