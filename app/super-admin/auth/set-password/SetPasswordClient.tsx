'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { checkPasswordStrength, PASSWORD_RULES } from '@/lib/super-admin/password';

export function SetPasswordClient({ email }: { email: string }) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const strength = checkPasswordStrength(password);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!strength.valid) {
      setError(strength.issues[0] || 'Choose a stronger password.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/super-admin/auth/set-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, confirmPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not set the password. Please try again.');
        return;
      }
      window.location.assign(data.next || '/super-admin/login?setup=complete');
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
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
            <h1 className="text-lg font-semibold text-slate-900">Set Your Password</h1>
            <p className="text-xs font-medium tracking-wider text-[#2563EB] uppercase">
              Super Admin Invitation Setup
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 mb-5 text-[11px] font-medium">
          <span className="px-2 py-1 rounded-full bg-emerald-50 text-emerald-700">1. Email</span>
          <span className="text-slate-300">/</span>
          <span className="px-2 py-1 rounded-full bg-emerald-50 text-emerald-700">2. Verified</span>
          <span className="text-slate-300">/</span>
          <span className="px-2 py-1 rounded-full bg-[#DBEAFE] text-[#1D4ED8]">3. Set password</span>
        </div>

        <div className="mb-5 rounded-lg bg-[#DBEAFE] border border-blue-200 px-3.5 py-2.5 text-xs text-blue-800 flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            Setting initial password for <strong>{email}</strong>
          </span>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2 text-sm text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">New Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-9 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB] text-slate-900"
                placeholder="Create a strong password"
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

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Confirm Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB] text-slate-900"
                placeholder="Re-enter password"
              />
            </div>
          </div>

          {password.length > 0 && (
            <div className="space-y-1.5">
              <div className="grid grid-cols-4 gap-1.5">
                {[1, 2, 3, 4].map((level) => (
                  <span
                    key={level}
                    className={`h-1 rounded-full ${
                      strength.score >= level
                        ? strength.score >= 3
                          ? 'bg-emerald-500'
                          : 'bg-amber-500'
                        : 'bg-slate-200'
                    }`}
                  />
                ))}
              </div>
              <ul className="text-[11px] text-slate-500 space-y-0.5">
                {PASSWORD_RULES.map((rule) => (
                  <li key={rule}>• {rule}</li>
                ))}
              </ul>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {submitting ? 'Saving password...' : 'Set Password & Continue'}
          </button>
        </form>

        <p className="mt-5 text-xs text-slate-500">
          Passwords are stored only by Supabase Auth. After this step you will sign in with your
          password and enroll an authenticator app (TOTP MFA).
        </p>

        <div className="mt-4 pt-4 border-t border-slate-100">
          <Link
            href="/super-admin/login"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
