'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Eye,
  CheckCircle2,
  XCircle,
  FileCheck,
  X,
  Check,
  Loader2,
  RefreshCw,
  Maximize2,
} from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { ConfirmationDialog } from '@/components/super-admin/ConfirmationDialog';
import { EmptyState } from '@/components/super-admin/EmptyState';
import { formatINR } from '@/lib/super-admin/money';
import { PaymentMethod, PaymentSubmission, PaymentSubmissionStatus, WingCode } from '@/lib/admin/types';

export function PaymentVerificationClient() {
  const [submissions, setSubmissions] = useState<PaymentSubmission[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/payments', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.payments) return;
        setSubmissions(
          data.payments.map((p: Record<string, unknown>) => ({
            id: String(p.payment_id),
            submissionRef: `PAY-${p.payment_id}`,
            flatId: String(p.bill_id || ''),
            flatNumber: `${p.wing}-${p.room_no}`,
            wing: (p.wing as WingCode) || 'A',
            residentName: String(p.resident_name || 'Resident'),
            residentId: String(p.resident_id || ''),
            billingMonth: p.billing_month ? `${p.billing_month}/${p.billing_year}` : '—',
            billNumber: `BILL-${p.bill_id || ''}`,
            amountPaise: Number(p.amount_paise || 0),
            method: (String(p.payment_method || 'UPI').toUpperCase() as PaymentMethod) || 'UPI',
            paymentDate: String(p.payment_date || '').slice(0, 10),
            submittedAt: String(p.submitted_at || '').slice(0, 10),
            transactionRef: String(p.transaction_id || '—'),
            hasProof: Boolean(p.payment_proof),
            status: (p.status as PaymentSubmissionStatus) || 'PENDING',
            verifiedBy: p.verified_by_name ? String(p.verified_by_name) : undefined,
            verifiedAt: p.verified_at ? String(p.verified_at).slice(0, 10) : undefined,
            rejectionReason: p.rejection_reason ? String(p.rejection_reason) : undefined,
          }))
        );
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  const [statusTab, setStatusTab] = useState<'ALL' | PaymentSubmissionStatus>('PENDING');
  const [reviewItem, setReviewItem] = useState<PaymentSubmission | null>(null);
  const [approveTarget, setApproveTarget] = useState<PaymentSubmission | null>(null);
  const [rejectTarget, setRejectTarget] = useState<PaymentSubmission | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');
  const [notice, setNotice] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [proofLoading, setProofLoading] = useState(false);
  const [proofError, setProofError] = useState('');
  const [fullProofUrl, setFullProofUrl] = useState('');

  async function loadProof(paymentId: string) {
    setProofLoading(true);
    setProofError('');
    setProofUrl('');
    try {
      const res = await fetch(`/api/admin/payments/${paymentId}/proof`, {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Failed to load payment screenshot.');
      setProofUrl(String(data.url || ''));
    } catch (err) {
      setProofError(err instanceof Error ? err.message : 'Failed to load payment screenshot.');
    } finally {
      setProofLoading(false);
    }
  }

  useEffect(() => {
    setFullProofUrl('');
    if (!reviewItem) {
      setProofUrl('');
      setProofError('');
      setProofLoading(false);
      return;
    }
    if (!reviewItem.hasProof) {
      setProofUrl('');
      setProofError('');
      setProofLoading(false);
      return;
    }
    void loadProof(reviewItem.id);
  }, [reviewItem]);

  const filtered = useMemo(() => {
    if (statusTab === 'ALL') return submissions;
    return submissions.filter((s) => s.status === statusTab);
  }, [submissions, statusTab]);

  async function handleApprove(sub: PaymentSubmission) {
    const res = await fetch(`/api/admin/payments/${sub.id}/approve`, {
      method: 'POST',
      credentials: 'same-origin',
    });
    const data = await res.json();
    if (res.ok) {
      setSubmissions((prev) =>
        prev.map((item) =>
          item.id === sub.id ? { ...item, status: 'APPROVED' } : item
        )
      );
      setNotice(`Payment ${sub.submissionRef} (${sub.flatNumber}) approved.`);
    } else {
      setNotice(data.error || 'Failed to approve payment.');
    }
    setApproveTarget(null);
    setReviewItem(null);
    setTimeout(() => setNotice(''), 3500);
  }

  async function handleRejectSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!rejectReason.trim()) {
      setRejectError('A rejection reason is mandatory.');
      return;
    }
    if (!rejectTarget) return;
    const res = await fetch(`/api/admin/payments/${rejectTarget.id}/reject`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ reason: rejectReason.trim() }),
    });
    const data = await res.json();
    if (res.ok) {
      setSubmissions((prev) =>
        prev.map((item) =>
          item.id === rejectTarget.id
            ? { ...item, status: 'REJECTED', rejectionReason: rejectReason.trim() }
            : item
        )
      );
      setNotice(`Payment ${rejectTarget.submissionRef} rejected.`);
    } else {
      setNotice(data.error || 'Failed to reject payment.');
    }
    setRejectTarget(null);
    setReviewItem(null);
    setRejectReason('');
    setRejectError('');
    setTimeout(() => setNotice(''), 3500);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Verify Resident Payments"
        description="Check payments submitted by residents against your bank statement, then Approve or Reject (Static UI)"
      />

      {notice && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
          <Check className="w-4 h-4 shrink-0" />
          {notice}
        </div>
      )}

      {/* Status Tabs */}
      <div className="flex flex-wrap gap-2">
        {(['PENDING', 'APPROVED', 'REJECTED', 'REVERSED', 'ALL'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusTab(tab)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
              statusTab === tab
                ? 'bg-[#2563EB] text-white border-[#2563EB]'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab === 'ALL' ? 'All Submissions' : tab}
          </button>
        ))}
      </div>

      {/* Submissions Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <p className="p-6 text-sm text-slate-500">Loading payment submissions...</p>
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No payment submissions"
            description="There are no payment submissions in this status category."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500 uppercase">
                  <th className="py-3 px-4">Ref</th>
                  <th className="py-3 px-4">Flat & Resident</th>
                  <th className="py-3 px-4">Method & UTR</th>
                  <th className="py-3 px-4">Billing Month</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Proof</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-medium text-slate-900">{sub.submissionRef}</td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900 text-xs">
                        {sub.flatNumber} · {sub.residentName}
                      </p>
                      <p className="text-[11px] text-slate-500">{sub.paymentDate}</p>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <p className="font-medium text-slate-800">{sub.method.replace('_', ' ')}</p>
                      <p className="text-slate-500">{sub.transactionRef}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{sub.billingMonth}</td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-900">
                      {formatINR(sub.amountPaise)}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {sub.hasProof ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <FileCheck className="w-3.5 h-3.5" /> Attached
                        </span>
                      ) : (
                        <span className="text-slate-400">None</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={sub.status} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setReviewItem(sub)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View
                        </button>
                        {sub.status === 'PENDING' && (
                          <>
                            <button
                              type="button"
                              onClick={() => setApproveTarget(sub)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectTarget(sub);
                                setRejectReason('');
                                setRejectError('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-red-600 text-xs font-medium hover:bg-red-50 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Review Modal */}
      {reviewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Payment Review · {reviewItem.submissionRef}
                </h3>
                <p className="text-xs text-slate-500">Submitted {reviewItem.submittedAt}</p>
              </div>
              <button
                type="button"
                onClick={() => setReviewItem(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50">
                <p className="text-slate-500">Flat & Resident</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {reviewItem.flatNumber} · {reviewItem.residentName}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50">
                <p className="text-slate-500">Bill Number</p>
                <p className="font-semibold text-slate-900 mt-0.5">{reviewItem.billNumber}</p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50">
                <p className="text-slate-500">Amount Submitted</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {formatINR(reviewItem.amountPaise)}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50">
                <p className="text-slate-500">Payment Method</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {reviewItem.method.replace('_', ' ')}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50">
                <p className="text-slate-500">Transaction / UTR Ref</p>
                <p className="font-semibold text-slate-900 mt-0.5">{reviewItem.transactionRef}</p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50">
                <p className="text-slate-500">Payment / Submission Date</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {reviewItem.paymentDate} · {reviewItem.submittedAt}
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-800">Payment Screenshot</p>
                {reviewItem.hasProof && (
                  <button
                    type="button"
                    onClick={() => void loadProof(reviewItem.id)}
                    disabled={proofLoading}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${proofLoading ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                )}
              </div>
              {!reviewItem.hasProof ? (
                <p className="text-xs text-slate-500">No screenshot was attached to this payment.</p>
              ) : proofLoading ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading secure screenshot...
                </div>
              ) : proofError ? (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {proofError}
                </div>
              ) : proofUrl ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setFullProofUrl(proofUrl)}
                    className="group relative block w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50 cursor-zoom-in"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={proofUrl}
                      alt="Payment screenshot submitted by resident"
                      className="max-h-64 w-full object-contain"
                    />
                    <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-slate-900/75 px-2 py-1 text-[10px] font-medium text-white">
                      <Maximize2 className="w-3 h-3" /> Open full size
                    </span>
                  </button>
                  <p className="text-[10px] text-slate-400">
                    Secure temporary signed URL. Expires automatically.
                  </p>
                </div>
              ) : null}
            </div>

            {reviewItem.rejectionReason && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                <span className="font-semibold">Rejection Reason:</span> {reviewItem.rejectionReason}
              </div>
            )}

            {reviewItem.status === 'PENDING' && (
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setRejectTarget(reviewItem);
                    setRejectReason('');
                    setRejectError('');
                  }}
                  className="px-4 py-2 rounded-lg border border-red-200 text-red-600 text-xs font-medium hover:bg-red-50 cursor-pointer"
                >
                  Reject
                </button>
                <button
                  type="button"
                  onClick={() => setApproveTarget(reviewItem)}
                  className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 cursor-pointer"
                >
                  Approve Payment
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {fullProofUrl && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/85 p-4"
          onClick={() => setFullProofUrl('')}
        >
          <button
            type="button"
            onClick={() => setFullProofUrl('')}
            aria-label="Close full-size screenshot"
            className="absolute top-4 right-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={fullProofUrl}
            alt="Full-size payment screenshot"
            className="max-h-[90vh] max-w-[95vw] rounded-lg object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(approveTarget)}
        title="Approve Payment Submission"
        message={`Confirm that ${formatINR(approveTarget?.amountPaise || 0)} from ${approveTarget?.flatNumber} (${approveTarget?.transactionRef}) has been verified in society records?`}
        confirmLabel="Approve Payment"
        onConfirm={() => approveTarget && handleApprove(approveTarget)}
        onCancel={() => setApproveTarget(null)}
      />

      {/* Reject Modal with Mandatory Reason */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <form
            onSubmit={handleRejectSubmit}
            className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Reject Payment · {rejectTarget.submissionRef}
            </h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Mandatory Rejection Reason
              </label>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => {
                  setRejectReason(e.target.value);
                  setRejectError('');
                }}
                placeholder="e.g., Transaction reference not found in society bank statement"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#2563EB]"
              />
              {rejectError && <p className="text-xs text-red-600 mt-1">{rejectError}</p>}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700 cursor-pointer"
              >
                Confirm Rejection
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
