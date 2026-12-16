'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  Users,
  ShieldCheck,
  ClipboardList,
  Receipt,
  CreditCard,
  AlertTriangle,
  Wallet,
  ArrowRight,
  FileSpreadsheet,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatCard } from '@/components/super-admin/StatCard';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { formatINR } from '@/lib/super-admin/money';

interface DashboardData {
  stats: {
    totalFlats: number;
    activeResidents: number;
    activeAdmins: number;
    pendingAssignments: number;
    totalBills: number;
    paidBills: number;
    unpaidBills: number;
    overdueBills: number;
    pendingPayments: number;
    activeCharges: number;
    totalBilled: number;
    totalCollected: number;
    totalOutstanding: number;
  };
  recentPayments: Array<{
    id: string;
    residentName: string;
    billLabel: string;
    amount: number;
    method: string;
    status: string;
    submittedAt: string;
  }>;
  recentAssignments: Array<{
    id: string;
    residentName: string;
    flatLabel: string;
    status: string;
    createdAt: string;
  }>;
}

const QUICK_LINKS = [
  { label: 'Manage Flats & Wings', href: '/super-admin/rooms', icon: Building2 },
  { label: 'Review Assignments', href: '/super-admin/flat-management', icon: ClipboardList },
  { label: 'Maintenance Charges', href: '/super-admin/maintenance-rules', icon: FileSpreadsheet },
  { label: 'Generate Monthly Bills', href: '/super-admin/financial-controls', icon: Receipt },
  { label: 'Verify Payments', href: '/super-admin/payments', icon: CreditCard },
];

function formatDate(value: string): string {
  return new Date(value).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function DashboardClient() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/super-admin/dashboard', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to load dashboard.');
      setData(json as DashboardData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <PageHeader
        title="Overview Dashboard"
        description="Live view of flats, residents, assignments, bills and manual payments."
        actions={
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            Refresh
          </button>
        }
      />

      {error && (
        <div className="mb-5 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!data && loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading dashboard...
        </div>
      ) : data ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
            <StatCard
              title="Total Flats"
              value={data.stats.totalFlats}
              subtitle={`${data.stats.activeResidents} active residents`}
              icon={Building2}
              tone="blue"
            />
            <StatCard
              title="Pending Assignments"
              value={data.stats.pendingAssignments}
              subtitle="Awaiting approval"
              icon={ClipboardList}
              tone={data.stats.pendingAssignments > 0 ? 'amber' : 'slate'}
            />
            <StatCard
              title="Pending Payments"
              value={data.stats.pendingPayments}
              subtitle="Manual submissions to verify"
              icon={CreditCard}
              tone={data.stats.pendingPayments > 0 ? 'amber' : 'slate'}
            />
            <StatCard
              title="Outstanding Dues"
              value={formatINR(data.stats.totalOutstanding)}
              subtitle={`${data.stats.unpaidBills} unpaid bills`}
              icon={AlertTriangle}
              tone={data.stats.overdueBills > 0 ? 'red' : 'amber'}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
            <StatCard
              title="Total Billed"
              value={formatINR(data.stats.totalBilled)}
              subtitle={`${data.stats.totalBills} bills generated`}
              icon={Receipt}
              tone="slate"
            />
            <StatCard
              title="Approved Collections"
              value={formatINR(data.stats.totalCollected)}
              subtitle={`${data.stats.paidBills} bills marked paid`}
              icon={Wallet}
              tone="emerald"
            />
            <StatCard
              title="Active Admins"
              value={data.stats.activeAdmins}
              subtitle="Can manage society operations"
              icon={ShieldCheck}
              tone="blue"
            />
            <StatCard
              title="Active Charges"
              value={data.stats.activeCharges}
              subtitle="Used for new bill generation"
              icon={FileSpreadsheet}
              tone="slate"
            />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
            <div className="xl:col-span-2 space-y-5">
              <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">Recent Payment Submissions</h3>
                    <p className="text-xs text-slate-500">Manual payments submitted by residents.</p>
                  </div>
                  <Link
                    href="/super-admin/payments"
                    className="text-xs font-medium text-[#2563EB] hover:underline inline-flex items-center gap-1"
                  >
                    Verify payments <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
                {data.recentPayments.length === 0 ? (
                  <p className="px-5 py-8 text-sm text-slate-500 text-center">No payment submissions yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="text-left font-medium px-5 py-3">Resident</th>
                          <th className="text-left font-medium px-4 py-3">Bill</th>
                          <th className="text-left font-medium px-4 py-3">Amount</th>
                          <th className="text-left font-medium px-4 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.recentPayments.map((p) => (
                          <tr key={p.id}>
                            <td className="px-5 py-3">
                              <p className="font-medium text-slate-800">{p.residentName}</p>
                              <p className="text-xs text-slate-500">{formatDate(p.submittedAt)}</p>
                            </td>
                            <td className="px-4 py-3 text-slate-600">
                              <p>{p.billLabel}</p>
                              <p className="text-xs text-slate-400">{p.method}</p>
                            </td>
                            <td className="px-4 py-3 font-medium text-slate-800">{formatINR(p.amount)}</td>
                            <td className="px-4 py-3">
                              <StatusBadge status={p.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">Recent Flat Requests</h3>
                    <p className="text-xs text-slate-500">Resident flat assignment requests.</p>
                  </div>
                  <Link
                    href="/super-admin/flat-management"
                    className="text-xs font-medium text-[#2563EB] hover:underline inline-flex items-center gap-1"
                  >
                    Review requests <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
                {data.recentAssignments.length === 0 ? (
                  <p className="px-5 py-8 text-sm text-slate-500 text-center">No assignment requests yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="text-left font-medium px-5 py-3">Resident</th>
                          <th className="text-left font-medium px-4 py-3">Flat</th>
                          <th className="text-left font-medium px-4 py-3">Status</th>
                          <th className="text-left font-medium px-4 py-3">Requested</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.recentAssignments.map((a) => (
                          <tr key={a.id}>
                            <td className="px-5 py-3 font-medium text-slate-800">{a.residentName}</td>
                            <td className="px-4 py-3 text-slate-600">{a.flatLabel}</td>
                            <td className="px-4 py-3">
                              <StatusBadge status={a.status} />
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-500">{formatDate(a.createdAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>

            <aside className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 h-fit">
              <h3 className="text-sm font-semibold text-slate-900">Quick Actions</h3>
              <p className="text-xs text-slate-500 mt-0.5">Jump to common Super Admin tasks.</p>
              <div className="mt-4 space-y-2">
                {QUICK_LINKS.map((link) => {
                  const Icon = link.icon;
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-slate-200 text-sm text-slate-700 hover:border-blue-300 hover:bg-blue-50/50 transition-colors"
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4 text-[#2563EB]" />
                        {link.label}
                      </span>
                      <ArrowRight className="w-4 h-4 text-slate-400" />
                    </Link>
                  );
                })}
              </div>
              <div className="mt-5 rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600 leading-relaxed">
                <p className="font-semibold text-slate-800 mb-1">Workflow reminder</p>
                Residents can only be billed after their flat assignment is approved. Approving a payment marks a bill Paid only when the full bill amount is covered.
              </div>
            </aside>
          </div>
        </>
      ) : null}
    </div>
  );
}
