'use client';

import { useEffect, useState } from 'react';
import { Save, Database, Shield, Server, CheckCircle2 } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { BackupLogEntry, SocietySettings, SystemSecuritySettings } from '@/lib/super-admin/types';

export function SystemSettingsClient() {
  const [society, setSociety] = useState<SocietySettings | null>(null);
  const [security, setSecurity] = useState<SystemSecuritySettings | null>(null);
  const [backups, setBackups] = useState<BackupLogEntry[]>([]);
  const [toast, setToast] = useState('');

  async function loadData() {
    const res = await fetch('/api/super-admin/system-settings');
    const data = await res.json();
    setSociety(data.society);
    setSecurity(data.securitySettings);
    setBackups(data.backupLogs || []);
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleSaveSecurity(e: React.FormEvent) {
    e.preventDefault();
    if (!security) return;
    const res = await fetch('/api/super-admin/system-settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(security),
    });
    if (res.ok) {
      setToast('System security & backup settings saved.');
      loadData();
    }
  }

  async function handleManualBackup() {
    const res = await fetch('/api/super-admin/system-settings', { method: 'POST' });
    if (res.ok) {
      setToast('Manual encrypted backup completed and integrity verified.');
      loadData();
    }
  }

  if (!security || !society) {
    return <div className="h-64 bg-white rounded-xl border border-slate-200 animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Settings"
        description="Manage general preferences, security & MFA policies, encrypted backups, and system health."
      />

      {toast && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{toast}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleSaveSecurity} className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-6 space-y-5">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Shield className="w-4 h-4 text-[#2563EB]" />
            <h3 className="text-sm font-semibold text-slate-900">Security & Session Management</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
              <span className="text-sm font-medium text-slate-800">Require MFA for Admins</span>
              <input
                type="checkbox"
                checked={security.mfaRequired}
                onChange={(e) => setSecurity({ ...security, mfaRequired: e.target.checked })}
                className="w-4 h-4 accent-[#2563EB]"
              />
            </label>
            <label className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
              <span className="text-sm font-medium text-slate-800">IP Allowlist Protection</span>
              <input
                type="checkbox"
                checked={security.ipAllowlistEnabled}
                onChange={(e) => setSecurity({ ...security, ipAllowlistEnabled: e.target.checked })}
                className="w-4 h-4 accent-[#2563EB]"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Session Timeout (mins)</label>
              <input
                type="number"
                min={15}
                value={security.sessionTimeoutMinutes}
                onChange={(e) => setSecurity({ ...security, sessionTimeoutMinutes: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Max Login Attempts</label>
              <input
                type="number"
                min={3}
                value={security.maxLoginAttempts}
                onChange={(e) => setSecurity({ ...security, maxLoginAttempts: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Data Retention (days)</label>
              <input
                type="number"
                min={30}
                value={security.retentionDays}
                onChange={(e) => setSecurity({ ...security, retentionDays: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Backup Schedule</label>
              <select
                value={security.backupSchedule}
                onChange={(e) =>
                  setSecurity({ ...security, backupSchedule: e.target.value as SystemSecuritySettings['backupSchedule'] })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              >
                <option value="DAILY_2AM">Daily at 2:00 AM IST</option>
                <option value="WEEKLY_SUNDAY">Weekly (Sunday 2:00 AM)</option>
                <option value="MANUAL_ONLY">Manual Only</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Encrypted Backup Destination</label>
              <input
                type="text"
                value={security.backupDestination}
                onChange={(e) => setSecurity({ ...security, backupDestination: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-medium rounded-lg cursor-pointer"
            >
              <Save className="w-4 h-4" /> Save Settings
            </button>
          </div>
        </form>

        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-[#2563EB]" />
              <h3 className="text-sm font-semibold text-slate-900">System Information</h3>
            </div>
            <div className="text-xs space-y-2 text-slate-600">
              <p><span className="font-medium text-slate-800">Version:</span> v1.0.0 (Super Admin)</p>
              <p><span className="font-medium text-slate-800">Currency / FY:</span> {society.currency} • {society.financialYear}</p>
              <p><span className="font-medium text-slate-800">Timezone:</span> {society.timezone}</p>
              <p><span className="font-medium text-slate-800">Deployment:</span> Local / Self-Hosted</p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-[#2563EB]" />
                <h3 className="text-sm font-semibold text-slate-900">Backup History</h3>
              </div>
              <button
                type="button"
                onClick={handleManualBackup}
                className="px-2.5 py-1 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg cursor-pointer"
              >
                Run Backup
              </button>
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {backups.map((b) => (
                <div key={b.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800">{b.id} ({b.backupType})</span>
                    <StatusBadge status={b.status} />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 truncate">{b.checksum}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
