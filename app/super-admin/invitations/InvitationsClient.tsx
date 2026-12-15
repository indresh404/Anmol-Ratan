'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserX,
} from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';

interface Invitation {
  id: string;
  email: string;
  user_id: string | null;
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED';
  created_at: string;
  expires_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
}

interface SuperAdminAccount {
  id: string;
  email: string;
  name: string | null;
  active: boolean;
  created_at: string;
}

const STATUS_STYLES: Record<Invitation['status'], string> = {
  PENDING: 'bg-[#DBEAFE] text-[#1D4ED8]',
  ACCEPTED: 'bg-emerald-50 text-emerald-700',
  REVOKED: 'bg-red-50 text-red-700',
  EXPIRED: 'bg-slate-100 text-slate-600',
};

function formatDate(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function InvitationsClient({
  viewerId,
  viewerEmail,
}: {
  viewerId: string;
  viewerEmail: string;
}) {
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [superAdmins, setSuperAdmins] = useState<SuperAdminAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [expiresInHours, setExpiresInHours] = useState('72');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/super-admin/invitations', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to load Super Admin access data.');
        return;
      }
      setInvitations(data.invitations || []);
      setSuperAdmins(data.superAdmins || []);
    } catch {
      setError('Network error while loading invitations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setToast('');
    setSaving(true);
    try {
      const res = await fetch('/api/super-admin/invitations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          name: name.trim() || undefined,
          expiresInHours: Number(expiresInHours) || 72,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not create the invitation.');
        return;
      }
      setEmail('');
      setName('');
      setToast(
        `Invitation created for ${data.invitation.email}. They should open /super-admin/login and enter this email to receive the 6-digit code.`
      );
      await load();
    } catch {
      setError('Network error while creating the invitation.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRevokeInvitation(invitation: Invitation) {
    if (
      !window.confirm(
        `Revoke the pending invitation for ${invitation.email}? They will not be able to complete setup.`
      )
    ) {
      return;
    }
    setError('');
    setToast('');
    setBusyId(invitation.id);
    try {
      const res = await fetch('/api/super-admin/invitations/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invitationId: invitation.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not revoke the invitation.');
        return;
      }
      setToast(`Invitation for ${invitation.email} revoked.`);
      await load();
    } catch {
      setError('Network error while revoking the invitation.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleRevokeAccess(account: SuperAdminAccount) {
    if (
      !window.confirm(
        `Revoke Super Admin access for ${account.email}? Their existing sessions will be blocked immediately.`
      )
    ) {
      return;
    }
    setError('');
    setToast('');
    setBusyId(account.id);
    try {
      const res = await fetch('/api/super-admin/access/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: account.id, reason: 'revoked_from_dashboard' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not revoke Super Admin access.');
        return;
      }
      setToast(`Super Admin access revoked for ${account.email}.`);
      await load();
    } catch {
      setError('Network error while revoking access.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Super Admin Access"
        description="Invite new Super Admins and revoke pending invitations or active access. Only MFA-verified Super Admins can use this page or its APIs."
      />

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {toast && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" /> {toast}
          </span>
          <button
            type="button"
            onClick={() => setToast('')}
            className="text-xs underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleInvite}
          className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 h-fit"
        >
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-[#DBEAFE] text-[#2563EB] flex items-center justify-center">
              <Plus className="w-4 h-4" />
            </span>
            <h3 className="text-sm font-semibold text-slate-900">Invite Super Admin</h3>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email Address</label>
            <div className="relative">
              <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full pl-8 pr-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Display Name <span className="text-slate-400">(optional)</span>
            </label>
            <input
              type="text"
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Super Admin"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Invitation Valid For (hours)
            </label>
            <input
              type="number"
              min={1}
              max={720}
              required
              value={expiresInHours}
              onChange={(e) => setExpiresInHours(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 tabular-nums"
            />
          </div>

          <p className="text-[11px] text-slate-500">
            No password is created here. The invited person verifies a 6-digit email code, sets a
            password, then enrolls an authenticator app before they can enter the dashboard.
          </p>

          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-medium rounded-lg cursor-pointer"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            {saving ? 'Creating...' : 'Create Invitation'}
          </button>
        </form>

        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                  Invitations
                </h3>
              </div>
              <button
                type="button"
                onClick={load}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
              </button>
            </div>

            {loading ? (
              <div className="p-8 flex items-center justify-center gap-2 text-sm text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading...
              </div>
            ) : invitations.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No invitations yet. Create one on the left or run the provisioning script.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-[11px] text-slate-500 uppercase border-b border-slate-100">
                    <tr>
                      <th className="px-4 py-2 font-medium">Email</th>
                      <th className="px-4 py-2 font-medium">Status</th>
                      <th className="px-4 py-2 font-medium">Created</th>
                      <th className="px-4 py-2 font-medium">Expires</th>
                      <th className="px-4 py-2 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {invitations.map((invitation) => (
                      <tr key={invitation.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 text-slate-900">{invitation.email}</td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${STATUS_STYLES[invitation.status]}`}
                          >
                            {invitation.status}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-600">
                          {formatDate(invitation.created_at)}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-600">
                          {formatDate(invitation.expires_at)}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {invitation.status === 'PENDING' ? (
                            <button
                              type="button"
                              onClick={() => handleRevokeInvitation(invitation)}
                              disabled={busyId === invitation.id}
                              className="inline-flex items-center gap-1 text-xs text-red-600 hover:text-red-700 disabled:opacity-50 cursor-pointer"
                            >
                              {busyId === invitation.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                              Revoke
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-slate-500" />
              <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                Authorized Super Admins
              </h3>
            </div>

            {loading ? (
              <div className="p-8 flex items-center justify-center gap-2 text-sm text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading...
              </div>
            ) : superAdmins.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No Super Admin accounts yet. Run the provisioning script first.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-[11px] text-slate-500 uppercase border-b border-slate-100">
                    <tr>
                      <th className="px-4 py-2 font-medium">Name</th>
                      <th className="px-4 py-2 font-medium">Email</th>
                      <th className="px-4 py-2 font-medium">Status</th>
                      <th className="px-4 py-2 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {superAdmins.map((account) => (
                      <tr key={account.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 text-slate-900">
                          {account.name || '—'}
                          {account.id === viewerId && (
                            <span className="ml-2 text-[10px] font-semibold text-[#1D4ED8] uppercase">
                              You
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-slate-700">{account.email}</td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              account.active
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-red-50 text-red-700'
                            }`}
                          >
                            {account.active ? 'ACTIVE' : 'REVOKED'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {account.active && account.id !== viewerId ? (
                            <button
                              type="button"
                              onClick={() => handleRevokeAccess(account)}
                              disabled={busyId === account.id}
                              className="inline-flex items-center gap-1 text-xs text-red-600 hover:text-red-700 disabled:opacity-50 cursor-pointer"
                            >
                              {busyId === account.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <UserX className="w-3.5 h-3.5" />
                              )}
                              Revoke access
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">
                              {account.id === viewerId ? 'Current session' : '—'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      <p className="text-xs text-slate-500">
        Signed in as <strong>{viewerEmail}</strong>. Every action here is written to the auth audit
        log.
      </p>
    </div>
  );
}
