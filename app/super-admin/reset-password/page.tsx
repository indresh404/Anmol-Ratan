'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { checkPasswordStrength, PASSWORD_RULES } from '@/lib/super-admin/password';

type PageState = 'checking' | 'ready' | 'invalid';

export default function SuperAdminResetPasswordPage() {
  const [state, setState] = useState<PageState>('checking');
  const [email, setEmail] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const verify = useCallback(async (token: string) => {
    try {
      const res = await fetch('/api/super-admin/auth/verify-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessToken: token }),
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        setError(data.error || 'This recovery link is not valid.');
        setState('invalid');
        return;
      }
      setEmail(data.email || '');
      setAccessToken(token);
      setState('ready');
    } catch {
      setError('Could not verify the recovery link.');
      setState('invalid');
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    async function boot() {
      let supabase;
      try {
        supabase = getSupabaseBrowserClient();
      } catch {
        if (mounted) {
          setError('Supabase is not configured for this app.');
          setState('invalid');
        }
        return;
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!mounted) return;

      if (!session?.access_token) {
        setError('No recovery session found. Open the link from your reset email again.');
        setState('invalid');
        return;
      }

      await verify(session.access_token);
    }

    boot();
    return () => {
      mounted = false;
    };
  }, [verify]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    const strength = checkPasswordStrength(password);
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
      const supabase = getSupabaseBrowserClient();
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(updateError.message);
        return;
      }

      await supabase.auth.signOut();
      window.location.href = '/super-admin/login?reset=1';
    } catch {
      setError('Could not update the password. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const strength = checkPasswordStrength(password);

  return (
    <div className="min-h-screen bg-[#F1F5F9] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-xl bg-[#2563EB] flex items-center justify-center text-white">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-900">Set a New Password</h1>
            <p className="text-xs font-medium tracking-wider text-[#2563EB] uppercase">
              Super Admin Portal
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2 text-sm text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {state === 'checking' && (
          <div className="flex flex-col items-center justify-center py-10 gap-3">
            <Loader2 className="w-6 h-6 animate-spin text-[#2563EB]" />
            <p className="text-sm text-slate-500">Verifying your recovery link...</p>
          </div>
        )}

        {state === 'invalid' && (
          <Link
            href="/super-admin/forgot-password"
            className="block w-full text-center py-2.5 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium rounded-lg transition-colors"
          >
            Request a New Reset Link
          </Link>
        )}

        {state === 'ready' && (
          <>
            {email && (
              <div className="mb-5 rounded-lg bg-[#DBEAFE] border border-blue-200 px-3.5 py-2.5 text-xs text-blue-800 flex items-center gap-2">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  Resetting password for <strong>{email}</strong>
                </span>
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
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Confirm Password
                </label>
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
                disabled={submitting || !accessToken}
                className="w-full py-2.5 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {submitting ? 'Updating...' : 'Update Password'}
              </button>
            </form>

            <div className="mt-5 flex items-center justify-between text-xs">
              <Link href="/super-admin/login" className="text-slate-600 hover:text-slate-900">
                Back to Sign In
              </Link>
              <span className="inline-flex items-center gap-1 text-emerald-600">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Recovery link verified
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
