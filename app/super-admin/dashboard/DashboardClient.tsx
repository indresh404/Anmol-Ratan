'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  Layers,
  Home,
  Users,
  UserCheck,
  UserX,
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  Database,
  Activity,
  ArrowRight,
} from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatCard } from '@/components/super-admin/StatCard';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { formatINR } from '@/lib/super-admin/money';

interface DashboardData {
  isDemoData: boolean;
  stats: {
    totalWings: number;
    totalFloors: number;
    totalFlats: number;
    occupiedFlats: number;
    totalResidents: number;
    activeAdmins: number;
    inactiveAccounts: number;
    pendingFinancialRequests: number;
    systemAlerts: number;
  };
  society: {
    societyName: string;
    buildingName: string;
    city: string;
    financialYear: string;
    billingCycle: string;
  };
  configStatus: {
    maintenanceRulesCount: number;
    interestEnabled: boolean;
    interestRateBps: number;
    paymentConfigured: boolean;
    paymentUpiId: string | null;
  };
  pendingAdjustments: {
    id: string;
    flatLabel: string;
    residentName: string;
    adjustmentAmountPaise: number;
    requestType: string;
    status: string;
  }[];
  recentActivities: {
    id: string;
    actor: string;
    action: string;
    module: string;
    timestamp: string;
  }[];
  lastBackup: {
    status: string;
    createdAt: string;
    destination: string;
  } | null;
  accountDistribution: {
    activeAdmins: number;
    inactiveAdmins: number;
    activeResidents: number;
    inactiveResidents: number;
  };
}

export function DashboardClient() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/super-admin/dashboard')
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load dashboard');
        return res.json();
      })
      .then((json) => {
        setData(json);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  }, []);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-64 bg-slate-200 rounded animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-28 bg-white rounded-xl border border-slate-200 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-sm text-red-700">
        {error || 'Unable to load dashboard data.'}
      </div>
    );
  }

  const { stats, society, configStatus, pendingAdjustments, recentActivities, lastBackup, accountDistribution } = data;
  const totalAccounts =
    accountDistribution.activeAdmins +
    accountDistribution.inactiveAdmins +
    accountDistribution.activeResidents +
    accountDistribution.inactiveResidents;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Super Admin Dashboard"
        description={`${society.societyName} • FY ${society.financialYear}`}
        actions={
          data.isDemoData && (
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
              Demonstration Data (Local Store)
            </span>
          )
        }
      />

      {/* 8 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Wings" value={stats.totalWings} icon={Building2} tone="blue" />
        <StatCard title="Total Floors" value={stats.totalFloors} icon={Layers} tone="blue" />
        <StatCard
          title="Total Flats"
          value={stats.totalFlats}
          subtitle={`${stats.occupiedFlats} occupied`}
          icon={Home}
          tone="emerald"
        />
        <StatCard title="Total Residents" value={stats.totalResidents} icon={Users} tone="blue" />
        <StatCard title="Active Admins" value={stats.activeAdmins} icon={UserCheck} tone="emerald" />
        <StatCard title="Inactive Accounts" value={stats.inactiveAccounts} icon={UserX} tone="slate" />
        <StatCard
          title="Pending Financial Requests"
          value={stats.pendingFinancialRequests}
          icon={ShieldAlert}
          tone={stats.pendingFinancialRequests > 0 ? 'amber' : 'emerald'}
        />
        <StatCard
          title="System Alerts"
          value={stats.systemAlerts}
          icon={AlertTriangle}
          tone={stats.systemAlerts > 0 ? 'amber' : 'emerald'}
        />
      </div>

      {/* Configuration Statuses & Account Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Configuration Status</h3>
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50">
              <div>
                <p className="font-medium text-slate-800">Maintenance Rules</p>
                <p className="text-xs text-slate-500">{configStatus.maintenanceRulesCount} active rules</p>
              </div>
              <Link href="/super-admin/maintenance-rules" className="text-xs text-[#2563EB] font-medium hover:underline">
                Manage
              </Link>
            </div>

            <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50">
              <div>
                <p className="font-medium text-slate-800">Interest Settings</p>
                <p className="text-xs text-slate-500">
                  {configStatus.interestEnabled
                    ? `Enabled (${(configStatus.interestRateBps / 100).toFixed(2)}% p.a.)`
                    : 'Disabled'}
                </p>
              </div>
              <Link href="/super-admin/interest-settings" className="text-xs text-[#2563EB] font-medium hover:underline">
                Configure
              </Link>
            </div>

            <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50">
              <div>
                <p className="font-medium text-slate-800">Payment Configuration</p>
                <p className="text-xs text-slate-500">
                  {configStatus.paymentConfigured ? `UPI: ${configStatus.paymentUpiId}` : 'Not configured'}
                </p>
              </div>
              <Link href="/super-admin/payment-configuration" className="text-xs text-[#2563EB] font-medium hover:underline">
                Review
              </Link>
            </div>
          </div>
        </div>

        {/* Account Distribution Chart */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">Account Distribution</h3>
          <div className="space-y-3">
            {[
              { label: 'Active Admins', count: accountDistribution.activeAdmins, color: 'bg-[#2563EB]' },
              { label: 'Inactive Admins', count: accountDistribution.inactiveAdmins, color: 'bg-slate-400' },
              { label: 'Active Residents', count: accountDistribution.activeResidents, color: 'bg-emerald-500' },
              { label: 'Inactive Residents', count: accountDistribution.inactiveResidents, color: 'bg-amber-400' },
            ].map((item) => {
              const pct = totalAccounts > 0 ? Math.round((item.count / totalAccounts) * 100) : 0;
              return (
                <div key={item.label}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-600">{item.label}</span>
                    <span className="font-medium text-slate-900">{item.count} ({pct}%)</span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className={`h-full ${item.color} rounded-full`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* System Health & Backup */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">System Health & Backup</h3>
          <div className="space-y-3">
            <div className="flex items-center gap-3 p-3 rounded-lg bg-emerald-50 border border-emerald-200">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <div>
                <p className="text-xs font-semibold text-emerald-900">All Services Operational</p>
                <p className="text-[11px] text-emerald-700">Local Store & Auth Session Active</p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3 rounded-lg bg-slate-50">
              <Database className="w-4 h-4 text-[#2563EB] mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800">Last Backup</p>
                <p className="text-[11px] text-slate-500 truncate">
                  {lastBackup ? `${lastBackup.status} • ${new Date(lastBackup.createdAt).toLocaleString()}` : 'No backups yet'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3 rounded-lg bg-slate-50">
              <Activity className="w-4 h-4 text-[#2563EB] mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-semibold text-slate-800">Billing Cycle</p>
                <p className="text-[11px] text-slate-500">{society.billingCycle} • {society.city}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Pending Financial Corrections & Recent Audit Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Pending Financial Requests</h3>
            <Link
              href="/super-admin/financial-controls"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
            >
              View all <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {pendingAdjustments.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No pending financial corrections or reversals.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {pendingAdjustments.map((adj) => (
                <div key={adj.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-900">
                      {adj.flatLabel} • {adj.residentName}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {adj.requestType} • {formatINR(Math.abs(adj.adjustmentAmountPaise))}
                    </p>
                  </div>
                  <StatusBadge status={adj.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Recent Audit Activities</h3>
            <Link
              href="/super-admin/audit-logs"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
            >
              Audit Logs <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {recentActivities.map((log) => (
              <div key={log.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 truncate">{log.action}</p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {log.actor} • {log.module}
                  </p>
                </div>
                <span className="text-[11px] text-slate-400 shrink-0">
                  {new Date(log.timestamp).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
