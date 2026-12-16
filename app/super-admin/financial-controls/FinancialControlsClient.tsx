'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Loader2,
  Plus,
  Receipt,
  RefreshCw,
  Wallet,
  X,
} from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { formatINR } from '@/lib/super-admin/money';

interface BillItem {
  item_id: number;
  charge_id: number;
  charge_name: string;
  quantity: number;
  rate: number;
  amount: number;
}

interface Bill {
  bill_id: number;
  flat_id: number;
  flat_label: string;
  bhk: number | null;
  resident_id: string | null;
  resident_name: string;
  assignment_id: number;
  billing_month: number;
  billing_year: number;
  base_amount: number;
  late_fee: number;
  total_amount: number;
  paid_amount: number;
  due_date: string;
  status: 'Pending' | 'Paid' | 'Overdue';
  generated_at: string;
  items: BillItem[];
}

const MONTHS = [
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
];

function defaultDueDate(): string {
  const now = new Date();
  const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 15));
  return d.toISOString().slice(0, 10);
}

function formatDate(value: string): string {
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function FinancialControlsClient() {
  const [bills, setBills] = useState<Bill[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filter, setFilter] = useState<'All' | 'Pending' | 'Overdue' | 'Paid'>('All');
  const [expanded, setExpanded] = useState<number | null>(null);

  const now = new Date();
  const [generateOpen, setGenerateOpen] = useState(false);
  const [billingMonth, setBillingMonth] = useState(now.getMonth() + 1);
  const [billingYear, setBillingYear] = useState(now.getFullYear());
  const [dueDate, setDueDate] = useState(defaultDueDate());
  const [generating, setGenerating] = useState(false);
  const [formError, setFormError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/super-admin/bills', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to load bills.');
      setBills((json.bills ?? []) as Bill[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load bills.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const totals = useMemo(() => {
    const totalBilled = bills.reduce((sum, b) => sum + b.total_amount, 0);
    const totalPaid = bills.reduce((sum, b) => sum + b.paid_amount, 0);
    const outstanding = bills
      .filter((b) => b.status !== 'Paid')
      .reduce((sum, b) => sum + Math.max(0, b.total_amount - b.paid_amount), 0);
    return {
      totalBilled,
      totalPaid,
      outstanding,
      paidCount: bills.filter((b) => b.status === 'Paid').length,
      overdueCount: bills.filter((b) => b.status === 'Overdue').length,
      unpaidCount: bills.filter((b) => b.status !== 'Paid').length,
    };
  }, [bills]);

  const visible = useMemo(
    () => bills.filter((b) => filter === 'All' || b.status === filter),
    [bills, filter]
  );

  async function submitGenerate(e: React.FormEvent) {
    e.preventDefault();
    setGenerating(true);
    setFormError('');
    try {
      const res = await fetch('/api/super-admin/bills', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          billing_year: billingYear,
          billing_month: billingMonth,
          due_date: dueDate,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Could not generate bills.');
      setGenerateOpen(false);
      setNotice(json.message || 'Bills generated.');
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not generate bills.');
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Bills & Dues"
        description="Generate monthly maintenance bills from active charges and approved flat assignments."
        actions={
          <>
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
            <button
              type="button"
              onClick={() => {
                setFormError('');
                setGenerateOpen(true);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#2563EB] text-sm font-medium text-white hover:bg-blue-700"
            >
              <Plus className="w-4 h-4" /> Generate Monthly Bills
            </button>
          </>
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

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-blue-50 text-[#2563EB] flex items-center justify-center">
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Total Billed</p>
            <p className="text-lg font-semibold text-slate-900">{formatINR(totals.totalBilled)}</p>
            <p className="text-[11px] text-slate-400">{bills.length} bills</p>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Approved Collections</p>
            <p className="text-lg font-semibold text-slate-900">{formatINR(totals.totalPaid)}</p>
            <p className="text-[11px] text-slate-400">{totals.paidCount} bills paid</p>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Outstanding</p>
            <p className="text-lg font-semibold text-slate-900">{formatINR(totals.outstanding)}</p>
            <p className="text-[11px] text-slate-400">{totals.unpaidCount} unpaid bills</p>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Overdue Bills</p>
            <p className="text-lg font-semibold text-slate-900">{totals.overdueCount}</p>
            <p className="text-[11px] text-slate-400">Past due date and unpaid</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center gap-2">
          {(['All', 'Pending', 'Overdue', 'Paid'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                filter === key
                  ? 'bg-[#2563EB] border-[#2563EB] text-white'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {key} (
              {key === 'All' ? bills.length : bills.filter((b) => b.status === key).length})
            </button>
          ))}
        </div>

        {loading && bills.length === 0 ? (
          <div className="p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading bills...
          </div>
        ) : visible.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
              <Receipt className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">No {filter.toLowerCase()} bills</h3>
            <p className="text-xs text-slate-500 mt-1">
              Generate a month&apos;s bills after at least one flat assignment is approved and charges are active.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="w-10 px-4 py-3" />
                  <th className="text-left font-medium px-3 py-3">Flat / Resident</th>
                  <th className="text-left font-medium px-4 py-3">Period</th>
                  <th className="text-left font-medium px-4 py-3">Due Date</th>
                  <th className="text-right font-medium px-4 py-3">Base</th>
                  <th className="text-right font-medium px-4 py-3">Late Fee</th>
                  <th className="text-right font-medium px-4 py-3">Total</th>
                  <th className="text-right font-medium px-4 py-3">Paid</th>
                  <th className="text-left font-medium px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((bill) => {
                  const isOpen = expanded === bill.bill_id;
                  return (
                    <FragmentRow
                      key={bill.bill_id}
                      bill={bill}
                      isOpen={isOpen}
                      onToggle={() => setExpanded(isOpen ? null : bill.bill_id)}
                    />
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {generateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Generate Monthly Bills</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  One bill per eligible flat for the selected month.
                </p>
              </div>
              <button type="button" onClick={() => setGenerateOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={submitGenerate} className="p-5 space-y-4">
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {formError}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Billing month</label>
                  <select
                    value={billingMonth}
                    onChange={(e) => setBillingMonth(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                  >
                    {MONTHS.map((label, idx) => (
                      <option key={label} value={idx + 1}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Billing year</label>
                  <input
                    required
                    type="number"
                    min={2000}
                    max={2200}
                    value={billingYear}
                    onChange={(e) => setBillingYear(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Due date</label>
                <input
                  required
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-600 leading-relaxed">
                Only Approved assignments and active charges effective on the due date are included. Existing bills
                for the same flat and month are skipped.
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setGenerateOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={generating}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <CalendarDays className="w-4 h-4" />}
                  Generate Bills
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function FragmentRow({
  bill,
  isOpen,
  onToggle,
}: {
  bill: Bill;
  isOpen: boolean;
  onToggle: () => void;
}) {
  return (
    <>
      <tr className="hover:bg-slate-50/60">
        <td className="px-4 py-3.5">
          <button
            type="button"
            onClick={onToggle}
            aria-label={`${isOpen ? 'Hide' : 'Show'} bill items for ${bill.flat_label}`}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
        </td>
        <td className="px-3 py-3.5">
          <p className="font-medium text-slate-900">{bill.flat_label}</p>
          <p className="text-xs text-slate-500">
            {bill.resident_name} {bill.bhk ? `· ${bill.bhk} BHK` : ''}
          </p>
        </td>
        <td className="px-4 py-3.5 text-slate-700">
          {MONTHS[bill.billing_month - 1]} {bill.billing_year}
        </td>
        <td className="px-4 py-3.5 text-slate-600">{formatDate(bill.due_date)}</td>
        <td className="px-4 py-3.5 text-right text-slate-700">{formatINR(bill.base_amount)}</td>
        <td className="px-4 py-3.5 text-right text-slate-700">{formatINR(bill.late_fee)}</td>
        <td className="px-4 py-3.5 text-right font-semibold text-slate-900">{formatINR(bill.total_amount)}</td>
        <td className="px-4 py-3.5 text-right text-slate-700">{formatINR(bill.paid_amount)}</td>
        <td className="px-4 py-3.5">
          <StatusBadge status={bill.status} />
        </td>
      </tr>
      {isOpen && (
        <tr className="bg-slate-50/70">
          <td colSpan={9} className="px-6 py-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
              Charge Breakdown — Bill #{bill.bill_id}
            </p>
            {bill.items.length === 0 ? (
              <p className="text-xs text-slate-500">No bill items recorded for this bill.</p>
            ) : (
              <div className="max-w-2xl overflow-hidden rounded-lg border border-slate-200 bg-white">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="text-left font-medium px-3 py-2">Charge</th>
                      <th className="text-right font-medium px-3 py-2">Quantity</th>
                      <th className="text-right font-medium px-3 py-2">Rate</th>
                      <th className="text-right font-medium px-3 py-2">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bill.items.map((item) => (
                      <tr key={item.item_id}>
                        <td className="px-3 py-2 text-slate-700">{item.charge_name}</td>
                        <td className="px-3 py-2 text-right text-slate-600">{item.quantity}</td>
                        <td className="px-3 py-2 text-right text-slate-600">{formatINR(item.rate)}</td>
                        <td className="px-3 py-2 text-right font-medium text-slate-800">
                          {formatINR(item.amount)}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50">
                      <td colSpan={3} className="px-3 py-2 text-right font-semibold text-slate-700">
                        Base total
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-slate-900">
                        {formatINR(bill.base_amount)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  );
}
