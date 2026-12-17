'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, IndianRupee, Clock, Search } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatCard } from '@/components/super-admin/StatCard';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { EmptyState } from '@/components/super-admin/EmptyState';
import { formatINR } from '@/lib/super-admin/money';
import { WingCode } from '@/lib/admin/types';

const MONTH_NAMES = [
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

interface DueBillRow {
  billId: number;
  billNumber: string;
  flatNumber: string;
  wing: WingCode;
  residentName: string;
  billingPeriod: string;
  dueDate: string;
  originalAmountPaise: number;
  paidPaise: number;
  remainingPaise: number;
  daysDiff: number; // positive = overdue, negative/0 = remaining
  status: 'OVERDUE' | 'PARTIALLY_PAID' | 'DUE_SOON';
}

export function OutstandingDuesClient() {
  const [dues, setDues] = useState<DueBillRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [wing, setWing] = useState<'ALL' | WingCode>('ALL');
  const [status, setStatus] = useState<'ALL' | DueBillRow['status']>('ALL');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/admin/billing', { credentials: 'same-origin', cache: 'no-store' })
      .then(async (r) => ({ ok: r.ok, data: await r.json() }))
      .then(({ ok, data }) => {
        if (!active) return;
        if (!ok) {
          setErrorMsg(data?.error || 'Failed to load outstanding dues.');
          return;
        }
        if (data?.bills && Array.isArray(data.bills)) {
          const todayMs = new Date(new Date().toISOString().slice(0, 10)).getTime();
          setDues(
            data.bills
              .filter((b: Record<string, unknown>) => {
                const st = String(b.status || '').toUpperCase();
                const remaining =
                  b.remaining_amount_paise !== undefined
                    ? Number(b.remaining_amount_paise)
                    : Math.max(
                        0,
                        Number(b.total_amount_paise || 0) - Number(b.paid_amount_paise || 0)
                      );
                return st !== 'PAID' && st !== 'CANCELLED' && remaining > 0;
              })
              .map((b: Record<string, unknown>) => {
                const wingCode = (b.wing as WingCode) || 'A';
                const roomNum = String(b.room_no || '—');
                const mIdx = Number(b.billing_month || 1) - 1;
                const mName = MONTH_NAMES[mIdx] || `Month ${b.billing_month}`;
                const total = Number(b.total_amount_paise || 0);
                const paid = Number(b.paid_amount_paise || 0);
                const remaining = Math.max(0, total - paid);
                const dueDateStr = String(b.due_date || '');
                const dueMs = dueDateStr ? new Date(dueDateStr).getTime() : todayMs;
                const daysDiff = Math.round((todayMs - dueMs) / (1000 * 60 * 60 * 24));
                const st = String(b.status || '').toUpperCase();

                return {
                  billId: Number(b.bill_id),
                  billNumber: `BILL-${b.billing_year}-${String(b.billing_month).padStart(
                    2,
                    '0'
                  )}-${wingCode}${roomNum}`,
                  flatNumber: `${wingCode}-${roomNum}`,
                  wing: wingCode,
                  residentName: String(b.residentName || 'Unassigned'),
                  billingPeriod: `${mName} ${b.billing_year}`,
                  dueDate: dueDateStr || '—',
                  originalAmountPaise: total,
                  paidPaise: paid,
                  remainingPaise: remaining,
                  daysDiff,
                  status:
                    st === 'PARTIALLY_PAID'
                      ? 'PARTIALLY_PAID'
                      : st === 'OVERDUE'
                      ? 'OVERDUE'
                      : 'DUE_SOON',
                } as DueBillRow;
              })
          );
        }
      })
      .catch(() => {
        if (active) setErrorMsg('Failed to load outstanding dues.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    return dues.filter((d) => {
      if (wing !== 'ALL' && d.wing !== wing) return false;
      if (status !== 'ALL' && d.status !== status) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const match =
          d.flatNumber.toLowerCase().includes(q) ||
          d.residentName.toLowerCase().includes(q) ||
          d.billNumber.toLowerCase().includes(q) ||
          d.billingPeriod.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [dues, wing, status, search]);

  const totalOutstanding = dues.reduce((s, d) => s + d.remainingPaise, 0);
  const overdueAmount = dues
    .filter((d) => d.daysDiff > 0)
    .reduce((s, d) => s + d.remainingPaise, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Unpaid & Overdue Dues"
        description="See which flats have pending maintenance bills, exact billing month, and remaining balance"
      />

      {errorMsg && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          title="Total Outstanding"
          value={loading ? '—' : formatINR(totalOutstanding)}
          subtitle="Across unpaid bills"
          icon={IndianRupee}
          tone="amber"
        />
        <StatCard
          title="Overdue Amount"
          value={loading ? '—' : formatINR(overdueAmount)}
          subtitle="Past due date"
          icon={AlertCircle}
          tone="red"
        />
        <StatCard
          title="Unpaid Bills"
          value={loading ? '—' : dues.length}
          subtitle="Individual pending bills"
          icon={Clock}
          tone="blue"
        />
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2.5">
          <select
            value={wing}
            onChange={(e) => setWing(e.target.value as 'ALL' | WingCode)}
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 bg-white"
          >
            <option value="ALL">All Wings</option>
            <option value="A">Wing A</option>
            <option value="B">Wing B</option>
            <option value="C">Wing C</option>
          </select>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as 'ALL' | DueBillRow['status'])}
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 bg-white"
          >
            <option value="ALL">All Statuses</option>
            <option value="OVERDUE">Overdue</option>
            <option value="DUE_SOON">Due Soon</option>
            <option value="PARTIALLY_PAID">Partially Paid</option>
          </select>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search flat, resident, month..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-[#2563EB]"
          />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <p className="p-6 text-sm text-slate-500">Loading unpaid dues...</p>
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No unpaid dues"
            description="All maintenance bills are currently settled."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500 uppercase">
                  <th className="py-3 px-4">Flat &amp; Resident</th>
                  <th className="py-3 px-4">Billing Month &amp; Bill No.</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4 text-right">Bill Amount</th>
                  <th className="py-3 px-4 text-right">Paid</th>
                  <th className="py-3 px-4 text-right">Remaining</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((due) => (
                  <tr key={due.billId} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{due.flatNumber}</p>
                      <p className="text-xs text-slate-500">{due.residentName}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900 text-xs">{due.billingPeriod}</p>
                      <p className="text-[11px] text-slate-500">{due.billNumber}</p>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <p className="text-slate-700">{due.dueDate}</p>
                      <p
                        className={`text-[11px] ${
                          due.daysDiff > 0 ? 'text-red-600 font-medium' : 'text-slate-500'
                        }`}
                      >
                        {due.daysDiff > 0
                          ? `${due.daysDiff} days overdue`
                          : due.daysDiff === 0
                          ? 'Due today'
                          : `${Math.abs(due.daysDiff)} days remaining`}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right text-slate-600">
                      {formatINR(due.originalAmountPaise)}
                    </td>
                    <td className="py-3 px-4 text-right text-emerald-700">
                      {formatINR(due.paidPaise)}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-900">
                      {formatINR(due.remainingPaise)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={due.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
