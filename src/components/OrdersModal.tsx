import React from 'react';
import { Package, X } from 'lucide-react';
import type { Order } from '../types';

interface OrdersModalProps {
  isOpen: boolean;
  orders: Order[];
  loading: boolean;
  onClose: () => void;
}

export const OrdersModal: React.FC<OrdersModalProps> = ({ isOpen, orders, loading, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-800 bg-[#0f172a] p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Package className="h-5 w-5 text-[#facc15]" />
            <h2 className="text-lg font-bold text-white">My Orders & Transactions</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close orders modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-4">
          {loading ? (
            <p className="py-10 text-center text-sm text-slate-400">Loading your orders...</p>
          ) : orders.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">
              You have not placed any orders yet.
            </p>
          ) : (
            orders.map((order) => (
              <div
                key={order.id}
                className="rounded-xl border border-slate-800 bg-slate-950/70 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                  <div>
                    <span className="font-bold text-[#facc15]">{order.orderNumber}</span>
                    <span className="ml-2 text-xs text-slate-400">
                      {new Date(order.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-indigo-500/20 px-2.5 py-0.5 text-xs font-semibold text-indigo-300">
                      {order.orderStatus}
                    </span>
                    <span className="text-sm font-bold text-white">
                      ₹{order.totalAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                <ul className="mt-3 space-y-1 text-xs text-slate-300">
                  {order.items.map((item) => (
                    <li key={item.id} className="flex justify-between">
                      <span>
                        {item.productName} × {item.quantity}
                      </span>
                      <span>₹{item.lineTotal.toLocaleString('en-IN')}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5 text-[11px] text-slate-400">
                  <span>Ship to: {order.shippingAddress}</span>
                  {order.transaction && (
                    <span>
                      {order.transaction.gateway} (
                      {order.transaction.gatewayMode === 'simulated'
                        ? 'Simulated Demo'
                        : 'Test API Verified'}
                      ) • Ref: {order.transaction.gatewayPaymentId}
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
