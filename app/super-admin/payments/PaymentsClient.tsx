'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Eye,
  Loader2,
  Maximize2,
  RefreshCw,
  Search,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  Wallet,
  X,
} from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { formatINR, rupeesToPaise } from '@/lib/super-admin/money';

interface Payment {
  payment_id: number;
  resident_id: string;
  resident_name: string;
  resident_email: string;
  resident_phone: string;
  bill_id: number;
  bill_period: string;
  flat_label: string;
  bill_total: number;
  bill_due_date: string | null;
  bill_status: string | null;
  amount: number;
  payment_method: string;
  transaction_id: string | null;
  payment_proof: string | null;
  payment_date: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  verified_by: string | null;
  verified_by_name: string | null;
  verified_at: string | null;
  rejection_reason: string | null;
  submitted_at: string;
}

function formatRupees(amount: number): string {
  return formatINR(rupeesToPaise(amount));
}

function formatDateTime(value: string | null): string {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDate(value: string): string {
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function PaymentsClient() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filter, setFilter] = useState<'All' | 'Pending' | 'Approved' | 'Rejected'>('Pending');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const [approving, setApproving] = useState<Payment | null>(null);
  const [rejecting, setRejecting] = useState<Payment | null>(null);
  const [reason, setReason] = useState('');
  const [modalError, setModalError] = useState('');
  const [proofViewer, setProofViewer] = useState<Payment | null>(null);
  const [proofUrl, setProofUrl] = useState('');
  const [proofLoading, setProofLoading] = useState(false);
  const [proofError, setProofError] = useState('');
  const [fullProofUrl, setFullProofUrl] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/super-admin/payments', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to load payments.');
      setPayments((json.payments ?? []) as Payment[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load payments.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(
    () => ({
      All: payments.length,
      Pending: payments.filter((p) => p.status === 'Pending').length,
      Approved: payments.filter((p) => p.status === 'Approved').length,
      Rejected: payments.filter((p) => p.status === 'Rejected').length,
    }),
    [payments]
  );

  const approvedTotal = useMemo(
    () =>
      payments
        .filter((p) => p.status === 'Approved')
        .reduce((sum, p) => sum + p.amount, 0),
    [payments]
  );
  const pendingTotal = useMemo(
    () =>
      payments
        .filter((p) => p.status === 'Pending')
        .reduce((sum, p) => sum + p.amount, 0),
    [payments]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (filter !== 'All' && p.status !== filter) return false;
      if (!q) return true;
      return (
        p.resident_name.toLowerCase().includes(q) ||
        p.resident_email.toLowerCase().includes(q) ||
        p.bill_period.toLowerCase().includes(q) ||
        p.flat_label.toLowerCase().includes(q) ||
        (p.transaction_id ?? '').toLowerCase().includes(q)
      );
    });
  }, [payments, filter, search]);

  async function review(payment: Payment, action: 'approve' | 'reject', rejectionReason?: string) {
    setBusyId(payment.payment_id);
    setModalError('');
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/super-admin/payments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payment_id: payment.payment_id,
          action,
          ...(action === 'reject' ? { rejection_reason: rejectionReason ?? '' } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || `Could not ${action} payment.`);
      setApproving(null);
      setRejecting(null);
      setReason('');
      setNotice(json.message || `Payment ${action === 'approve' ? 'approved' : 'rejected'}.`);
      await load();
    } catch (err) {
      const message = err instanceof Error ? err.message : `Could not ${action} payment.`;
      if (approving || rejecting) setModalError(message);
      else setError(message);
    } finally {
      setBusyId(null);
    }
  }

  async function loadProofFor(payment: Payment) {
    setFullProofUrl('');
    setProofUrl('');
    setProofError('');
    if (!payment.payment_proof) {
      setProofLoading(false);
      setProofError('No screenshot was attached to this payment.');
      return;
    }
    setProofLoading(true);
    try {
      const res = await fetch(`/api/super-admin/payments/${payment.payment_id}/proof`, {
        cache: 'no-store',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Failed to load payment screenshot.');
      setProofUrl(String(json.url || ''));
    } catch (err) {
      setProofError(err instanceof Error ? err.message : 'Failed to load payment screenshot.');
    } finally {
      setProofLoading(false);
    }
  }

  function openProof(payment: Payment) {
    setProofViewer(payment);
    void loadProofFor(payment);
  }

  function openReject(payment: Payment) {
    setRejecting(payment);
    setApproving(null);
    setReason('');
    setModalError('');
    void loadProofFor(payment);
  }

  function openApprove(payment: Payment) {
    setApproving(payment);
    setRejecting(null);
    setModalError('');
    void loadProofFor(payment);
  }

  return (
    <div>
      <PageHeader
        title="Payment Verification"
        description="Review manual UPI, bank transfer and cash payment submissions. No payment gateway is used."
        actions={
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        }
      />

      {notice && (
        <div className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" /> {notice}
          </span>
          <button type="button" onClick={() => setNotice('')} aria-label="Dismiss message">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Pending Verification</p>
            <p className="text-lg font-semibold text-slate-900">{counts.Pending}</p>
            <p className="text-[11px] text-slate-400">{formatRupees(pendingTotal)} submitted</p>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Approved Payments</p>
            <p className="text-lg font-semibold text-slate-900">{formatRupees(approvedTotal)}</p>
            <p className="text-[11px] text-slate-400">{counts.Approved} approved submissions</p>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
            <ThumbsDown className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Rejected</p>
            <p className="text-lg font-semibold text-slate-900">{counts.Rejected}</p>
            <p className="text-[11px] text-slate-400">Resident may submit again</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="inline-flex rounded-lg bg-slate-100 p-1 self-start">
            {(['All', 'Pending', 'Approved', 'Rejected'] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  filter === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {key} ({counts[key]})
              </button>
            ))}
          </div>
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search resident, flat, bill or txn"
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>

        {loading && payments.length === 0 ? (
          <div className="p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading payment submissions...
          </div>
        ) : visible.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
              <CreditCard className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">No {filter.toLowerCase()} payments</h3>
            <p className="text-xs text-slate-500 mt-1">
              Manual payment submissions from residents will appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="text-left font-medium px-5 py-3">Resident & Bill</th>
                  <th className="text-left font-medium px-4 py-3">Amount</th>
                  <th className="text-left font-medium px-4 py-3">Method / Reference</th>
                  <th className="text-left font-medium px-4 py-3">Paid On</th>
                  <th className="text-left font-medium px-4 py-3">Status</th>
                  <th className="text-right font-medium px-5 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((p) => (
                  <tr key={p.payment_id} className="hover:bg-slate-50/60 align-top">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">{p.resident_name}</p>
                      <p className="text-xs text-slate-500">{p.resident_email}</p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {p.flat_label} · {p.bill_period} bill · {formatRupees(p.bill_total)}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-slate-900">{formatRupees(p.amount)}</p>
                      {p.amount < p.bill_total && (
                        <p className="text-[11px] text-amber-600 mt-0.5">Partial payment</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      <p className="font-medium text-slate-700">{p.payment_method}</p>
                      <p className="mt-0.5 break-all">{p.transaction_id || 'No reference ID'}</p>
                      {p.payment_proof ? (
                        <button
                          type="button"
                          onClick={() => openProof(p)}
                          className="mt-1 inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="w-3 h-3" /> View Screenshot
                        </button>
                      ) : (
                        <p className="mt-1 text-slate-400">No screenshot attached</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      <p>{formatDate(p.payment_date)}</p>
                      <p className="text-slate-400 mt-0.5">Submitted {formatDateTime(p.submitted_at)}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={p.status} />
                      {p.status !== 'Pending' && (
                        <p className="text-[11px] text-slate-400 mt-1">
                          {p.verified_by_name || 'Admin'} · {formatDateTime(p.verified_at)}
                        </p>
                      )}
                      {p.status === 'Rejected' && p.rejection_reason && (
                        <p className="text-[11px] text-red-600 mt-1 max-w-[180px]">
                          {p.rejection_reason}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      {p.status === 'Pending' ? (
                        <div className="flex flex-col items-stretch gap-1.5 min-w-[92px]">
                          <button
                            type="button"
                            onClick={() => openApprove(p)}
                            disabled={busyId === p.payment_id}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-600 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
                          >
                            <ThumbsUp className="w-3.5 h-3.5" /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => openReject(p)}
                            disabled={busyId === p.payment_id}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md border border-red-200 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-60"
                          >
                            <ThumbsDown className="w-3.5 h-3.5" /> Reject
                          </button>
                        </div>
                      ) : (
                        <p className="text-right text-xs text-slate-400">Reviewed</p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {approving && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-5">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">Approve payment?</h2>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Confirm {formatRupees(approving.amount)} from{' '}
                  <span className="font-medium text-slate-700">{approving.resident_name}</span> for the{' '}
                  {approving.bill_period} bill of {approving.flat_label}. The bill is marked Paid only when approved
                  payments fully cover its total.
                </p>
              </div>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              {approving.bill_period} · {approving.resident_email}
            </p>
            <div className="mt-3 rounded-lg border border-slate-200 p-3">
              <p className="text-xs font-semibold text-slate-800 mb-2">Payment Screenshot</p>
              {proofLoading ? (
                <div className="flex items-center gap-2 py-5 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading secure screenshot...
                </div>
              ) : proofError ? (
                <p className="text-xs text-red-600">{proofError}</p>
              ) : proofUrl ? (
                <button
                  type="button"
                  onClick={() => setFullProofUrl(proofUrl)}
                  className="relative block w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50 cursor-zoom-in"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={proofUrl}
                    alt="Payment screenshot preview"
                    className="max-h-56 w-full object-contain"
                  />
                  <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-slate-900/75 px-2 py-1 text-[10px] font-medium text-white">
                    <Maximize2 className="w-3 h-3" /> Open full size
                  </span>
                </button>
              ) : null}
            </div>
            {modalError && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {modalError}
              </div>
            )}
            <div className="flex items-center justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setApproving(null)}
                disabled={busyId !== null}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void review(approving, 'approve')}
                disabled={busyId !== null}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {busyId !== null && <Loader2 className="w-4 h-4 animate-spin" />}
                Approve Payment
              </button>
            </div>
          </div>
        </div>
      )}

      {rejecting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Reject Payment</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {rejecting.resident_name} · {formatRupees(rejecting.amount)} · {rejecting.bill_period}
                </p>
              </div>
              <button type="button" onClick={() => setRejecting(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!reason.trim()) {
                  setModalError('Please enter a rejection reason.');
                  return;
                }
                void review(rejecting, 'reject', reason);
              }}
              className="p-5 space-y-4"
            >
              {modalError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {modalError}
                </div>
              )}
              <button
                type="button"
                onClick={() => openProof(rejecting)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Eye className="w-3.5 h-3.5" /> View Payment Screenshot
              </button>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Rejection reason <span className="text-red-500">*</span>
                </label>
                <textarea
                  required
                  rows={4}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100 resize-none"
                  placeholder="e.g. Transaction ID not found in bank statement."
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setRejecting(null)}
                  disabled={busyId !== null}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId !== null}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
                >
                  {busyId !== null && <Loader2 className="w-4 h-4 animate-spin" />}
                  Reject Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {proofViewer && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Payment Screenshot</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {proofViewer.resident_name} · {proofViewer.flat_label} · {formatRupees(proofViewer.amount)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProofViewer(null);
                  setFullProofUrl('');
                }}
                className="text-slate-400 hover:text-slate-700"
                aria-label="Close screenshot"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5">
              {proofLoading ? (
                <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading secure screenshot...
                </div>
              ) : proofError ? (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {proofError}
                </div>
              ) : proofUrl ? (
                <div className="space-y-3">
                  <div className="flex justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={proofUrl}
                      alt="Payment screenshot submitted by resident"
                      className="max-h-[70vh] w-auto max-w-full object-contain"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[11px] text-slate-400">
                      Loaded through a temporary signed URL after admin authorization.
                    </p>
                    <button
                      type="button"
                      onClick={() => setFullProofUrl(proofUrl)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Maximize2 className="w-3.5 h-3.5" /> Full Size
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {fullProofUrl && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/90 p-4"
          onClick={() => setFullProofUrl('')}
        >
          <button
            type="button"
            onClick={() => setFullProofUrl('')}
            aria-label="Close full-size screenshot"
            className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
          >
            <X className="w-5 h-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={fullProofUrl}
            alt="Full-size payment screenshot"
            className="max-h-[92vh] max-w-[96vw] rounded-lg object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
