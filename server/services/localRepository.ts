import fs from 'fs';
import path from 'path';
import type {
  CategoryRecord,
  DatabaseRepository,
  GatewayMode,
  OrderRecord,
  OrderStatus,
  PaymentGateway,
  ProductRecord,
  PublicUser,
  UserRecord,
  UserRole,
} from '../types.ts';

interface LocalStoreData {
  nextUserId: number;
  nextCategoryId: number;
  nextProductId: number;
  nextOrderId: number;
  nextOrderItemId: number;
  nextTransactionId: number;
  users: UserRecord[];
  categories: CategoryRecord[];
  products: ProductRecord[];
  orders: OrderRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.resolve(DATA_DIR, 'shopzone.db.json');

const SEED_CATEGORIES: Array<Omit<CategoryRecord, 'id'>> = [
  {
    name: 'Electronics',
    slug: 'electronics',
    description: 'Laptops, smartphones, televisions, and computing hardware',
  },
  {
    name: 'Accessories',
    slug: 'accessories',
    description: 'Headphones, speakers, smart watches, and power accessories',
  },
  {
    name: 'Fashion',
    slug: 'fashion',
    description: 'Apparel, handbags, footwear, ethnic wear, and travel luggage',
  },
  {
    name: 'Home & Lifestyle',
    slug: 'home-lifestyle',
    description: 'Ergonomic furniture, kitchen appliances, and lighting',
  },
  {
    name: 'Gadgets',
    slug: 'gadgets',
    description: 'Drones, DSLR cameras, and smart imaging gear',
  },
];

const SEED_PRODUCTS: Array<{
  category: string;
  name: string;
  description: string;
  price: number;
  stock: number;
  img: string;
}> = [
  {
    category: 'Electronics',
    name: 'MacBook Pro',
    description: 'Apple Silicon workstation laptop with Retina display and all-day battery life.',
    price: 125000,
    stock: 15,
    img: '/images/products/mac.jpg',
  },
  {
    category: 'Electronics',
    name: 'Asus V16 Gaming Laptop',
    description: 'High-refresh gaming laptop engineered for smooth graphics and cloud workflows.',
    price: 85000,
    stock: 18,
    img: '/images/products/v16.webp',
  },
  {
    category: 'Electronics',
    name: 'iPhone 15',
    description: 'Flagship smartphone with advanced dual-camera system and Dynamic Island.',
    price: 78000,
    stock: 22,
    img: '/images/products/i16.jpeg',
  },
  {
    category: 'Electronics',
    name: 'Samsung M55 Android Smartphone',
    description: 'Super AMOLED+ 5G smartphone with fast charging and pro-grade optics.',
    price: 32000,
    stock: 30,
    img: '/images/products/m55.jpeg',
  },
  {
    category: 'Electronics',
    name: 'Samsung LED',
    description: 'Ultra-crisp 4K Smart LED TV with vibrant HDR color reproduction.',
    price: 65000,
    stock: 12,
    img: '/images/products/Samsung%20LED.jpeg',
  },
  {
    category: 'Electronics',
    name: 'Dell Optiplex PC',
    description: 'Reliable enterprise desktop computer built for productivity and business workloads.',
    price: 16000,
    stock: 20,
    img: '/images/products/Dell%20Optiplex%20PC.jpeg',
  },
  {
    category: 'Accessories',
    name: 'BOAT Wireless Headphones',
    description: 'Deep-bass wireless over-ear headphones with active noise isolation.',
    price: 4500,
    stock: 45,
    img: '/images/products/boat.jpeg',
  },
  {
    category: 'Accessories',
    name: 'JBL Bluetooth Speaker',
    description: 'Portable waterproof Bluetooth speaker delivering punchy room-filling audio.',
    price: 3500,
    stock: 40,
    img: '/images/products/jbl.jpeg',
  },
  {
    category: 'Accessories',
    name: 'Titan Smart Watch',
    description: 'AMOLED fitness smartwatch with heart-rate tracking and metallic finish.',
    price: 9000,
    stock: 25,
    img: '/images/products/titan.jpeg',
  },
  {
    category: 'Accessories',
    name: 'Calimate Power Bank',
    description: 'High-capacity fast-charging portable power bank for travel and daily backup.',
    price: 2000,
    stock: 60,
    img: '/images/products/calimate.jpeg',
  },
  {
    category: 'Fashion',
    name: 'Upioiwer Men’s Jacket',
    description: 'All-weather tailored men’s casual jacket with breathable inner lining.',
    price: 3200,
    stock: 35,
    img: '/images/products/Upioiwer.jpeg',
  },
  {
    category: 'Fashion',
    name: 'Sabyasachi Women’s Handbag',
    description: 'Structured designer-inspired tote handbag with metallic clasp detailing.',
    price: 4800,
    stock: 20,
    img: '/images/products/Sabyasachi.jpeg',
  },
  {
    category: 'Fashion',
    name: 'Bruton Running Shoes',
    description: 'Lightweight cushioned athletic running shoes built for daily training.',
    price: 5500,
    stock: 40,
    img: '/images/products/Bruton.jpeg',
  },
  {
    category: 'Fashion',
    name: 'Kerala Sarees',
    description: 'Traditional handloom Kerala Kasavu saree with authentic golden zari border.',
    price: 14000,
    stock: 18,
    img: '/images/products/Kerala%20Sarees.jpeg',
  },
  {
    category: 'Fashion',
    name: 'Frame Travelbag',
    description: 'Durable polycarbonate hard-shell cabin luggage with 360-degree spinner wheels.',
    price: 5000,
    stock: 24,
    img: '/images/products/Frame%20Travelbag.jpeg',
  },
  {
    category: 'Home & Lifestyle',
    name: 'Back Mesh Office Chair',
    description: 'Breathable ergonomic mesh office chair with lumbar support and tilt lock.',
    price: 7500,
    stock: 20,
    img: '/images/products/Back%20Mesh.jpeg',
  },
  {
    category: 'Home & Lifestyle',
    name: 'Kent Coffee Maker',
    description: 'Programmable drip coffee brewer with thermal carafe for home or office.',
    price: 6200,
    stock: 28,
    img: '/images/products/Kent.jpeg',
  },
  {
    category: 'Home & Lifestyle',
    name: 'Fly Table Lamp',
    description: 'Minimalist warm-glow LED desk lamp with adjustable neck.',
    price: 1800,
    stock: 50,
    img: '/images/products/fly.jpeg',
  },
  {
    category: 'Gadgets',
    name: 'Ausek Drone Camera',
    description: '4K stabilized foldable camera drone with intelligent flight modes.',
    price: 42000,
    stock: 10,
    img: '/images/products/Ausek.jpeg',
  },
  {
    category: 'Gadgets',
    name: 'Canon DSLR Camera',
    description: '24.1MP APS-C DSLR camera kit with optical viewfinder and interchangeable lens.',
    price: 65000,
    stock: 14,
    img: '/images/products/Canon.jpeg',
  },
];

function createSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'category';
}

