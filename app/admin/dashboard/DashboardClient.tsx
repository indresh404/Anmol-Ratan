'use client';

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
} from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatCard } from '@/components/super-admin/StatCard';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { formatINR } from '@/lib/super-admin/money';
import {
  DISCREPANCY_REQUESTS,
  FLATS_DIRECTORY,
  MAINTENANCE_BILLS,
  OUTSTANDING_DUES,
  PAYMENT_SUBMISSIONS,
} from '@/lib/admin/mockData';

export function DashboardClient() {
  const pendingSubmissions = PAYMENT_SUBMISSIONS.filter((p) => p.status === 'PENDING');
  const overdueDues = OUTSTANDING_DUES.filter((d) => d.status === 'OVERDUE');
  const openRequests = DISCREPANCY_REQUESTS.filter(
    (r) => r.status === 'OPEN' || r.status === 'UNDER_REVIEW'
  );

  const totalCollectedPaise = 14100000; // ₹1,41,000.00 (sample Dec 2026)
  const totalBilledPaise = 19250000; // ₹1,92,500.00
  const unpaidFlatsCount = 26;
  const overdueAmountPaise = overdueDues.reduce((sum, d) => sum + d.totalPayablePaise, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Society Home"
        description="See today's maintenance summary and what needs your attention (Sample Data)"
        actions={
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-[#2563EB] text-xs font-medium border border-blue-200">
            <Building2 className="w-3.5 h-3.5" />
            {FLATS_DIRECTORY.length} Flats · 3 Wings
          </span>
        }
      />

      {/* 4 Clear Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Money Collected (Dec)"
          value={formatINR(totalCollectedPaise)}
          subtitle={`Out of ${formatINR(totalBilledPaise)} billed`}
          icon={IndianRupee}
          tone="emerald"
        />
        <StatCard
          title="Residents Yet to Pay"
          value={`${unpaidFlatsCount} flats`}
          subtitle={`${overdueDues.length} overdue · ${formatINR(overdueAmountPaise)}`}
          icon={AlertTriangle}
          tone="red"
        />
        <StatCard
          title="Payments to Verify"
          value={pendingSubmissions.length}
          subtitle="Waiting for your approval"
          icon={CheckCircle2}
          tone="amber"
        />
        <StatCard
          title="Open Resident Requests"
          value={openRequests.length}
          subtitle="Billing or payment queries"
          icon={MessageSquareWarning}
          tone="blue"
        />
      </div>

      {/* What Requires Your Attention Today */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">What Needs Your Attention Today</h3>
          <p className="text-xs text-slate-500">
            Complete these everyday tasks to keep society records up to date
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Link
            href="/admin/payment-verification"
            className="p-4 rounded-xl border border-amber-200 bg-amber-50/50 hover:bg-amber-50 transition-colors flex flex-col justify-between gap-3"
          >
            <div>
              <p className="text-xs font-semibold text-amber-800 uppercase">Step 1 · Verify</p>
              <p className="text-sm font-semibold text-slate-900 mt-1">
                {pendingSubmissions.length} Payments Waiting for Approval
              </p>
              <p className="text-xs text-slate-600 mt-1">
                Check UPI, cheque, or bank references and approve or reject them.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800">
              Review Payments <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>

          <Link
            href="/admin/outstanding-dues"
            className="p-4 rounded-xl border border-red-200 bg-red-50/50 hover:bg-red-50 transition-colors flex flex-col justify-between gap-3"
          >
            <div>
              <p className="text-xs font-semibold text-red-700 uppercase">Step 2 · Follow Up</p>
              <p className="text-sm font-semibold text-slate-900 mt-1">
                {overdueDues.length} Flats Have Overdue Maintenance
              </p>
              <p className="text-xs text-slate-600 mt-1">
                Total overdue: {formatINR(overdueAmountPaise)}. View which flats need reminders.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
              View Unpaid Flats <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>

          <Link
            href="/admin/discrepancy-requests"
            className="p-4 rounded-xl border border-blue-200 bg-blue-50/50 hover:bg-blue-50 transition-colors flex flex-col justify-between gap-3"
          >
            <div>
              <p className="text-xs font-semibold text-[#2563EB] uppercase">Step 3 · Respond</p>
              <p className="text-sm font-semibold text-slate-900 mt-1">
                {openRequests.length} Resident Requests Open
              </p>
              <p className="text-xs text-slate-600 mt-1">
                Residents asked about interest or parking charges. Reply to resolve.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB]">
              Check Requests <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>
        </div>
      </div>

      {/* Common Tasks */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">Common Committee Tasks</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Send Monthly Bills', href: '/admin/billing', icon: FileText },
            { label: 'Verify a Payment', href: '/admin/payment-verification', icon: CheckCircle2 },
            { label: 'Record Cash / Cheque', href: '/admin/offline-payments', icon: Banknote },
            { label: 'Find a Flat / Resident', href: '/admin/flats-residents', icon: Users },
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

      {/* Recent Bills Snapshot */}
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
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                <th className="py-2.5 pr-4">Flat</th>
                <th className="py-2.5 pr-4">Resident</th>
                <th className="py-2.5 pr-4">Due Date</th>
                <th className="py-2.5 pr-4 text-right">Amount</th>
                <th className="py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {MAINTENANCE_BILLS.slice(0, 4).map((bill) => (
                <tr key={bill.id} className="hover:bg-slate-50">
                  <td className="py-3 pr-4 font-semibold text-slate-900">{bill.flatNumber}</td>
                  <td className="py-3 pr-4 text-slate-700">{bill.residentName}</td>
                  <td className="py-3 pr-4 text-slate-500 text-xs">{bill.dueDate}</td>
                  <td className="py-3 pr-4 text-right font-semibold text-slate-900">
                    {formatINR(bill.totalPayablePaise)}
                  </td>
                  <td className="py-3">
                    <StatusBadge status={bill.status} />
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
