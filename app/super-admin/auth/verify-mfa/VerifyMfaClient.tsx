'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  KeyRound,
  Loader2,
  LogOut,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';

export function VerifyMfaClient({ email }: { email: string }) {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!/^[0-9]{6}$/.test(code)) {
      setError('Enter the complete 6-digit code from your authenticator app.');
      return;
    }

    setVerifying(true);
    try {
      const challengeRes = await fetch('/api/super-admin/auth/mfa/challenge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const challengeData = await challengeRes.json();
      if (!challengeRes.ok) {
        setError(challengeData.error || 'Could not start MFA verification.');
        return;
      }

      const verifyRes = await fetch('/api/super-admin/auth/mfa/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          factorId: challengeData.factorId,
          challengeId: challengeData.challengeId,
          code,
        }),
      });
      const verifyData = await verifyRes.json();
      if (!verifyRes.ok) {
        setError(verifyData.error || 'Invalid verification code.');
        return;
      }

      router.replace(verifyData.next || '/super-admin');
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setVerifying(false);
    }
  }

  async function handleSignOut() {
    await fetch('/api/super-admin/auth/logout', { method: 'POST' }).catch(() => null);
    window.location.assign('/super-admin/login');
  }

  return (
    <div className="min-h-screen bg-[#F1F5F9] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-xl bg-[#2563EB] flex items-center justify-center text-white">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-900">Two-Factor Verification</h1>
            <p className="text-xs font-medium tracking-wider text-[#2563EB] uppercase">
              Authenticator Code Required
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 mb-5 text-[11px] font-medium">
          <span className="px-2 py-1 rounded-full bg-emerald-50 text-emerald-700">1. Password</span>
          <span className="text-slate-300">/</span>
          <span className="px-2 py-1 rounded-full bg-[#DBEAFE] text-[#1D4ED8]">
            2. Authenticator code
          </span>
          <span className="text-slate-300">/</span>
          <span className="px-2 py-1 rounded-full bg-slate-100 text-slate-500">3. Dashboard</span>
        </div>

        <div className="mb-5 rounded-lg bg-[#DBEAFE] border border-blue-200 px-3.5 py-2.5 text-xs text-blue-800 flex items-center gap-2">
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            Verifying <strong>{email}</strong>
          </span>
        </div>

        <p className="text-sm text-slate-600 mb-4">
          Open your authenticator app and enter the current 6-digit code for Anmol Ratan Super Admin.
          Dashboard access requires MFA assurance level aal2.
        </p>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2 text-sm text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Authenticator Code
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
            {verifying ? 'Verifying...' : 'Verify & Continue'}
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
          <p className="text-xs text-slate-500">Code refreshes every 30 seconds in your app.</p>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
