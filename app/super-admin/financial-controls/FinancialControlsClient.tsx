'use client';

import { useEffect, useState } from 'react';
import { Eye, CheckCircle2, XCircle, HelpCircle, Info } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { EmptyState } from '@/components/super-admin/EmptyState';
import { FinancialAdjustment } from '@/lib/super-admin/types';
import { formatINR } from '@/lib/super-admin/money';

export function FinancialControlsClient() {
  const [tab, setTab] = useState<'CORRECTION' | 'REVERSAL' | 'HISTORY'>('CORRECTION');
  const [items, setItems] = useState<FinancialAdjustment[]>([]);
  const [selected, setSelected] = useState<FinancialAdjustment | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [error, setError] = useState('');

  async function loadData() {
    const res = await fetch('/api/super-admin/financial-controls');
    const data = await res.json();
    setItems(data.adjustments || []);
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleDecision(decision: 'APPROVED' | 'REJECTED' | 'INFO_REQUESTED') {
    if (!selected) return;
    if (reviewNote.trim().length < 3) {
      setError('A mandatory reason/note is required before submitting.');
      return;
    }
    setError('');
    const res = await fetch('/api/super-admin/financial-controls', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: selected.id, decision, reviewNote }),
    });
    if (res.ok) {
      setSelected(null);
      setReviewNote('');
      loadData();
    }
  }

  const filtered = items.filter((i) => {
    if (tab === 'HISTORY') return i.status !== 'PENDING';
    return i.requestType === tab && i.status === 'PENDING';
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financial Controls"
        description="Review financial corrections and payment reversals. Original finalized transactions are never deleted."
      />

      <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 flex items-center gap-2.5 text-xs text-blue-800">
        <Info className="w-4 h-4 shrink-0" />
        <span>
          All approved corrections and reversals preserve original payment records and create separate auditable adjustment entries.
        </span>
      </div>

      <div className="flex gap-2 border-b border-slate-200 pb-2">
        {[
          { key: 'CORRECTION', label: 'Financial Corrections' },
          { key: 'REVERSAL', label: 'Payment Reversals' },
          { key: 'HISTORY', label: 'Adjustment History' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key as typeof tab)}
            className={`px-4 py-2 text-sm font-medium rounded-lg cursor-pointer ${
              tab === t.key ? 'bg-[#2563EB] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No records in this view" description="There are no financial requests matching this tab." />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Request / Payment ID</th>
                <th className="px-4 py-3">Flat & Resident</th>
                <th className="px-4 py-3">Adjustment</th>
                <th className="px-4 py-3">Requested By</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{item.id}</p>
                    <p className="text-xs text-slate-500">{item.paymentId}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{item.flatLabel}</p>
                    <p className="text-xs text-slate-500">{item.residentName}</p>
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    {formatINR(item.adjustmentAmountPaise)}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <p>{item.requestedBy}</p>
                    <p>{new Date(item.createdAt).toLocaleDateString()}</p>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={item.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setSelected(item);
                        setReviewNote(item.reviewNote || '');
                        setError('');
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> View Details
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {selected.id} • {selected.requestType}
              </h3>
              <StatusBadge status={selected.status} />
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-4 rounded-lg border border-slate-100">
              <div>
                <p className="text-slate-500">Original Transaction</p>
                <p className="font-semibold text-slate-900 mt-0.5">{formatINR(selected.originalAmountPaise)}</p>
              </div>
              <div>
                <p className="text-slate-500">Proposed Adjustment</p>
                <p className="font-semibold text-slate-900 mt-0.5">{formatINR(selected.adjustmentAmountPaise)}</p>
              </div>
              <div>
                <p className="text-slate-500">Balance Before</p>
                <p className="font-semibold text-slate-900 mt-0.5">{formatINR(selected.balanceBeforePaise)}</p>
              </div>
              <div>
                <p className="text-slate-500">Balance After</p>
                <p className="font-semibold text-[#2563EB] mt-0.5">{formatINR(selected.balanceAfterPaise)}</p>
              </div>
            </div>

            <div className="text-xs">
              <p className="font-medium text-slate-700">Reason Provided:</p>
              <p className="text-slate-600 mt-0.5">{selected.reason}</p>
            </div>

            {selected.status === 'PENDING' && (
              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-700">
                  Mandatory Super Admin Review Note
                </label>
                <textarea
                  rows={2}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Enter mandatory reason for approval, rejection, or info request..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
                />
                {error && <p className="text-xs text-red-600">{error}</p>}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Close
              </button>
              {selected.status === 'PENDING' && (
                <>
                  <button
                    type="button"
                    onClick={() => handleDecision('INFO_REQUESTED')}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-amber-800 bg-amber-100 hover:bg-amber-200 rounded-lg cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5" /> Request Info
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDecision('REJECTED')}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDecision('APPROVED')}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
