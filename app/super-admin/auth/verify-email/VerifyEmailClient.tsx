'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Loader2,
  Mail,
  ShieldCheck,
} from 'lucide-react';

export function VerifyEmailClient({ email }: { email: string }) {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(
    'If this email has a pending Super Admin invitation, a 6-digit verification code has been sent. The code expires automatically.'
  );
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!/^[0-9]{6}$/.test(code)) {
      setError('Enter the complete 6-digit verification code.');
      return;
    }
    setVerifying(true);
    try {
      const res = await fetch('/api/super-admin/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, token: code }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Invalid or expired verification code.');
        return;
      }
      router.replace(data.next || '/super-admin/auth/set-password');
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setVerifying(false);
    }
  }

  async function handleResend() {
    if (resending || cooldown > 0) return;
    setError('');
    setResending(true);
    try {
      const res = await fetch('/api/super-admin/auth/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not request a new code. Please wait and try again.');
        return;
      }
      setNotice(
        data.message ||
          'If this email has a pending Super Admin invitation, a new 6-digit code has been sent.'
      );
      setCooldown(30);
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setResending(false);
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
            <h1 className="text-lg font-semibold text-slate-900">Verify Your Email</h1>
            <p className="text-xs font-medium tracking-wider text-[#2563EB] uppercase">
              Super Admin Invitation Setup
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 mb-5 text-[11px] font-medium">
          <span className="px-2 py-1 rounded-full bg-emerald-50 text-emerald-700">1. Email</span>
          <span className="text-slate-300">/</span>
          <span className="px-2 py-1 rounded-full bg-[#DBEAFE] text-[#1D4ED8]">2. Verify code</span>
          <span className="text-slate-300">/</span>
          <span className="px-2 py-1 rounded-full bg-slate-100 text-slate-500">3. Set password</span>
        </div>

        <div className="mb-4 rounded-lg bg-[#DBEAFE] border border-blue-200 px-3.5 py-2.5 text-xs text-blue-800 flex items-center gap-2">
          <Mail className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            Code sent to <strong>{email}</strong>
          </span>
        </div>

        {notice && (
          <div className="mb-4 p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-start gap-2 text-xs text-slate-600">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-slate-400" />
            <span>{notice}</span>
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2 text-sm text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              6-Digit Verification Code
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                pattern="[0-9]{6}"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB] text-slate-900 tracking-[0.35em] tabular-nums"
                placeholder="000000"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={verifying || code.length !== 6}
            className="w-full py-2.5 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
          >
            {verifying && <Loader2 className="w-4 h-4 animate-spin" />}
            {verifying ? 'Verifying...' : 'Verify Code'}
          </button>
        </form>

        <div className="mt-4 flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={handleResend}
            disabled={resending || cooldown > 0}
            className="font-medium text-[#2563EB] hover:text-[#1D4ED8] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer inline-flex items-center gap-1.5"
          >
            {resending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
          </button>
          <Link
            href="/super-admin/login"
            className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back
          </Link>
        </div>

        <p className="mt-6 pt-4 border-t border-slate-100 text-xs text-slate-500">
          Only invited Super Admin accounts can complete this step. Uninvited email addresses will
          not receive a code.
        </p>
      </div>
    </div>
  );
}
