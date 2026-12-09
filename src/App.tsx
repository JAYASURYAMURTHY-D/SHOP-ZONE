import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  LogOut,
  Package,
  Search,
  Shield,
  ShoppingCart,
  UserCheck,
} from 'lucide-react';
import { api, setAuthToken } from './api';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthModal } from './components/AuthModal';
import { CartDrawer } from './components/CartDrawer';
import { OrdersModal } from './components/OrdersModal';
import type {
  AzureRuntimeStatus,
  CartItem,
  Category,
  Order,
  PaymentGateway,
  Product,
  User,
} from './types';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialTab, setAuthInitialTab] = useState<'login' | 'register' | 'admin-setup'>('login');

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [azureStatus, setAzureStatus] = useState<AzureRuntimeStatus | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [shippingAddress, setShippingAddress] = useState('');

  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [adminOrders, setAdminOrders] = useState<Order[]>([]);

  const [ordersModalOpen, setOrdersModalOpen] = useState(false);
  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  const [processingGateway, setProcessingGateway] = useState<PaymentGateway | null>(null);
  const [latestReceipt, setLatestReceipt] = useState<Order | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  const refreshCatalog = useCallback(async () => {
    const [catRes, prodRes] = await Promise.all([api.getCategories(), api.getProducts(false)]);
    setCategories(catRes.categories);
    setProducts(prodRes.products);
  }, []);

  const refreshAdminOrders = useCallback(async () => {
    try {
      const res = await api.getAllOrders();
      setAdminOrders(res.orders);
    } catch {
      // Ignore if not admin
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [healthRes, bootRes] = await Promise.all([
          api.getHealth(),
          api.getBootstrapStatus(),
        ]);
        if (!active) return;
        setAzureStatus(healthRes.azure);
        setNeedsAdminSetup(bootRes.needsAdminSetup);
        await refreshCatalog();
      } catch (err) {
        if (active) {
          showToast('err', err instanceof Error ? err.message : 'Unable to load store catalog.');
        }
      } finally {
        if (active) setLoadingCatalog(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshCatalog, showToast]);

  const handleAuthSuccess = async (loggedInUser: User) => {
    setUser(loggedInUser);
    setAuthModalOpen(false);
    setNeedsAdminSetup(false);
    showToast('ok', `Signed in as ${loggedInUser.fullName} (${loggedInUser.role})`);
    if (loggedInUser.role === 'admin') {
      setShowAdminPanel(true);
      await refreshAdminOrders();
    }
  };

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    setShowAdminPanel(false);
    setAdminOrders([]);
    setMyOrders([]);
    showToast('ok', 'Signed out of ShopZone.');
  };

  const handleOpenOrders = async () => {
    if (!user) {
      setAuthInitialTab('login');
      setAuthModalOpen(true);
      return;
    }
    setOrdersModalOpen(true);
    setLoadingOrders(true);
    try {
      const res = await api.getMyOrders();
      setMyOrders(res.orders);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to fetch orders.');
    } finally {
      setLoadingOrders(false);
    }
  };

  const addToCart = (product: Product) => {
    if (product.stock <= 0) {
      showToast('err', `${product.name} is currently out of stock.`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock) {
          showToast('err', `Maximum available stock reached for ${product.name}.`);
          return prev;
        }
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
    showToast('ok', `Added ${product.name} to cart.`);
  };

  const updateCartQty = (productId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          if (nextQty > item.product.stock) return item;
          return { ...item, quantity: nextQty };
        })
        .filter((item): item is CartItem => item !== null)
    );
  };

  const removeFromCart = (productId: number) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const handleCheckout = async (gateway: PaymentGateway) => {
    if (cart.length === 0) {
      showToast('err', 'Your cart is empty. Add items before checking out.');
      return;
    }
    if (!user) {
      setAuthInitialTab('login');
      setAuthModalOpen(true);
      showToast('err', 'Please sign in or register to complete checkout.');
      return;
    }
    if (shippingAddress.trim().length < 6) {
      setCartOpen(true);
      showToast('err', 'Please enter your shipping address in the cart panel.');
      return;
    }

    setProcessingGateway(gateway);
    try {
      const res = await api.checkout({
        gateway,
        shippingAddress: shippingAddress.trim(),
        items: cart.map((i) => ({ productId: i.product.id, quantity: i.quantity })),
      });

      setCart([]);
      setCartOpen(false);
      setLatestReceipt(res.order);
      await refreshCatalog();
      if (user.role === 'admin') {
        await refreshAdminOrders();
      }
      showToast(
        'ok',
        `Order ${res.order.orderNumber} confirmed via ${gateway} (${
          res.paymentMode === 'simulated' ? 'Simulated Demo' : 'Test Mode'
        }).`
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setProcessingGateway(null);
    }
  };

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const matchesCategory = selectedCategory === 'All' || p.category === selectedCategory;
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [products, searchQuery, selectedCategory]);

  const groupedCategories = useMemo(() => {
    const map = new Map<string, Product[]>();
    for (const p of filteredProducts) {
      const arr = map.get(p.category) || [];
      arr.push(p);
      map.set(p.category, arr);
    }
    return Array.from(map.entries());
  }, [filteredProducts]);

  const totalCartItems = cart.reduce((sum, i) => sum + i.quantity, 0);
  const totalCartAmount = cart.reduce((sum, i) => sum + i.product.price * i.quantity, 0);

  const razorpayMode = azureStatus?.payments.razorpayMode || 'simulated';
  const stripeMode = azureStatus?.payments.stripeMode || 'simulated';

  return (
    <div className="min-h-screen bg-[#020617] text-white">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-900 bg-[#020617]/95 px-6 py-4 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <a href="#top" className="logo text-2xl font-bold tracking-tight text-[#facc15]">
            ShopZone
          </a>

          <div className="relative flex-1 max-w-md min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search laptops, headphones, fashion, gadgets..."
              className="w-full rounded-full border border-slate-800 bg-[#0f172a] py-2 pl-9 pr-4 text-xs text-white placeholder-slate-400 focus:border-[#facc15] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="flex items-center gap-1.5 rounded-full bg-[#6366f1] px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-400"
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              <span>Cart ({totalCartItems})</span>
            </button>

            {user && (
              <button
                type="button"
                onClick={handleOpenOrders}
                className="flex items-center gap-1.5 rounded-full border border-slate-700 bg-[#0f172a] px-4 py-2 text-xs font-semibold text-slate-200 transition hover:border-[#facc15]"
              >
                <Package className="h-3.5 w-3.5 text-[#facc15]" />
                <span>Orders</span>
              </button>
            )}

            {user?.role === 'admin' && (
              <button
                type="button"
                onClick={() => {
                  setShowAdminPanel((prev) => !prev);
                  if (!showAdminPanel) {
                    refreshAdminOrders();
                  }
                }}
                className="flex items-center gap-1.5 rounded-full bg-[#facc15] px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-yellow-300"
              >
                <Shield className="h-3.5 w-3.5" />
                <span>{showAdminPanel ? 'Hide Admin' : 'Admin Dashboard'}</span>
              </button>
            )}

            {user ? (
              <div className="flex items-center gap-2">
                <span className="hidden items-center gap-1.5 rounded-full border border-slate-800 bg-[#0f172a] px-3 py-1.5 text-xs text-slate-300 sm:inline-flex">
                  <UserCheck className="h-3.5 w-3.5 text-[#facc15]" />
                  <span>{user.email}</span>
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center gap-1 rounded-full bg-[#6366f1] px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-400"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Logout</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                {needsAdminSetup && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthInitialTab('admin-setup');
                      setAuthModalOpen(true);
                    }}
                    className="rounded-full bg-[#facc15] px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-yellow-300"
                  >
                    Admin Setup
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setAuthInitialTab('login');
                    setAuthModalOpen(true);
                  }}
                  className="rounded-full bg-[#6366f1] px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-400"
                >
                  Sign In / Register
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 rounded-xl border px-4 py-3 text-xs font-medium shadow-xl ${
            toast.type === 'ok'
              ? 'border-emerald-500/40 bg-slate-900 text-emerald-300'
              : 'border-red-500/40 bg-slate-900 text-red-300'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Hero Section */}
      <section id="top" className="px-5 py-16 text-center">
        <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">
          Secure Cloud Shopping
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-300 sm:text-base">
          ShopZone Cloud Store — Powered by Microsoft Azure App Service, Azure SQL Database,
          Azure Blob Storage & Key Vault
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="rounded-full bg-[#6366f1] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400"
          >
            🛒 Cart ({totalCartItems})
          </button>
          <a
            href="#shop"
            className="rounded-full bg-[#facc15] px-6 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-yellow-300"
          >
            Explore Catalog
          </a>
        </div>

        {/* Category Filter Tabs */}
        <div className="mx-auto mt-10 flex max-w-4xl flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory('All')}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
              selectedCategory === 'All'
                ? 'bg-[#facc15] text-slate-950'
                : 'border border-slate-800 bg-[#0f172a] text-slate-300 hover:border-slate-600'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.name)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                selectedCategory === cat.name
                  ? 'bg-[#facc15] text-slate-950'
                  : 'border border-slate-800 bg-[#0f172a] text-slate-300 hover:border-slate-600'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </section>

      {/* Admin Dashboard (Visible to authenticated admins) */}
      {user?.role === 'admin' && showAdminPanel && (
        <div className="px-6">
          <AdminDashboard
            products={products}
            categories={categories}
            orders={adminOrders}
            azureStatus={azureStatus}
            onRefreshProducts={refreshCatalog}
            onRefreshOrders={refreshAdminOrders}
          />
        </div>
      )}

      {/* Product Catalog by Category */}
      <main id="shop" className="mx-auto max-w-7xl px-6 pb-12">
        {loadingCatalog ? (
          <div className="py-16 text-center text-sm text-slate-400">
            Loading ShopZone catalog...
          </div>
        ) : groupedCategories.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-400">
            No matching products found.
          </div>
        ) : (
          groupedCategories.map(([categoryName, categoryProducts]) => (
            <div key={categoryName} className="mb-14">
              <h2 className="mb-5 text-2xl font-bold text-[#facc15]">{categoryName}</h2>
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {categoryProducts.map((p) => (
                  <article
                    key={p.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-slate-800/80 bg-[#0f172a] transition duration-200 hover:-translate-y-1 hover:border-slate-700"
                  >
                    <img
                      src={p.img}
                      alt={p.name}
                      className="h-[200px] w-full object-cover"
                      loading="lazy"
                    />
                    <div className="flex flex-1 flex-col justify-between p-4 text-center">
                      <div>
                        <h3 className="text-base font-semibold text-white">{p.name}</h3>
                        <p className="mt-1 line-clamp-2 text-xs text-slate-400">{p.description}</p>
                        <p className="mt-2.5 text-lg font-bold text-[#facc15]">
                          ₹{p.price.toLocaleString('en-IN')}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {p.stock > 0 ? `In stock (${p.stock})` : 'Out of stock'}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={p.stock <= 0}
                        onClick={() => addToCart(p)}
                        className="mt-3 w-full rounded-full bg-[#6366f1] py-2 text-sm font-semibold text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {p.stock > 0 ? 'Add' : 'Unavailable'}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          ))
        )}
      </main>

      {/* Latest Order Confirmation Receipt */}
      {latestReceipt && (
        <section className="mx-auto mb-10 max-w-2xl px-6">
          <div className="rounded-2xl border border-emerald-500/40 bg-[#0f172a] p-6 text-left shadow-xl">
            <div className="flex items-center gap-2.5 text-emerald-400">
              <CheckCircle2 className="h-6 w-6" />
              <h3 className="text-lg font-bold">Order Confirmed: {latestReceipt.orderNumber}</h3>
            </div>
            <p className="mt-2 text-xs text-slate-300">
              Total Paid: <strong className="text-[#facc15]">₹{latestReceipt.totalAmount.toLocaleString('en-IN')}</strong>{' '}
              • Gateway:{' '}
              <strong>
                {latestReceipt.transaction?.gateway} (
                {latestReceipt.transaction?.gatewayMode === 'simulated'
                  ? 'Simulated Demo Mode'
                  : 'Test Mode API Verified'}
                )
              </strong>
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Transaction ID: {latestReceipt.transaction?.gatewayPaymentId}
            </p>
          </div>
        </section>
      )}

      {/* Checkout Section */}
      <section className="border-t border-slate-900 bg-[#020617] px-6 py-12 text-center">
        <div className="mx-auto max-w-2xl">
          <h2 className="text-2xl font-bold text-white">Checkout</h2>
          <p className="mt-1 text-xs text-slate-400">
            Cart Total:{' '}
            <span className="font-semibold text-[#facc15]">
              ₹{totalCartAmount.toLocaleString('en-IN')}
            </span>{' '}
            ({totalCartItems} item{totalCartItems === 1 ? '' : 's'})
          </p>

          <div className="mx-auto mt-4 max-w-md text-left">
            <label className="mb-1 block text-xs text-slate-300">Shipping Address</label>
            <input
              type="text"
              value={shippingAddress}
              onChange={(e) => setShippingAddress(e.target.value)}
              placeholder="Enter delivery address (Street, City, PIN)"
              className="w-full rounded-lg border border-slate-800 bg-[#0f172a] px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:border-[#facc15] focus:outline-none"
            />
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              disabled={processingGateway !== null}
              onClick={() => handleCheckout('Razorpay')}
              className="rounded-full bg-[#2b7cff] px-7 py-3.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
            >
              {processingGateway === 'Razorpay' ? 'Processing...' : 'Pay with Razorpay'}{' '}
              <span className="ml-1 rounded bg-black/25 px-2 py-0.5 text-[10px]">
                {razorpayMode === 'razorpay_test' ? 'Test Mode' : 'Simulated'}
              </span>
            </button>

            <button
              type="button"
              disabled={processingGateway !== null}
              onClick={() => handleCheckout('Stripe')}
              className="rounded-full bg-[#635bff] px-7 py-3.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
            >
              {processingGateway === 'Stripe' ? 'Processing...' : 'Pay with Stripe'}{' '}
              <span className="ml-1 rounded bg-black/25 px-2 py-0.5 text-[10px]">
                {stripeMode === 'stripe_test' ? 'Test Mode' : 'Simulated'}
              </span>
            </button>
          </div>
          <p className="mt-3 text-[11px] text-slate-500">
            Gateways marked &ldquo;Simulated&rdquo; process demo transactions locally when test API
            keys are not configured on the server.
          </p>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-900 py-6 text-center text-xs text-slate-400">
        © {new Date().getFullYear()} ShopZone | Microsoft Azure Cloud E-Commerce
      </footer>

      {/* Modals & Drawers */}
      <AuthModal
        isOpen={authModalOpen}
        needsAdminSetup={needsAdminSetup}
        initialTab={authInitialTab}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={handleAuthSuccess}
      />

      <CartDrawer
        isOpen={cartOpen}
        items={cart}
        shippingAddress={shippingAddress}
        razorpayMode={razorpayMode}
        stripeMode={stripeMode}
        processingGateway={processingGateway}
        onClose={() => setCartOpen(false)}
        onUpdateQty={updateCartQty}
        onRemoveItem={removeFromCart}
        onShippingAddressChange={setShippingAddress}
        onPay={handleCheckout}
      />

      <OrdersModal
        isOpen={ordersModalOpen}
        orders={myOrders}
        loading={loadingOrders}
        onClose={() => setOrdersModalOpen(false)}
      />
    </div>
  );
}
