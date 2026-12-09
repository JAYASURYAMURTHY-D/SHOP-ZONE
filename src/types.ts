export type UserRole = 'customer' | 'admin';

export interface User {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
}

export interface Product {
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

export interface CartItem {
  product: Product;
  quantity: number;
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

export interface OrderItem {
  id: number;
  orderId: number;
  productId: number;
  productName: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface Transaction {
  id: number;
  orderId: number;
  gateway: PaymentGateway;
  gatewayMode: GatewayMode;
  gatewayOrderId: string | null;
  gatewayPaymentId: string;
  amount: number;
  currency: string;
  status: string;
  createdAt: string;
}

export interface Order {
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
  items: OrderItem[];
  transaction: Transaction | null;
}

export interface AzureRuntimeStatus {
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
