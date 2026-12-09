import React, { useState } from 'react';
import {
  Cloud,
  Database,
  Edit3,
  Image as ImageIcon,
  KeyRound,
  PackageCheck,
  PlusCircle,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../api';
import type { AzureRuntimeStatus, Category, Order, OrderStatus, Product } from '../types';

interface AdminDashboardProps {
  products: Product[];
  categories: Category[];
  orders: Order[];
  azureStatus: AzureRuntimeStatus | null;
  onRefreshProducts: () => Promise<void>;
  onRefreshOrders: () => Promise<void>;
}

const ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped',
  'Delivered',
  'Cancelled',
];

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  products,
  categories,
  orders,
  azureStatus,
  onRefreshProducts,
  onRefreshOrders,
}) => {
  const [activeTab, setActiveTab] = useState<'products' | 'orders' | 'azure'>('products');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Electronics');
  const [customCategory, setCustomCategory] = useState('');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('25');
  const [description, setDescription] = useState('');
  const [img, setImg] = useState('');
  const [blobName, setBlobName] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setCategory(categories[0]?.name || 'Electronics');
    setCustomCategory('');
    setPrice('');
    setStock('25');
    setDescription('');
    setImg('');
    setBlobName(null);
  };

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setFeedback(null);
    try {
      const res = await api.uploadImage(file);
      setImg(res.imageUrl);
      setBlobName(res.blobName);
      setFeedback({
        type: 'ok',
        text: `Image uploaded via ${res.provider === 'azure_blob' ? 'Azure Blob Storage' : 'Local /uploads Fallback'}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Image upload failed.',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);

    const chosenCategory = category === '__custom__' ? customCategory.trim() : category;
    if (!chosenCategory) {
      setFeedback({ type: 'err', text: 'Please enter a category name.' });
      setSaving(false);
      return;
    }

    try {
      if (editingId !== null) {
        await api.updateProduct(editingId, {
          name,
          category: chosenCategory,
          description,
          price: Number(price),
          stock: Number(stock),
          img,
        });
        setFeedback({ type: 'ok', text: `Updated "${name}" successfully.` });
      } else {
        await api.createProduct({
          name,
          category: chosenCategory,
          description,
          price: Number(price),
          stock: Number(stock),
          img,
          blobName,
        });
        setFeedback({ type: 'ok', text: `Added "${name}" to catalog.` });
      }
      resetForm();
      await onRefreshProducts();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save product.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (p: Product) => {
    setEditingId(p.id);
    setName(p.name);
    const known = categories.some((c) => c.name === p.category);
    if (known) {
      setCategory(p.category);
      setCustomCategory('');
    } else {
      setCategory('__custom__');
      setCustomCategory(p.category);
    }
    setPrice(String(p.price));
    setStock(String(p.stock));
    setDescription(p.description || '');
    setImg(p.img);
    setBlobName(p.blobName || null);
    setFeedback(null);
  };

  const handleDelete = async (p: Product) => {
    try {
      await api.deleteProduct(p.id);
      setFeedback({ type: 'ok', text: `Removed "${p.name}" from active catalog.` });
      await onRefreshProducts();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to remove product.',
      });
    }
  };

  const handleStatusChange = async (orderId: number, status: OrderStatus) => {
    try {
      await api.updateOrderStatus(orderId, status);
      await onRefreshOrders();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update order status.',
      });
    }
  };

  return (
    <section
      id="adminArea"
      className="mx-auto my-8 max-w-7xl rounded-2xl border border-slate-800 bg-[#0f172a] p-6 shadow-xl"
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-2xl font-bold text-[#facc15]">Admin Dashboard</h2>
          <p className="text-xs text-slate-400">
            Manage ShopZone catalog, Azure Blob media uploads, customer orders, and cloud services
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('products')}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
              activeTab === 'products'
                ? 'bg-[#facc15] text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            Products ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
              activeTab === 'orders'
                ? 'bg-[#facc15] text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            Orders & Transactions ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('azure')}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
              activeTab === 'azure'
                ? 'bg-[#facc15] text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            Azure Cloud Integration
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`mb-5 rounded-xl border px-4 py-3 text-xs ${
            feedback.type === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : 'border-red-500/40 bg-red-500/10 text-red-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {activeTab === 'products' && (
        <div className="grid gap-8 lg:grid-cols-12">
          <form
            onSubmit={handleSubmitProduct}
            className="space-y-3.5 rounded-xl border border-slate-800 bg-slate-950/70 p-5 lg:col-span-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-bold text-white">
                <PlusCircle className="h-4 w-4 text-[#facc15]" />
                {editingId !== null ? 'Edit Product' : 'Add New Product'}
              </h3>
              {editingId !== null && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-300">Product Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Surface Laptop Studio"
                className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2 text-sm text-white focus:border-[#facc15] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-slate-300">Price (₹)</label>
                <input
                  type="number"
                  required
                  min="0"
                  step="1"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="25000"
                  className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2 text-sm text-white focus:border-[#facc15] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">Stock</label>
                <input
                  type="number"
                  required
                  min="0"
                  step="1"
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2 text-sm text-white focus:border-[#facc15] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-300">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2 text-sm text-white focus:border-[#facc15] focus:outline-none"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
                <option value="__custom__">+ Custom Category</option>
              </select>
              {category === '__custom__' && (
                <input
                  type="text"
                  required
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  placeholder="Enter new category name"
                  className="mt-2 w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2 text-sm text-white focus:border-[#facc15] focus:outline-none"
                />
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-300">Description</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short product summary"
                className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2 text-sm text-white focus:border-[#facc15] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-300">
                Product Image (Upload to Azure Blob Storage or paste URL)
              </label>
              <div className="flex items-center gap-2">
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-white hover:bg-slate-700">
                  <Upload className="h-3.5 w-3.5 text-[#facc15]" />
                  <span>{uploading ? 'Uploading...' : 'Upload Image'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={handleImageFileChange}
                    className="hidden"
                  />
                </label>
                <span className="text-[11px] text-slate-400">Max 5MB</span>
              </div>
              <input
                type="text"
                required
                value={img}
                onChange={(e) => setImg(e.target.value)}
                placeholder="/images/products/... or https://..."
                className="mt-2 w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2 text-sm text-white focus:border-[#facc15] focus:outline-none"
              />
              {img && (
                <div className="mt-2 flex items-center gap-2 text-xs text-slate-400">
                  <ImageIcon className="h-4 w-4 text-[#facc15]" />
                  <span className="truncate">{img}</span>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={saving || uploading}
              className="w-full rounded-lg bg-[#facc15] py-2.5 text-sm font-bold text-slate-950 transition hover:bg-yellow-300 disabled:opacity-60"
            >
              {saving
                ? 'Saving...'
                : editingId !== null
                  ? 'Save Product Changes'
                  : 'Add Product'}
            </button>
          </form>

          <div className="overflow-x-auto lg:col-span-7">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2.5 pr-3">Product</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Price</th>
                  <th className="py-2.5 px-3">Stock</th>
                  <th className="py-2.5 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-900/60">
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={p.img}
                          alt={p.name}
                          className="h-9 w-9 rounded object-cover"
                        />
                        <span className="font-medium text-white">{p.name}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-slate-300">{p.category}</td>
                    <td className="px-3 py-2.5 font-semibold text-[#facc15]">
                      ₹{p.price.toLocaleString('en-IN')}
                    </td>
                    <td className="px-3 py-2.5 text-slate-300">{p.stock}</td>
                    <td className="py-2.5 pl-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleEdit(p)}
                          className="rounded bg-slate-800 p-1.5 text-slate-300 hover:bg-indigo-500 hover:text-white"
                          title="Edit product"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(p)}
                          className="rounded bg-slate-800 p-1.5 text-slate-300 hover:bg-red-500 hover:text-white"
                          title="Remove product"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'orders' && (
        <div className="overflow-x-auto">
          {orders.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">
              No customer orders have been placed yet.
            </p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2.5 pr-3">Order #</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Items</th>
                  <th className="py-2.5 px-3">Payment</th>
                  <th className="py-2.5 px-3">Total</th>
                  <th className="py-2.5 pl-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td className="py-3 pr-3 font-semibold text-[#facc15]">
                      {order.orderNumber}
                    </td>
                    <td className="px-3 py-3 text-slate-300">
                      <div>{order.customerName || `User #${order.userId}`}</div>
                      <div className="text-[11px] text-slate-500">{order.customerEmail}</div>
                    </td>
                    <td className="px-3 py-3 text-slate-300">
                      {order.items.map((i) => `${i.productName} (×${i.quantity})`).join(', ')}
                    </td>
                    <td className="px-3 py-3 text-slate-300">
                      {order.transaction ? (
                        <div>
                          <span className="font-medium text-white">
                            {order.transaction.gateway}
                          </span>
                          <span className="ml-1.5 rounded bg-slate-800 px-1.5 py-0.5 text-[10px]">
                            {order.transaction.gatewayMode === 'simulated' ? 'Simulated' : 'Test API'}
                          </span>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-3 py-3 font-bold text-white">
                      ₹{order.totalAmount.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 pl-3">
                      <select
                        value={order.orderStatus}
                        onChange={(e) =>
                          handleStatusChange(order.id, e.target.value as OrderStatus)
                        }
                        className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                      >
                        {ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {activeTab === 'azure' && azureStatus && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Database className="h-4 w-4 text-[#facc15]" />
              Azure SQL Database
            </div>
            <p className="mt-2 text-xs text-slate-300">
              Active Provider:{' '}
              <span className="font-semibold text-[#facc15]">
                {azureStatus.sqlDatabase.provider === 'azure_sql'
                  ? 'Microsoft Azure SQL'
                  : 'Local Dev Store'}
              </span>
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              Uses parameterized mssql queries for Users, Categories, Products, Orders & Transactions.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Cloud className="h-4 w-4 text-[#facc15]" />
              Azure Blob Storage
            </div>
            <p className="mt-2 text-xs text-slate-300">
              Active Provider:{' '}
              <span className="font-semibold text-[#facc15]">
                {azureStatus.blobStorage.provider === 'azure_blob'
                  ? `Azure Blob (${azureStatus.blobStorage.containerName})`
                  : 'Local /uploads Fallback'}
              </span>
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              Streams media securely via server-side container client without exposing storage keys.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <KeyRound className="h-4 w-4 text-[#facc15]" />
              Azure Key Vault
            </div>
            <p className="mt-2 text-xs text-slate-300">
              Status:{' '}
              <span className="font-semibold text-[#facc15]">
                {azureStatus.keyVault.connected
                  ? `Connected (${azureStatus.keyVault.loadedSecretsCount} secrets)`
                  : 'Environment Fallback'}
              </span>
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              Hydrates DB strings, payment keys, and session secrets via Managed Identity.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <PackageCheck className="h-4 w-4 text-[#facc15]" />
              Application Insights
            </div>
            <p className="mt-2 text-xs text-slate-300">
              Telemetry:{' '}
              <span className="font-semibold text-[#facc15]">
                {azureStatus.appInsights.connected ? 'Active (Azure Monitor)' : 'Local Console Logging'}
              </span>
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              Captures HTTP requests, exceptions, checkout events, and App Service diagnostics.
            </p>
          </div>
        </div>
      )}
    </section>
  );
};
