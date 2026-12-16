'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  IndianRupee,
  Users,
  CheckCircle2,
  AlertTriangle,
  MessageSquareWarning,
  FileText,
  Banknote,
  ArrowRight,
  Building2,
  AlertCircle,
} from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatCard } from '@/components/super-admin/StatCard';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { formatINR } from '@/lib/super-admin/money';

interface DashboardData {
  totalFlats: number;
  totalCollectedPaise: number;
  totalBilledPaise: number;
  unpaidCount: number;
  unpaidAmountPaise: number;
  paymentsToVerifyCount: number;
  pendingRequestsCount: number;
  recentBills: Array<{
    bill_id: number;
    billing_month: number;
    billing_year: number;
    due_date: string;
    total_amount: number;
    status: string;
    flats?: { wing?: string; room_no?: string } | Array<{ wing?: string; room_no?: string }> | null;
  }>;
}

export function DashboardClient() {
  const [live, setLive] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/admin/dashboard', { credentials: 'same-origin' })
      .then(async (r) => ({ ok: r.ok, status: r.status, data: await r.json() }))
      .then(({ ok, status, data }) => {
        if (!active) return;
        if (!ok) {
          setErrorMsg(
            status === 401
              ? 'Please sign in with an active Admin account at /admin/login to view live society data.'
              : data.error || 'Failed to load dashboard data.'
          );
        } else {
          setLive(data);
        }
      })
      .catch(() => {
        if (active) setErrorMsg('Failed to load dashboard data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const totalFlatsCount = live?.totalFlats ?? 0;
  const totalCollectedPaise = live?.totalCollectedPaise ?? 0;
  const totalBilledPaise = live?.totalBilledPaise ?? 0;
  const unpaidFlatsCount = live?.unpaidCount ?? 0;
  const overdueAmountPaise = live?.unpaidAmountPaise ?? 0;
  const paymentsToVerifyCount = live?.paymentsToVerifyCount ?? 0;
  const pendingRequestsCount = live?.pendingRequestsCount ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Society Home"
        description="Live maintenance summary and today's committee tasks"
        actions={
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-[#2563EB] text-xs font-medium border border-blue-200">
            <Building2 className="w-3.5 h-3.5" />
            {loading ? 'Loading...' : `${totalFlatsCount} Flats`}
          </span>
        }
      />

      {errorMsg && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {errorMsg}
        </div>
      )}

      {/* 4 Clear Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Money Collected"
          value={loading ? '—' : formatINR(totalCollectedPaise)}
          subtitle={`Out of ${formatINR(totalBilledPaise)} billed`}
          icon={IndianRupee}
          tone="emerald"
        />
        <StatCard
          title="Unpaid Bills"
          value={loading ? '—' : `${unpaidFlatsCount}`}
          subtitle={`Outstanding: ${formatINR(overdueAmountPaise)}`}
          icon={AlertTriangle}
          tone="red"
        />
        <StatCard
          title="Payments to Verify"
          value={loading ? '—' : paymentsToVerifyCount}
          subtitle={paymentsToVerifyCount === 0 ? 'No pending submissions' : 'Awaiting verification'}
          icon={CheckCircle2}
          tone="amber"
        />
        <StatCard
          title="Open Resident Requests"
          value={loading ? '—' : pendingRequestsCount}
          subtitle={pendingRequestsCount === 0 ? 'No open requests' : 'Pending review'}
          icon={MessageSquareWarning}
          tone="blue"
        />
      </div>

      {/* Common Tasks */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">Common Committee Tasks</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Send Monthly Bills', href: '/admin/billing', icon: FileText },
            { label: 'Verify a Payment', href: '/admin/payments', icon: CheckCircle2 },
            { label: 'Registration Requests', href: '/admin/registration-requests', icon: Users },
            { label: 'Expenses & Reports', href: '/admin/expenses', icon: Banknote },
          ].map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.href}
                href={action.href}
                className="flex items-center gap-2.5 p-3.5 rounded-lg border border-slate-200 hover:border-[#2563EB] hover:bg-blue-50/50 transition-colors text-xs font-medium text-slate-700 hover:text-[#2563EB]"
              >
                <Icon className="w-4 h-4 shrink-0 text-[#2563EB]" />
                <span className="truncate">{action.label}</span>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Recent Bills */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-slate-900">Recent Monthly Bills</h3>
          <Link
            href="/admin/billing"
            className="text-xs font-medium text-[#2563EB] hover:underline inline-flex items-center gap-1"
          >
            See all bills <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        {loading ? (
          <p className="text-xs text-slate-500 py-4">Loading recent bills...</p>
        ) : !live || live.recentBills.length === 0 ? (
          <p className="text-xs text-slate-500 py-4">No maintenance bills recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                  <th className="py-2.5 pr-4">Flat</th>
                  <th className="py-2.5 pr-4">Period</th>
                  <th className="py-2.5 pr-4">Due Date</th>
                  <th className="py-2.5 pr-4 text-right">Amount</th>
                  <th className="py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {live.recentBills.map((bill) => {
                  const flat = Array.isArray(bill.flats) ? bill.flats[0] : bill.flats;
                  return (
                    <tr key={bill.bill_id} className="hover:bg-slate-50">
                      <td className="py-3 pr-4 font-semibold text-slate-900">
                        {flat ? `${flat.wing}-${flat.room_no}` : '—'}
                      </td>
                      <td className="py-3 pr-4 text-slate-700">
                        {bill.billing_month}/{bill.billing_year}
                      </td>
                      <td className="py-3 pr-4 text-slate-500 text-xs">{bill.due_date}</td>
                      <td className="py-3 pr-4 text-right font-semibold text-slate-900">
                        {formatINR(Math.round(Number(bill.total_amount || 0) * 100))}
                      </td>
                      <td className="py-3">
                        <StatusBadge status={String(bill.status || '').toUpperCase()} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
