'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, IndianRupee, Clock } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatCard } from '@/components/super-admin/StatCard';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { EmptyState } from '@/components/super-admin/EmptyState';
import { formatINR } from '@/lib/super-admin/money';
import { OutstandingDueRecord, WingCode } from '@/lib/admin/types';

export function OutstandingDuesClient() {
  const [dues, setDues] = useState<OutstandingDueRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [wing, setWing] = useState<'ALL' | WingCode>('ALL');
  const [status, setStatus] = useState<'ALL' | OutstandingDueRecord['status']>('ALL');

  useEffect(() => {
    let active = true;
    fetch('/api/admin/billing', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active) return;
        if (data?.bills && Array.isArray(data.bills)) {
          setDues(
            data.bills
              .filter((b: Record<string, unknown>) => b.status === 'UNPAID')
              .map((b: Record<string, unknown>) => {
                const room = Array.isArray(b.rooms)
                  ? b.rooms[0]
                  : (b.rooms as Record<string, unknown> | null);
                const usr = Array.isArray(b.users)
                  ? b.users[0]
                  : (b.users as Record<string, unknown> | null);
                const wingCode = (room?.wing as WingCode) || 'A';
                const roomNum = String(room?.room_number || '101');
                const current = Number(b.maintenance_amount_paise || 0);
                const penalty = Number(b.late_penalty_paise || 0);
                const paid = Number(b.paid_amount_paise || 0);
                return {
                  flatId: String(b.room_id),
                  flatNumber: `${wingCode}-${roomNum}`,
                  wing: wingCode,
                  floor: Number(roomNum.charAt(0)) || 1,
                  residentName: String(usr?.name || 'Unassigned'),
                  billingMonth: `${b.billing_month}/${b.billing_year}`,
                  previousDuesPaise: 0,
                  currentBillPaise: current,
                  interestPaise: penalty,
                  paidPaise: paid,
                  totalPayablePaise: Math.max(0, current + penalty - paid),
                  daysOverdue: 0,
                  status: 'OVERDUE',
                } as OutstandingDueRecord;
              })
          );
        }
      })
      .catch(() => {})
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
      return true;
    });
  }, [dues, wing, status]);

  const totalOutstanding = dues.reduce((s, d) => s + d.totalPayablePaise, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Unpaid & Overdue Dues"
        description="See which flats have pending maintenance payments from Supabase"
      />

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
          value={loading ? '—' : formatINR(totalOutstanding)}
          subtitle="Unpaid maintenance"
          icon={AlertCircle}
          tone="red"
        />
        <StatCard
          title="Unpaid Bills"
          value={loading ? '—' : dues.length}
          subtitle="From Supabase"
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
        </select>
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
                  <th className="py-3 px-4">Flat</th>
                  <th className="py-3 px-4">Resident</th>
                  <th className="py-3 px-4 text-right">Current Bill</th>
                  <th className="py-3 px-4 text-right">Late Penalty</th>
                  <th className="py-3 px-4 text-right">Total Payable</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((due, idx) => (
                  <tr key={`${due.flatId}-${idx}`} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-semibold text-slate-900">{due.flatNumber}</td>
                    <td className="py-3 px-4 text-slate-700">{due.residentName}</td>
                    <td className="py-3 px-4 text-right text-slate-600">
                      {formatINR(due.currentBillPaise)}
                    </td>
                    <td className="py-3 px-4 text-right text-red-600">
                      {formatINR(due.interestPaise)}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-900">
                      {formatINR(due.totalPayablePaise)}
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
