import React, { useState } from 'react';
import { Lock, Mail, ShieldCheck, User as UserIcon, X } from 'lucide-react';
import { api, setAuthToken } from '../api';
import type { User } from '../types';

interface AuthModalProps {
  isOpen: boolean;
  needsAdminSetup: boolean;
  initialTab?: 'login' | 'register' | 'admin-setup';
  onClose: () => void;
  onSuccess: (user: User) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  needsAdminSetup,
  initialTab = 'login',
  onClose,
  onSuccess,
}) => {
  const [tab, setTab] = useState<'login' | 'register' | 'admin-setup'>(
    needsAdminSetup && initialTab === 'admin-setup' ? 'admin-setup' : initialTab
  );
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      let result: { token: string; user: User };
      if (tab === 'admin-setup') {
        result = await api.setupAdmin({ fullName, email, password });
      } else if (tab === 'register') {
        result = await api.register({ fullName, email, password });
      } else {
        result = await api.login({ email, password });
      }
      setAuthToken(result.token);
      onSuccess(result.user);
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-md rounded-2xl border border-slate-800 bg-[#0f172a] p-7 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close authentication modal"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-5 text-center">
          <span className="text-2xl font-bold text-[#facc15]">ShopZone</span>
          <p className="mt-1 text-xs text-slate-400">Secure Cloud Store Authentication</p>
        </div>

        <div className="mb-5 flex gap-2 rounded-xl bg-slate-950/70 p-1">
          <button
            type="button"
            onClick={() => {
              setTab('login');
              setError(null);
            }}
            className={`flex-1 rounded-lg py-2 text-xs font-semibold transition ${
              tab === 'login' ? 'bg-[#6366f1] text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setError(null);
            }}
            className={`flex-1 rounded-lg py-2 text-xs font-semibold transition ${
              tab === 'register' ? 'bg-[#6366f1] text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Register
          </button>
          {needsAdminSetup && (
            <button
              type="button"
              onClick={() => {
                setTab('admin-setup');
                setError(null);
              }}
              className={`flex-1 rounded-lg py-2 text-xs font-semibold transition ${
                tab === 'admin-setup'
                  ? 'bg-[#facc15] text-slate-950'
                  : 'text-[#facc15] hover:bg-slate-800'
              }`}
            >
              Admin Setup
            </button>
          )}
        </div>

        {tab === 'admin-setup' && (
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-3 text-xs text-yellow-200">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#facc15]" />
            <span>
              First-run setup: Create the primary Store Administrator account. This one-time setup
              locks automatically once claimed.
            </span>
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {(tab === 'register' || tab === 'admin-setup') && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Full Name</label>
              <div className="relative">
                <UserIcon className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-[#facc15] focus:outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Email Address</label>
            <div className="relative">
              <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-[#facc15] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Password {tab === 'admin-setup' ? '(min 8 chars)' : tab === 'register' ? '(min 6 chars)' : ''}
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="password"
                required
                minLength={tab === 'admin-setup' ? 8 : tab === 'register' ? 6 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-[#facc15] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 w-full rounded-lg bg-[#facc15] py-2.5 text-sm font-bold text-slate-950 transition hover:bg-yellow-300 disabled:opacity-60"
          >
            {submitting
              ? 'Please wait...'
              : tab === 'admin-setup'
                ? 'Claim Administrator Account'
                : tab === 'register'
                  ? 'Create Customer Account'
                  : 'Sign In to ShopZone'}
          </button>
        </form>
      </div>
    </div>
  );
};
