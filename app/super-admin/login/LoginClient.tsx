'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';

interface LoginClientProps {
  initialNotice?: string;
  initialError?: string;
}

export function LoginClient({ initialNotice = '', initialError = '' }: LoginClientProps) {
  const router = useRouter();
  const [stage, setStage] = useState<'email' | 'password'>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(initialError);
  const [notice, setNotice] = useState(initialNotice);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (initialNotice) setNotice(initialNotice);
  }, [initialNotice]);

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const res = await fetch('/api/super-admin/auth/check-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not continue. Please try again.');
        return;
      }
      if (data.next === 'password') {
        setStage('password');
        setNotice(data.message || 'Enter your password to continue.');

      } else if (data.next === 'verify-email') {
        router.push(`/super-admin/auth/verify-email?email=${encodeURIComponent(email.trim().toLowerCase())}`);
      } else {
        setError(data.error || 'This email is not authorized for Super Admin access.');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const res = await fetch('/api/super-admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Sign-in failed.');
        return;
      }
      router.replace(data.next || '/super-admin');
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F1F5F9] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-xl bg-[#2563EB] flex items-center justify-center text-white">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-900">Society Management</h1>
            <p className="text-xs font-medium tracking-wider text-[#2563EB] uppercase">
              Super Admin Portal
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 mb-5 text-[11px] font-medium">
          <span
            className={`px-2 py-1 rounded-full ${
              stage === 'email' ? 'bg-[#DBEAFE] text-[#1D4ED8]' : 'bg-emerald-50 text-emerald-700'
            }`}
          >
            1. Email
          </span>
          <span className="text-slate-300">/</span>
          <span
            className={`px-2 py-1 rounded-full ${
              stage === 'password' ? 'bg-[#DBEAFE] text-[#1D4ED8]' : 'bg-slate-100 text-slate-500'
            }`}
          >
            2. Password
          </span>
          <span className="text-slate-300">/</span>
          <span className="px-2 py-1 rounded-full bg-slate-100 text-slate-500">3. Authenticator</span>
        </div>

        <p className="text-sm text-slate-600 mb-5">
          {stage === 'email'
            ? 'Enter your email to continue. New Super Admins can only access this portal after a developer-issued invitation.'
            : 'Sign in with your email and password. You will then verify with your authenticator app.'}
        </p>

        {notice && (
          <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex items-start gap-2 text-sm text-emerald-700">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{notice}</span>
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2 text-sm text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {stage === 'email' ? (
          <form onSubmit={handleEmailSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Email Address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB] text-slate-900"
                  placeholder="you@example.com"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {loading ? 'Checking...' : 'Continue'}
            </button>
          </form>
        ) : (
          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div className="flex items-center justify-between rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
              <span className="text-sm text-slate-700 truncate">{email}</span>
              <button
                type="button"
                onClick={() => {
                  setStage('email');
                  setPassword('');
                  setError('');
                  setNotice('');
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer shrink-0 ml-2"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Change
              </button>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB] text-slate-900"
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        )}

        <div className="mt-6 pt-4 border-t border-slate-100 text-xs text-slate-500 space-y-1.5">
          <p>
            Super Admin accounts are created only by invitation through the secure server-side
            provisioning process. Public registration is disabled.
          </p>
          <p>
            Lost access?{' '}
            <Link href="/resident" className="text-[#2563EB] hover:text-[#1D4ED8] font-medium">
              Go to the resident portal
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