export class LocalRepository implements DatabaseRepository {
  public readonly provider = 'local_fallback' as const;
  private store: LocalStoreData | null = null;

  private loadStore(): LocalStoreData {
    if (this.store) return this.store;

    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      this.store = JSON.parse(raw) as LocalStoreData;
      return this.store;
    }

    const categories: CategoryRecord[] = SEED_CATEGORIES.map((c, idx) => ({
      id: idx + 1,
      ...c,
    }));

    const categoryMap = new Map(categories.map((c) => [c.name, c.id]));
    const now = new Date().toISOString();

    const products: ProductRecord[] = SEED_PRODUCTS.map((p, idx) => ({
      id: idx + 1,
      categoryId: categoryMap.get(p.category) || 1,
      category: p.category,
      name: p.name,
      description: p.description,
      price: p.price,
      stock: p.stock,
      img: p.img,
      blobName: null,
      isActive: true,
      createdAt: now,
    }));

    this.store = {
      nextUserId: 1,
      nextCategoryId: categories.length + 1,
      nextProductId: products.length + 1,
      nextOrderId: 1,
      nextOrderItemId: 1,
      nextTransactionId: 1,
      users: [],
      categories,
      products,
      orders: [],
    };
    this.saveStore();
    return this.store;
  }

  private saveStore(): void {
    if (!this.store) return;
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(this.store, null, 2), 'utf8');
  }

  async init(): Promise<void> {
    this.loadStore();
  }

  async countAdmins(): Promise<number> {
    const db = this.loadStore();
    return db.users.filter((u) => u.role === 'admin' && u.isActive).length;
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const db = this.loadStore();
    const target = email.trim().toLowerCase();
    return db.users.find((u) => u.email.toLowerCase() === target) || null;
  }

  async findUserById(id: number): Promise<UserRecord | null> {
    const db = this.loadStore();
    return db.users.find((u) => u.id === id) || null;
  }

  async createUser(input: {
    fullName: string;
    email: string;
    passwordHash: string;
    role: UserRole;
  }): Promise<PublicUser> {
    const db = this.loadStore();
    const emailNorm = input.email.trim().toLowerCase();
    if (db.users.some((u) => u.email.toLowerCase() === emailNorm)) {
      throw new Error('EMAIL_EXISTS');
    }
    const createdAt = new Date().toISOString();
    const user: UserRecord = {
      id: db.nextUserId++,
      fullName: input.fullName.trim(),
      email: emailNorm,
      passwordHash: input.passwordHash,
      role: input.role,
      isActive: true,
      createdAt,
    };
    db.users.push(user);
    this.saveStore();
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
    };
  }

  async listCategories(): Promise<CategoryRecord[]> {
    const db = this.loadStore();
    return [...db.categories];
  }

  async ensureCategory(name: string): Promise<CategoryRecord> {
    const db = this.loadStore();
    const trimmed = name.trim();
    const existing = db.categories.find((c) => c.name.toLowerCase() === trimmed.toLowerCase());
    if (existing) return existing;

    const category: CategoryRecord = {
      id: db.nextCategoryId++,
      name: trimmed,
      slug: createSlug(trimmed),
      description: `${trimmed} products`,
    };
    db.categories.push(category);
    this.saveStore();
    return category;
  }

  async listProducts(includeInactive = false): Promise<ProductRecord[]> {
    const db = this.loadStore();
    const list = includeInactive ? db.products : db.products.filter((p) => p.isActive);
    return [...list];
  }

  async findProductById(id: number): Promise<ProductRecord | null> {
    const db = this.loadStore();
    return db.products.find((p) => p.id === id) || null;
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
    const db = this.loadStore();
    const category = await this.ensureCategory(input.categoryName);
    const product: ProductRecord = {
      id: db.nextProductId++,
      categoryId: category.id,
      category: category.name,
      name: input.name.trim(),
      description: input.description.trim(),
      price: Number(input.price),
      stock: Number(input.stock),
      img: input.img.trim(),
      blobName: input.blobName || null,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    db.products.push(product);
    this.saveStore();
    return product;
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
    const db = this.loadStore();
    const product = db.products.find((p) => p.id === id);
    if (!product) return null;

    if (input.categoryName) {
      const cat = await this.ensureCategory(input.categoryName);
      product.categoryId = cat.id;
      product.category = cat.name;
    }
    if (input.name !== undefined) product.name = input.name.trim();
    if (input.description !== undefined) product.description = input.description.trim();
    if (input.price !== undefined) product.price = Number(input.price);
    if (input.stock !== undefined) product.stock = Number(input.stock);
    if (input.img !== undefined) product.img = input.img.trim();
    if (input.blobName !== undefined) product.blobName = input.blobName;
    if (input.isActive !== undefined) product.isActive = Boolean(input.isActive);

    this.saveStore();
    return product;
  }

  async deleteProduct(id: number): Promise<boolean> {
    const db = this.loadStore();
    const idx = db.products.findIndex((p) => p.id === id);
    if (idx === -1) return false;
    db.products[idx].isActive = false;
    this.saveStore();
    return true;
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
    const db = this.loadStore();
    const orderId = db.nextOrderId++;
    const now = new Date().toISOString();
    const totalAmount = input.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);

    const orderItems = input.items.map((item) => {
      const prod = db.products.find((p) => p.id === item.productId);
      if (prod && prod.stock >= item.quantity) {
        prod.stock -= item.quantity;
      }
      return {
        id: db.nextOrderItemId++,
        orderId,
        productId: item.productId,
        productName: item.productName,
        unitPrice: item.unitPrice,
        quantity: item.quantity,
        lineTotal: item.unitPrice * item.quantity,
      };
    });

    const user = db.users.find((u) => u.id === input.userId);
    const order: OrderRecord = {
      id: orderId,
      orderNumber: `SZ-${new Date().getFullYear()}-${String(orderId).padStart(5, '0')}`,
      userId: input.userId,
      customerEmail: user?.email,
      customerName: user?.fullName,
      totalAmount,
      currency: 'INR',
      orderStatus: 'Confirmed',
      shippingAddress: input.shippingAddress.trim(),
      createdAt: now,
      items: orderItems,
      transaction: {
        id: db.nextTransactionId++,
        orderId,
        gateway: input.gateway,
        gatewayMode: input.gatewayMode,
        gatewayOrderId: input.gatewayOrderId,
        gatewayPaymentId: input.gatewayPaymentId,
        amount: totalAmount,
        currency: 'INR',
        status: 'Succeeded',
        createdAt: now,
      },
    };

    db.orders.unshift(order);
    this.saveStore();
    return order;
  }

  async listOrdersByUser(userId: number): Promise<OrderRecord[]> {
    const db = this.loadStore();
    return db.orders.filter((o) => o.userId === userId);
  }

  async listAllOrders(): Promise<OrderRecord[]> {
    const db = this.loadStore();
    return [...db.orders];
  }

  async updateOrderStatus(orderId: number, status: OrderStatus): Promise<OrderRecord | null> {
    const db = this.loadStore();
    const order = db.orders.find((o) => o.id === orderId);
    if (!order) return null;
    order.orderStatus = status;
    this.saveStore();
    return order;
  }
}
