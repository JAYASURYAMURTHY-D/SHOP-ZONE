import type {
  AzureRuntimeStatus,
  Category,
  Order,
  OrderStatus,
  PaymentGateway,
  Product,
  User,
} from './types';

let inMemoryAuthToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryAuthToken;
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (inMemoryAuthToken) {
    headers.set('Authorization', `Bearer ${inMemoryAuthToken}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getHealth: () => request<{ status: string; azure: AzureRuntimeStatus }>('/api/health'),

  getBootstrapStatus: () =>
    request<{ needsAdminSetup: boolean; envAdminConfigured: boolean }>('/api/auth/bootstrap-status'),

  setupAdmin: (payload: { fullName: string; email: string; password: string }) =>
    request<{ token: string; user: User }>('/api/auth/admin-setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  register: (payload: { fullName: string; email: string; password: string }) =>
    request<{ token: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getCategories: () => request<{ categories: Category[] }>('/api/categories'),

  getProducts: (includeInactive = false) =>
    request<{ products: Product[] }>(`/api/products${includeInactive ? '?includeInactive=true' : ''}`),

  createProduct: (payload: {
    name: string;
    category: string;
    description: string;
    price: number;
    stock: number;
    img: string;
    blobName?: string | null;
  }) =>
    request<{ product: Product }>('/api/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateProduct: (
    id: number,
    payload: Partial<{
      name: string;
      category: string;
      description: string;
      price: number;
      stock: number;
      img: string;
    }>
  ) =>
    request<{ product: Product }>(`/api/products/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteProduct: (id: number) =>
    request<{ success: boolean }>(`/api/products/${id}`, {
      method: 'DELETE',
    }),

  uploadImage: (file: File) => {
    const formData = new FormData();
    formData.append('image', file);
    return request<{ imageUrl: string; blobName: string; provider: string }>('/api/upload', {
      method: 'POST',
      body: formData,
    });
  },

  checkout: (payload: {
    gateway: PaymentGateway;
    shippingAddress: string;
    items: Array<{ productId: number; quantity: number }>;
  }) =>
    request<{ order: Order; paymentMode: string }>('/api/payments/checkout', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMyOrders: () => request<{ orders: Order[] }>('/api/orders'),

  getAllOrders: () => request<{ orders: Order[] }>('/api/admin/orders'),

  updateOrderStatus: (orderId: number, status: OrderStatus) =>
    request<{ order: Order }>(`/api/admin/orders/${orderId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
};
