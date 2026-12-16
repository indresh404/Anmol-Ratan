'use client';

import { useEffect, useState } from 'react';
import { Banknote, Check, Info } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { PaymentMethod } from '@/lib/admin/types';

interface FlatOption {
  id: string;
  flatNumber: string;
  ownerName: string;
}

export function OfflinePaymentsClient() {
  const [flats, setFlats] = useState<FlatOption[]>([]);
  const [flatNumber, setFlatNumber] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/admin/flats', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.flats) return;
        setFlats(data.flats);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'' | Exclude<PaymentMethod, 'UPI'>>('');
  const [paymentDate, setPaymentDate] = useState('');
  const [reference, setReference] = useState('');
  const [billingMonth, setBillingMonth] = useState('');
  const [billingYear, setBillingYear] = useState('');
  const [allocation, setAllocation] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!flatNumber) {
      setError('Please select a flat and resident.');
      return;
    }
    if (!method) {
      setError('Please select a payment method.');
      return;
    }
    if (!billingMonth || !billingYear) {
      setError('Please select both billing month and year.');
      return;
    }
    if (!allocation) {
      setError('Please select a payment allocation.');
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
    setSubmitted(true);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Record Cash, Cheque, or Bank Payment"
        description="Enter payments received directly at the society office (Static UI)"
      />

      <div className="max-w-2xl bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-5">
        <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-800">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Offline entries are recorded for verification and allocation. Cheques remain pending
            until clearance is confirmed.
          </span>
        </div>

        {submitted && (
          <div className="flex items-center gap-2 px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
            <Check className="w-4 h-4 shrink-0" />
            Offline {method.replace('_', ' ')} payment of ₹{amount} for Flat {flatNumber} recorded
            (Static preview — no backend mutation).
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
                Flat & Resident
              </label>
              <select
                value={flatNumber}
                onChange={(e) => setFlatNumber(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                required
              >
                <option value="">Select flat & resident</option>
                {flats.map((f) => (
                  <option key={f.id} value={f.flatNumber}>
                    {f.flatNumber} — {f.ownerName}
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

            <div>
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
                placeholder={
                  method === 'CHEQUE'
                    ? 'e.g., CHQ-558291 (HDFC)'
                    : method === 'BANK_TRANSFER'
                    ? 'e.g., NEFT/9928174'
                    : 'e.g., CASH-REG-120'
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Billing Month
                </label>
                <select
                  value={billingMonth}
                  onChange={(e) => setBillingMonth(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                  required
                >
                  <option value="">Select month</option>
                  {[
                    'January',
                    'February',
                    'March',
                    'April',
                    'May',
                    'June',
                    'July',
                    'August',
                    'September',
                    'October',
                    'November',
                    'December',
                  ].map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Billing Year
                </label>
                <select
                  value={billingYear}
                  onChange={(e) => setBillingYear(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                  required
                >
                  <option value="">Select year</option>
                  {['2024', '2025', '2026', '2027', '2028'].map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Payment Allocation
            </label>
            <select
              value={allocation}
              onChange={(e) => setAllocation(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
              required
            >
              <option value="">Select payment allocation</option>
              <option value="Current Month Maintenance">Current Month Maintenance</option>
              <option value="Previous Outstanding + Interest">Previous Outstanding + Interest</option>
              <option value="Advance / Resident Credit">Advance / Resident Credit</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional remarks about cash handover or cheque deposit..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
            >
              <Banknote className="w-4 h-4" />
              Record Offline Payment
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
