'use client';

import { useEffect, useState } from 'react';
import { Banknote, Check, Info } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { PaymentMethod } from '@/lib/admin/types';

interface UnpaidBillOption {
  bill_id: number;
  wing: string;
  room_no: string;
  residentName: string;
  billing_month: number;
  billing_year: number;
  remainingRupees: number;
}

export function OfflinePaymentsClient() {
  const [bills, setBills] = useState<UnpaidBillOption[]>([]);
  const [selectedBillId, setSelectedBillId] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'' | Exclude<PaymentMethod, 'UPI'>>('');
  const [paymentDate, setPaymentDate] = useState('');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/admin/billing', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.bills) return;
        setBills(
          data.bills
            .filter((b: Record<string, unknown>) => {
              const st = String(b.status || '').toUpperCase();
              return st !== 'PAID' && st !== 'CANCELLED';
            })
            .map((b: Record<string, unknown>) => {
              const total = Number(b.total_amount_paise || 0);
              const paid = Number(b.paid_amount_paise || 0);
              return {
                bill_id: Number(b.bill_id),
                wing: String(b.wing || 'A'),
                room_no: String(b.room_no || '—'),
                residentName: String(b.residentName || 'Unassigned'),
                billing_month: Number(b.billing_month || 1),
                billing_year: Number(b.billing_year || 2026),
                remainingRupees: Math.max(0, (total - paid) / 100),
              };
            })
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmittedMsg('');
    if (!selectedBillId) {
      setError('Please select a flat and unpaid bill.');
      return;
    }
    if (!method) {
      setError('Please select a payment method.');
      return;
    }
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      setError('Please enter a valid positive payment amount in ₹.');
      return;
    }
    if ((method === 'CHEQUE' || method === 'BANK_TRANSFER') && !reference.trim()) {
      setError(`A ${method === 'CHEQUE' ? 'cheque number' : 'bank reference'} is required.`);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          billId: Number(selectedBillId),
          amountRupees: num,
          paymentMethod: method,
          paymentDate: paymentDate || new Date().toISOString().slice(0, 10),
          transactionId: reference.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to record payment.');
      } else {
        setSubmittedMsg(`Offline ${method.replace('_', ' ')} payment of ₹${num} recorded (PAY-${data.paymentId}).`);
        setSelectedBillId('');
        setAmount('');
        setMethod('');
        setPaymentDate('');
        setReference('');
        setNotes('');
      }
    } catch {
      setError('Failed to record payment.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Record Cash, Cheque, or Bank Payment"
        description="Enter payments received directly at the society office"
      />

      <div className="max-w-2xl bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-5">
        <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-800">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Offline payments are recorded in Supabase and automatically update the bill balance.
          </span>
        </div>

        {submittedMsg && (
          <div className="flex items-center gap-2 px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
            <Check className="w-4 h-4 shrink-0" />
            {submittedMsg}
          </div>
        )}

        {error && (
          <div className="px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Unpaid Bill (Flat &amp; Resident)
              </label>
              <select
                value={selectedBillId}
                onChange={(e) => setSelectedBillId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                required
              >
                <option value="">Select unpaid bill</option>
                {bills.map((b) => (
                  <option key={b.bill_id} value={b.bill_id}>
                    {b.wing}-{b.room_no} ({b.residentName}) · {b.billing_month}/{b.billing_year} · Due ₹{b.remainingRupees}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Amount Received (₹)
              </label>
              <input
                type="number"
                min="1"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Enter amount"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                How did they pay?
              </label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as '' | Exclude<PaymentMethod, 'UPI'>)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                required
              >
                <option value="">Select payment method</option>
                <option value="CASH">Cash</option>
                <option value="CHEQUE">Cheque</option>
                <option value="BANK_TRANSFER">Bank Transfer (NEFT / IMPS / RTGS)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Payment Date
              </label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                required
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {method === 'CHEQUE'
                  ? 'Cheque Number & Bank'
                  : method === 'BANK_TRANSFER'
                  ? 'Bank Reference / UTR'
                  : 'Receipt / Register Ref (Optional)'}
              </label>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Enter reference or cheque number"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional remarks..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              <Banknote className="w-4 h-4" />
              {submitting ? 'Recording...' : 'Record Offline Payment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
