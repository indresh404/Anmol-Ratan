'use client';

import { useMemo, useState } from 'react';
import { AlertCircle, IndianRupee, Clock } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatCard } from '@/components/super-admin/StatCard';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { formatINR } from '@/lib/super-admin/money';
import { OUTSTANDING_DUES } from '@/lib/admin/mockData';
import { OutstandingDueRecord, WingCode } from '@/lib/admin/types';

export function OutstandingDuesClient() {
  const [wing, setWing] = useState<'ALL' | WingCode>('ALL');
  const [status, setStatus] = useState<'ALL' | OutstandingDueRecord['status']>('ALL');

  const filtered = useMemo(() => {
    return OUTSTANDING_DUES.filter((d) => {
      if (wing !== 'ALL' && d.wing !== wing) return false;
      if (status !== 'ALL' && d.status !== status) return false;
      return true;
    });
  }, [wing, status]);

  const totalOutstanding = OUTSTANDING_DUES.reduce((s, d) => s + d.totalPayablePaise, 0);
  const overdueTotal = OUTSTANDING_DUES.filter((d) => d.status === 'OVERDUE').reduce(
    (s, d) => s + d.totalPayablePaise,
    0
  );
  const pendingCount = OUTSTANDING_DUES.filter((d) => d.totalPayablePaise > 0).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Unpaid & Overdue Dues"
        description="See which flats have pending maintenance payments and how many days overdue (Sample Data)"
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          title="Total Outstanding"
          value={formatINR(totalOutstanding)}
          subtitle="Across pending flats"
          icon={IndianRupee}
          tone="amber"
        />
        <StatCard
          title="Overdue Amount"
          value={formatINR(overdueTotal)}
          subtitle="Past due date"
          icon={AlertCircle}
          tone="red"
        />
        <StatCard
          title="Flats with Pending Dues"
          value={pendingCount}
          subtitle="Out of 84 total flats"
          icon={Clock}
          tone="blue"
        />
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-wrap gap-3">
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
          onChange={(e) => setStatus(e.target.value as 'ALL' | OutstandingDueRecord['status'])}
          className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 bg-white"
        >
          <option value="ALL">All Statuses</option>
          <option value="OVERDUE">Overdue</option>
          <option value="DUE_SOON">Due Soon</option>
          <option value="PARTIALLY_PAID">Partially Paid</option>
          <option value="NOT_YET_DUE">Not Yet Due</option>
          <option value="FULLY_PAID">Fully Paid</option>
        </select>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500 uppercase">
                <th className="py-3 px-4">Flat</th>
                <th className="py-3 px-4">Resident</th>
                <th className="py-3 px-4 text-right">Prev. Dues</th>
                <th className="py-3 px-4 text-right">Current Bill</th>
                <th className="py-3 px-4 text-right">Interest</th>
                <th className="py-3 px-4 text-right">Total Payable</th>
                <th className="py-3 px-4 text-right">Overdue</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((due) => (
                <tr key={due.flatId} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-semibold text-slate-900">{due.flatNumber}</td>
                  <td className="py-3 px-4 text-slate-700">{due.residentName}</td>
                  <td className="py-3 px-4 text-right text-slate-600">
                    {formatINR(due.previousDuesPaise)}
                  </td>
                  <td className="py-3 px-4 text-right text-slate-600">
                    {formatINR(due.currentBillPaise)}
                  </td>
                  <td className="py-3 px-4 text-right text-red-600">
                    {formatINR(due.interestPaise)}
                  </td>
                  <td className="py-3 px-4 text-right font-semibold text-slate-900">
                    {formatINR(due.totalPayablePaise)}
                  </td>
                  <td className="py-3 px-4 text-right text-xs text-slate-600">
                    {due.daysOverdue > 0 ? `${due.daysOverdue} days` : '—'}
                  </td>
                  <td className="py-3 px-4">
                    <StatusBadge status={due.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
