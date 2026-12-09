export type UserRole = 'customer' | 'admin';

export interface UserRecord {
  id: number;
  fullName: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
}

export interface PublicUser {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface CategoryRecord {
  id: number;
  name: string;
  slug: string;
  description: string;
}

export interface ProductRecord {
  id: number;
  categoryId: number;
  category: string;
  name: string;
  description: string;
  price: number;
  stock: number;
  img: string;
  blobName?: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface OrderItemInput {
  productId: number;
  quantity: number;
}

export interface OrderItemRecord {
  id: number;
  orderId: number;
  productId: number;
  productName: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export type PaymentGateway = 'Razorpay' | 'Stripe';
export type GatewayMode = 'razorpay_test' | 'stripe_test' | 'simulated';
export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Processing'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled';

export interface TransactionRecord {
  id: number;
  orderId: number;
  gateway: PaymentGateway;
  gatewayMode: GatewayMode;
  gatewayOrderId: string | null;
  gatewayPaymentId: string;
  amount: number;
  currency: string;
  status: 'Initiated' | 'Succeeded' | 'Failed' | 'Refunded';
  createdAt: string;
}

export interface OrderRecord {
  id: number;
  orderNumber: string;
  userId: number;
  customerEmail?: string;
  customerName?: string;
  totalAmount: number;
  currency: string;
  orderStatus: OrderStatus;
  shippingAddress: string;
  createdAt: string;
  items: OrderItemRecord[];
  transaction: TransactionRecord | null;
}

export interface AzureCloudRuntime {
  keyVault: {
    configured: boolean;
    connected: boolean;
    vaultUrlConfigured: boolean;
    loadedSecretsCount: number;
  };
  sqlDatabase: {
    configured: boolean;
    connected: boolean;
    provider: 'azure_sql' | 'local_fallback';
  };
  blobStorage: {
    configured: boolean;
    connected: boolean;
    containerName: string;
    provider: 'azure_blob' | 'local_uploads';
  };
  appInsights: {
    configured: boolean;
    connected: boolean;
  };
  payments: {
    razorpayMode: 'razorpay_test' | 'simulated';
    stripeMode: 'stripe_test' | 'simulated';
  };
}

export interface DatabaseRepository {
  readonly provider: 'azure_sql' | 'local_fallback';
  init(): Promise<void>;
  countAdmins(): Promise<number>;
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: number): Promise<UserRecord | null>;
  createUser(input: {
    fullName: string;
    email: string;
    passwordHash: string;
    role: UserRole;
  }): Promise<PublicUser>;
  listCategories(): Promise<CategoryRecord[]>;
  ensureCategory(name: string): Promise<CategoryRecord>;
  listProducts(includeInactive?: boolean): Promise<ProductRecord[]>;
  findProductById(id: number): Promise<ProductRecord | null>;
  createProduct(input: {
    categoryName: string;
    name: string;
    description: string;
    price: number;
    stock: number;
    img: string;
    blobName?: string | null;
  }): Promise<ProductRecord>;
  updateProduct(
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
  ): Promise<ProductRecord | null>;
  deleteProduct(id: number): Promise<boolean>;
  createOrder(input: {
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
  }): Promise<OrderRecord>;
  listOrdersByUser(userId: number): Promise<OrderRecord[]>;
  listAllOrders(): Promise<OrderRecord[]>;
  updateOrderStatus(orderId: number, status: OrderStatus): Promise<OrderRecord | null>;
}
