'use client';

import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Loader2,
  Lock,
  Mail,
} from 'lucide-react';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';

interface AdminProfile {
  id: string;
  name: string;
  email: string;
}

export default function AdminLoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [requiresPasswordSetup, setRequiresPasswordSetup] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const validateAdmin = useCallback(async (accessToken: string): Promise<AdminProfile> => {
    const response = await fetch('/api/admin/session', {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'This account cannot access the admin portal.');
    return data.user as AdminProfile;
  }, []);

  useEffect(() => {
    let active = true;
    let supabase: ReturnType<typeof getSupabaseBrowserClient> | null = null;
    async function checkSession() {
      try {
        supabase = getSupabaseBrowserClient();
        const client = supabase;
        const { data: { session } } = await client.auth.getSession();
        if (!session) return;
        await validateAdmin(session.access_token);
        if (!active) return;
        const query = new URLSearchParams(window.location.search);
        if (query.has('invite') || query.has('reset')) {
          setRequiresPasswordSetup(true);
        } else {
          router.replace('/admin/dashboard');
        }
      } catch (sessionError) {
        if (active) {
          setError(sessionError instanceof Error ? sessionError.message : 'Could not verify admin session.');
          if (supabase) await supabase.auth.signOut();
        }
      } finally {
        if (active) setCheckingSession(false);
      }
    }
    checkSession();
    return () => {
      active = false;
    };
  }, [router, validateAdmin]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    let supabase: ReturnType<typeof getSupabaseBrowserClient> | null = null;
    try {
      supabase = getSupabaseBrowserClient();
      const client = supabase;
      if (requiresPasswordSetup) {
        if (password.length < 8) throw new Error('Use a password with at least 8 characters.');
        if (password !== confirmPassword) throw new Error('Passwords do not match.');
        const { error: updateError } = await client.auth.updateUser({ password });
        if (updateError) throw new Error(updateError.message);
        router.replace('/admin/dashboard');
        return;
      }

      const { data, error: loginError } = await client.auth.signInWithPassword({
        email: identifier.trim(),
        password,
      });
      if (loginError || !data.session) {
        throw new Error(loginError?.message || 'Could not sign in.');
      }
      await validateAdmin(data.session.access_token);
      router.replace('/admin/dashboard');
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not complete sign in.');
      if (!requiresPasswordSetup && supabase) await supabase.auth.signOut();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F1F5F9] text-slate-900 flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-[#2563EB] text-white shadow-xs">
            <Building2 className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Society Admin Portal</h1>
          <p className="text-xs text-slate-500">
            {requiresPasswordSetup ? 'Choose a password to finish setting up your account.' : 'For authorized Society Admins'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 sm:p-7 space-y-5">
          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
            </div>
          )}
          {checkingSession ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin" /> Checking your account...
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {!requiresPasswordSetup && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Email address</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      autoComplete="email"
                      value={identifier}
                      onChange={(event) => setIdentifier(event.target.value)}
                      placeholder="Enter your admin email"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB]"
                      required
                    />
                  </div>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {requiresPasswordSetup ? 'New password' : 'Password'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    autoComplete={requiresPasswordSetup ? 'new-password' : 'current-password'}
                    minLength={requiresPasswordSetup ? 8 : 1}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder={requiresPasswordSetup ? 'At least 8 characters' : 'Enter your password'}
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB]"
                    required
                  />
                </div>
              </div>
              {requiresPasswordSetup && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Confirm password</label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    placeholder="Enter the password again"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB]"
                    required
                  />
                </div>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                {submitting ? 'Please wait...' : requiresPasswordSetup ? 'Set Password & Continue' : 'Sign In'}
              </button>
            </form>
          )}
        </div>

        <div className="text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Portal Selection
          </Link>
        </div>
      </div>
    </div>
  );
}
