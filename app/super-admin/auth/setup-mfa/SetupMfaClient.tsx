'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  LogOut,
  QrCode,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';

interface Enrollment {
  factorId: string;
  qrCode: string;
  secret: string;
  uri: string;
}

export function SetupMfaClient({ email }: { email: string }) {
  const router = useRouter();
  const startedRef = useRef(false);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [enrollLoading, setEnrollLoading] = useState(true);
  const [error, setError] = useState('');
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    async function startEnrollment() {
      try {
        const res = await fetch('/api/super-admin/auth/mfa/enroll', { method: 'POST' });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'Could not start authenticator setup.');
          return;
        }
        setEnrollment({
          factorId: data.factorId,
          qrCode: data.qrCode,
          secret: data.secret,
          uri: data.uri,
        });
      } catch {
        setError('Network error while starting authenticator setup.');
      } finally {
        setEnrollLoading(false);
      }
    }

    startEnrollment();
  }, []);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!enrollment) return;
    if (!/^[0-9]{6}$/.test(code)) {
      setError('Enter the complete 6-digit code from your authenticator app.');
      return;
    }

    setVerifying(true);
    try {
      const challengeRes = await fetch('/api/super-admin/auth/mfa/challenge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ factorId: enrollment.factorId }),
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

  async function handleCopySecret() {
    if (!enrollment) return;
    try {
      await navigator.clipboard.writeText(enrollment.secret);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Manual selection still works.
    }
  }

  async function handleSignOut() {
    await fetch('/api/super-admin/auth/logout', { method: 'POST' }).catch(() => null);
    window.location.assign('/super-admin/login');
  }

  return (
    <div className="min-h-screen bg-[#F1F5F9] flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-xl bg-[#2563EB] flex items-center justify-center text-white">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-900">Set Up Authenticator App</h1>
            <p className="text-xs font-medium tracking-wider text-[#2563EB] uppercase">
              Mandatory TOTP MFA
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 mb-5 text-[11px] font-medium">
          <span className="px-2 py-1 rounded-full bg-emerald-50 text-emerald-700">1. Password</span>
          <span className="text-slate-300">/</span>
          <span className="px-2 py-1 rounded-full bg-[#DBEAFE] text-[#1D4ED8]">
            2. Authenticator setup
          </span>
          <span className="text-slate-300">/</span>
          <span className="px-2 py-1 rounded-full bg-slate-100 text-slate-500">3. Dashboard</span>
        </div>

        <div className="mb-5 rounded-lg bg-[#DBEAFE] border border-blue-200 px-3.5 py-2.5 text-xs text-blue-800 flex items-center gap-2">
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            Signed in as <strong>{email}</strong>
          </span>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2 text-sm text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {enrollLoading ? (
          <div className="flex flex-col items-center justify-center py-10 gap-3">
            <Loader2 className="w-6 h-6 animate-spin text-[#2563EB]" />
            <p className="text-sm text-slate-500">Preparing your authenticator setup...</p>
          </div>
        ) : enrollment ? (
          <div className="space-y-5">
            <p className="text-sm text-slate-600">
              1. Scan this QR code with Google Authenticator, Microsoft Authenticator, Authy, 1Password
              or any TOTP app.
            </p>

            <div className="flex flex-col sm:flex-row gap-4 items-center sm:items-start">
              <div className="w-44 h-44 rounded-xl border border-slate-200 bg-white p-2 flex items-center justify-center shrink-0">
                {/* qrCode is a Supabase-generated SVG data URI for this TOTP factor */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={enrollment.qrCode} alt="Authenticator QR code" className="w-full h-full" />
              </div>

              <div className="flex-1 w-full space-y-2">
                <p className="text-xs text-slate-500">
                  Cannot scan? Enter this setup key manually in your authenticator app:
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 min-w-0 break-all rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-800">
                    {enrollment.secret}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopySecret}
                    className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy
                      </>
                    )}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                  <QrCode className="w-3.5 h-3.5" /> The setup key is generated by Supabase Auth and
                  is never stored by this app.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-sm font-medium text-slate-800 mb-1">
                2. Enter the 6-digit code from your app
              </p>
              <p className="text-xs text-slate-500 mb-3">
                Verification promotes this session to aal2 and completes MFA enrollment.
              </p>

              <form onSubmit={handleVerify} className="space-y-3">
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
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB] text-slate-900 tracking-[0.35em] tabular-nums"
                    placeholder="000000"
                  />
                </div>
                <button
                  type="submit"
                  disabled={verifying || code.length !== 6}
                  className="w-full py-2.5 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
                >
                  {verifying && <Loader2 className="w-4 h-4 animate-spin" />}
                  {verifying ? 'Verifying...' : 'Verify & Enter Dashboard'}
                </button>
              </form>
            </div>
          </div>
        ) : (
          <div className="text-center py-8">
            <p className="text-sm text-slate-500 mb-4">Authenticator setup could not be started.</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium rounded-lg cursor-pointer"
            >
              Try Again
            </button>
          </div>
        )}

        <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
          <p className="text-xs text-slate-500">
            TOTP MFA is mandatory for Super Admin dashboard access.
          </p>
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
