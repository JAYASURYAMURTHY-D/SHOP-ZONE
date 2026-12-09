import React from 'react';
import { Minus, Plus, ShoppingCart, Trash2, X } from 'lucide-react';
import type { CartItem, PaymentGateway } from '../types';

interface CartDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  shippingAddress: string;
  razorpayMode: 'razorpay_test' | 'simulated';
  stripeMode: 'stripe_test' | 'simulated';
  processingGateway: PaymentGateway | null;
  onClose: () => void;
  onUpdateQty: (productId: number, delta: number) => void;
  onRemoveItem: (productId: number) => void;
  onShippingAddressChange: (address: string) => void;
  onPay: (gateway: PaymentGateway) => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  items,
  shippingAddress,
  razorpayMode,
  stripeMode,
  processingGateway,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onShippingAddressChange,
  onPay,
}) => {
  const subtotal = items.reduce((sum, item) => sum + item.product.price * item.quantity, 0);

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[1px]"
          onClick={onClose}
        />
      )}
      <aside
        className={`fixed right-0 top-0 z-50 flex h-full w-full max-w-sm flex-col border-l border-slate-800 bg-[#020617] p-5 shadow-2xl transition-transform duration-300 ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2">
            <ShoppingCart className="h-5 w-5 text-[#facc15]" />
            <h3 className="text-lg font-bold text-white">Your Cart</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cart"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto py-4">
          {items.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center text-center text-slate-400">
              <ShoppingCart className="mb-2 h-10 w-10 text-slate-600" />
              <p className="text-sm">Your shopping cart is empty.</p>
            </div>
          ) : (
            <ul className="space-y-3">
              {items.map(({ product, quantity }) => (
                <li
                  key={product.id}
                  className="flex items-center gap-3 rounded-xl border border-slate-800 bg-[#0f172a] p-3"
                >
                  <img
                    src={product.img}
                    alt={product.name}
                    className="h-14 w-14 shrink-0 rounded-lg object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{product.name}</p>
                    <p className="text-xs text-[#facc15]">₹{product.price.toLocaleString('en-IN')}</p>
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(product.id, -1)}
                        className="rounded bg-slate-800 p-1 text-slate-300 hover:bg-slate-700"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="min-w-[20px] text-center text-xs font-semibold">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(product.id, 1)}
                        className="rounded bg-slate-800 p-1 text-slate-300 hover:bg-slate-700"
                        aria-label="Increase quantity"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveItem(product.id)}
                    aria-label={`Remove ${product.name}`}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-500/10 hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-slate-800 pt-4">
            <div className="mb-3">
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Shipping Address
              </label>
              <textarea
                rows={2}
                value={shippingAddress}
                onChange={(e) => onShippingAddressChange(e.target.value)}
                placeholder="Street, City, State, PIN Code"
                className="w-full rounded-lg border border-slate-700 bg-[#0f172a] p-2.5 text-xs text-white placeholder-slate-500 focus:border-[#facc15] focus:outline-none"
              />
            </div>

            <div className="mb-4 flex items-center justify-between text-base font-bold">
              <span className="text-slate-300">Subtotal</span>
              <span className="text-[#facc15]">₹{subtotal.toLocaleString('en-IN')}</span>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={processingGateway !== null}
                onClick={() => onPay('Razorpay')}
                className="flex w-full items-center justify-between rounded-full bg-[#2b7cff] px-5 py-3 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
              >
                <span>
                  {processingGateway === 'Razorpay' ? 'Processing...' : 'Pay with Razorpay'}
                </span>
                <span className="rounded bg-black/25 px-2 py-0.5 text-[10px]">
                  {razorpayMode === 'razorpay_test' ? 'TEST API' : 'SIMULATED'}
                </span>
              </button>

              <button
                type="button"
                disabled={processingGateway !== null}
                onClick={() => onPay('Stripe')}
                className="flex w-full items-center justify-between rounded-full bg-[#635bff] px-5 py-3 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
              >
                <span>
                  {processingGateway === 'Stripe' ? 'Processing...' : 'Pay with Stripe'}
                </span>
                <span className="rounded bg-black/25 px-2 py-0.5 text-[10px]">
                  {stripeMode === 'stripe_test' ? 'TEST API' : 'SIMULATED'}
                </span>
              </button>
            </div>
          </div>
        )}
      </aside>
    </>
  );
};
