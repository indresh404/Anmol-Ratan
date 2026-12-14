'use client';

import { useState } from 'react';
import { UserCircle, Shield, Check } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { ADMIN_PROFILE } from '@/lib/admin/mockData';

export function ProfileClient() {
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [overdueAlerts, setOverdueAlerts] = useState(true);
  const [saved, setSaved] = useState(false);

  function handleSavePrefs() {
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Account"
        description="View your committee account details and alert preferences"
      />

      {saved && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
          <Check className="w-4 h-4 shrink-0" />
          Preferences updated (Static preview).
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <div className="w-12 h-12 rounded-full bg-[#2563EB] text-white flex items-center justify-center text-lg font-semibold">
              {ADMIN_PROFILE.name.charAt(0)}
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">{ADMIN_PROFILE.name}</h3>
              <p className="text-xs text-slate-500">{ADMIN_PROFILE.designation}</p>
            </div>
            <div className="ml-auto">
              <StatusBadge status={ADMIN_PROFILE.status} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <p className="text-slate-500">Admin ID</p>
              <p className="font-semibold text-slate-900 mt-0.5">{ADMIN_PROFILE.adminId}</p>
            </div>
            <div>
              <p className="text-slate-500">Society</p>
              <p className="font-semibold text-slate-900 mt-0.5">{ADMIN_PROFILE.societyName}</p>
            </div>
            <div>
              <p className="text-slate-500">Email Address</p>
              <p className="font-semibold text-slate-900 mt-0.5">{ADMIN_PROFILE.email}</p>
            </div>
            <div>
              <p className="text-slate-500">Contact Number</p>
              <p className="font-semibold text-slate-900 mt-0.5">{ADMIN_PROFILE.phone}</p>
            </div>
            <div>
              <p className="text-slate-500">Last Login</p>
              <p className="font-semibold text-slate-900 mt-0.5">{ADMIN_PROFILE.lastLogin}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <UserCircle className="w-5 h-5 text-[#2563EB]" />
            <h3 className="text-sm font-semibold text-slate-900">Notification Preferences</h3>
          </div>

          <div className="space-y-3 text-xs">
            <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 cursor-pointer">
              <div>
                <p className="font-medium text-slate-900">New Payment Submission Alerts</p>
                <p className="text-slate-500">Notify when residents upload payment proofs</p>
              </div>
              <input
                type="checkbox"
                checked={emailAlerts}
                onChange={(e) => setEmailAlerts(e.target.checked)}
                className="w-4 h-4 accent-[#2563EB]"
              />
            </label>

            <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 cursor-pointer">
              <div>
                <p className="font-medium text-slate-900">Overdue & Discrepancy Alerts</p>
                <p className="text-slate-500">Daily summary of overdue flats and open requests</p>
              </div>
              <input
                type="checkbox"
                checked={overdueAlerts}
                onChange={(e) => setOverdueAlerts(e.target.checked)}
                className="w-4 h-4 accent-[#2563EB]"
              />
            </label>
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
              <Shield className="w-3.5 h-3.5" />
              Role-scoped access · Super Admin settings restricted
            </span>
            <button
              type="button"
              onClick={handleSavePrefs}
              className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-medium hover:bg-blue-700 cursor-pointer"
            >
              Save Preferences
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
