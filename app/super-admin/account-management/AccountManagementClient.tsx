'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  KeyRound,
  Loader2,
  MailPlus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatusBadge } from '@/components/super-admin/StatusBadge';

interface ManagedUser {
  user_id: string;
  name: string;
  email: string;
  phone: string;
  type: 'super_admin' | 'admin' | 'resident';
  status: 'active' | 'inactive';
  created_at: string;
  admin_code?: string | null;
  position?: string | null;
  occupancy_type: 'Owner' | 'Tenant' | null;
  two_wheeler_count: number;
  four_wheeler_count: number;
  profile_completed: boolean;
}

const ROLE_LABEL: Record<ManagedUser['type'], string> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  resident: 'Resident',
};

const ROLE_STYLE: Record<ManagedUser['type'], string> = {
  super_admin: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  admin: 'bg-blue-50 text-blue-700 border-blue-200',
  resident: 'bg-slate-100 text-slate-700 border-slate-200',
};

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function AccountManagementClient() {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState<'all' | 'admin' | 'resident'>('all');
  const [search, setSearch] = useState('');

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteType, setInviteType] = useState<'admin' | 'resident'>('resident');
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitePhone, setInvitePhone] = useState('');
  const [invitePosition, setInvitePosition] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState('');

  const [editing, setEditing] = useState<ManagedUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editPosition, setEditPosition] = useState('');
  const [editOccupancy, setEditOccupancy] = useState<'Owner' | 'Tenant'>('Owner');
  const [editTwo, setEditTwo] = useState(0);
  const [editFour, setEditFour] = useState(0);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState('');

  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [generatedCreds, setGeneratedCreds] = useState<{
    name: string;
    email: string;
    position?: string | null;
    admin_code: string;
    access_key: string;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<'admin_code' | 'access_key' | null>(null);

  async function copyValue(field: 'admin_code' | 'access_key', value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField((current) => (current === field ? null : current)), 1800);
    } catch {
      setError('Could not copy to clipboard. Please copy it manually.');
    }
  }

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/super-admin/users', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to load users.');
      setUsers((json.users ?? []) as ManagedUser[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(
    () => ({
      all: users.length,
      admin: users.filter((u) => u.type === 'admin').length,
      resident: users.filter((u) => u.type === 'resident').length,
    }),
    [users]
  );

  const visibleUsers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return users.filter((u) => {
      if (tab !== 'all' && u.type !== tab) return false;
      if (!query) return true;
      return (
        u.name.toLowerCase().includes(query) ||
        u.email.toLowerCase().includes(query) ||
        u.phone.toLowerCase().includes(query)
      );
    });
  }, [users, tab, search]);

  function openInvite(type: 'admin' | 'resident') {
    setInviteType(type);
    setInviteName('');
    setInviteEmail('');
    setInvitePhone('');
    setInvitePosition('');
    setInviteError('');
    setInviteOpen(true);
  }

  async function submitInvite(e: React.FormEvent) {
    e.preventDefault();
    setInviteBusy(true);
    setInviteError('');
    try {
      const res = await fetch('/api/super-admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: inviteType,
          name: inviteName,
          email: inviteEmail,
          phone: invitePhone,
          ...(inviteType === 'admin' ? { position: invitePosition } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Could not save account.');
      setInviteOpen(false);
      if (json.admin_code && json.access_key) {
        setGeneratedCreds({
          name: inviteName.trim(),
          email: inviteEmail.trim().toLowerCase(),
          position: json.position || invitePosition,
          admin_code: json.admin_code,
          access_key: json.access_key,
        });
        setNotice(
          `Admin account created for ${inviteEmail.trim().toLowerCase()}. Share the Admin ID and Access Key securely.`
        );
      } else {
        setNotice(`Invitation email sent to ${inviteEmail.trim().toLowerCase()}.`);
      }
      await load();
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : 'Could not send invitation.');
    } finally {
      setInviteBusy(false);
    }
  }

  function openEdit(user: ManagedUser) {
    setEditing(user);
    setEditName(user.name);
    setEditPhone(user.phone);
    setEditPosition(user.position || '');
    setEditOccupancy(user.occupancy_type ?? 'Owner');
    setEditTwo(user.two_wheeler_count);
    setEditFour(user.four_wheeler_count);
    setEditError('');
  }

  async function submitEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setEditBusy(true);
    setEditError('');
    try {
      const res = await fetch('/api/super-admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: editing.user_id,
          action: 'update',
          name: editName,
          phone: editPhone,
          ...(editing.type === 'admin' ? { position: editPosition } : {}),
          ...(editing.type === 'resident'
            ? {
                occupancy_type: editOccupancy,
                two_wheeler_count: editTwo,
                four_wheeler_count: editFour,
              }
            : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Could not update account.');
      setEditing(null);
      setNotice('Account details updated.');
      await load();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Could not update account.');
    } finally {
      setEditBusy(false);
    }
  }

  async function runAction(
    user: ManagedUser,
    action: 'toggle' | 'reset_password' | 'regenerate_key'
  ) {
    setActionBusy(`${user.user_id}:${action}`);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/super-admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: user.user_id, action }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Action failed.');
      if (action === 'toggle') {
        setNotice(`Account ${user.email} is now ${String(json.status).toLowerCase()}.`);
        await load();
      } else if (action === 'regenerate_key') {
        setGeneratedCreds({
          name: user.name || 'Admin',
          email: user.email,
          position: user.position || null,
          admin_code: json.admin_code,
          access_key: json.access_key,
        });
        setNotice(`New Access Key generated for ${user.name || user.email}.`);
        await load();
      } else {
        setNotice(json.message || `Password reset email sent to ${user.email}.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setActionBusy(null);
    }
  }

  async function deleteUser(user: ManagedUser) {
    if (!confirm(`Delete ${user.name || user.email}? This cannot be undone.`)) return;
    setActionBusy(user.user_id);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/super-admin/users', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: user.user_id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Could not delete account.');
      setNotice(`Deleted ${user.name || user.email}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete account.');
    } finally {
      setActionBusy(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Users & Accounts"
        description="Create admins with positions, generate Admin IDs and Access Keys, invite residents and manage accounts."
        actions={
          <>
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => openInvite('admin')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-blue-200 bg-white text-sm font-medium text-[#2563EB] hover:bg-blue-50"
            >
              <ShieldCheck className="w-4 h-4" /> Create Admin
            </button>
            <button
              type="button"
              onClick={() => openInvite('resident')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#2563EB] text-sm font-medium text-white hover:bg-blue-700"
            >
              <MailPlus className="w-4 h-4" /> Invite Resident
            </button>
          </>
        }
      />

      {notice && (
        <div className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" /> {notice}
          </span>
          <button type="button" onClick={() => setNotice('')} aria-label="Dismiss message">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> {error}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            {(
              [
                ['all', `All (${counts.all})`],
                ['admin', `Admins (${counts.admin})`],
                ['resident', `Residents (${counts.resident})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  tab === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email or phone"
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>

        {loading && users.length === 0 ? (
          <div className="p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading accounts...
          </div>
        ) : visibleUsers.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            No accounts match this view.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="text-left font-medium px-5 py-3">Account</th>
                  <th className="text-left font-medium px-4 py-3">Role</th>
                  <th className="text-left font-medium px-4 py-3">Flat / Vehicles</th>
                  <th className="text-left font-medium px-4 py-3">Status</th>
                  <th className="text-right font-medium px-5 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleUsers.map((u) => (
                  <tr key={u.user_id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">{u.name || 'Unnamed account'}</p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {u.phone || 'No phone'} · Joined {formatDate(u.created_at)}
                      </p>
                      {u.type === 'admin' && u.admin_code && (
                        <button
                          type="button"
                          onClick={() => void copyValue('admin_code', u.admin_code!)}
                          className="mt-1 inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600 hover:bg-slate-200"
                          title="Copy Admin ID"
                        >
                          ID: {u.admin_code}
                          {copiedField === 'admin_code' ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${ROLE_STYLE[u.type]}`}
                      >
                        {ROLE_LABEL[u.type]}
                      </span>
                      {u.type === 'admin' && (
                        <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                          <Briefcase className="h-3 w-3" />
                          {u.position || 'Not set'}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {u.type === 'resident' ? (
                        <>
                          <p className="font-medium text-slate-700">{u.occupancy_type ?? 'Pending onboarding'}</p>
                          <p className="mt-0.5 text-slate-500">
                            2W: {u.two_wheeler_count} · 4W: {u.four_wheeler_count}
                          </p>
                        </>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={u.status} />
                    </td>
                    <td className="px-5 py-3.5">
                      {u.type === 'super_admin' ? (
                        <p className="text-xs text-slate-400 text-right">Protected account</p>
                      ) : (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(u)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            title="Edit account"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Edit
                          </button>
                          {u.type === 'admin' ? (
                            <button
                              type="button"
                              onClick={() => void runAction(u, 'regenerate_key')}
                              disabled={actionBusy === `${u.user_id}:regenerate_key`}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-blue-200 text-xs font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                              title="Generate a new Access Key"
                            >
                              {actionBusy === `${u.user_id}:regenerate_key` ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <RefreshCw className="w-3.5 h-3.5" />
                              )}
                              New Key
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void runAction(u, 'reset_password')}
                              disabled={actionBusy === `${u.user_id}:reset_password`}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                              title="Send password reset email"
                            >
                              {actionBusy === `${u.user_id}:reset_password` ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <KeyRound className="w-3.5 h-3.5" />
                              )}
                              Reset
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void runAction(u, 'toggle')}
                            disabled={actionBusy === `${u.user_id}:toggle`}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium disabled:opacity-50 ${
                              u.status === 'active'
                                ? 'border-red-200 text-red-600 hover:bg-red-50'
                                : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                            }`}
                          >
                            {actionBusy === `${u.user_id}:toggle` ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : u.status === 'active' ? (
                              <UserX className="w-3.5 h-3.5" />
                            ) : (
                              <UserCheck className="w-3.5 h-3.5" />
                            )}
                            {u.status === 'active' ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteUser(u)}
                            disabled={actionBusy === u.user_id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-red-200 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                            title="Delete account"
                          >
                            {actionBusy === u.user_id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                            Delete
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {inviteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {inviteType === 'admin' ? 'Create Admin Account' : 'Invite Resident'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {inviteType === 'admin'
                    ? 'An Admin ID and Access Key will be generated for portal login.'
                    : 'Supabase will send an account invitation email.'}
                </p>
              </div>
              <button type="button" onClick={() => setInviteOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={submitInvite} className="p-5 space-y-4">
              {inviteError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {inviteError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full name</label>
                <input
                  required
                  minLength={2}
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                  placeholder="e.g. Indresh Suresh"
                />
              </div>
              {inviteType === 'admin' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Position</label>
                  <input
                    required
                    value={invitePosition}
                    onChange={(e) => setInvitePosition(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                    placeholder="Enter position"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email address</label>
                <input
                  required
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                  placeholder="name@example.com"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Phone (optional)</label>
                <input
                  value={invitePhone}
                  onChange={(e) => setInvitePhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                  placeholder="+91 98765 43210"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setInviteOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={inviteBusy}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {inviteBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                  {inviteType === 'admin' ? 'Create Admin & Generate Key' : 'Send Invitation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Edit Account</h2>
                <p className="text-xs text-slate-500 mt-0.5">{editing.email}</p>
              </div>
              <button type="button" onClick={() => setEditing(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={submitEdit} className="p-5 space-y-4">
              {editError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {editError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full name</label>
                <input
                  required
                  minLength={2}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                />
              </div>
              {editing.type === 'admin' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Position</label>
                  <input
                    required
                    value={editPosition}
                    onChange={(e) => setEditPosition(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                    placeholder="Enter position"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                <input
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                />
              </div>
              {editing.type === 'resident' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Occupancy type</label>
                    <select
                      value={editOccupancy}
                      onChange={(e) => setEditOccupancy(e.target.value as 'Owner' | 'Tenant')}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                    >
                      <option value="Owner">Owner</option>
                      <option value="Tenant">Tenant</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Two-wheelers</label>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={editTwo}
                        onChange={(e) => setEditTwo(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Four-wheelers</label>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={editFour}
                        onChange={(e) => setEditFour(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                      />
                    </div>
                  </div>
                </>
              )}
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editBusy}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {editBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {generatedCreds && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Admin Credentials</h2>
              <button
                type="button"
                onClick={() => setGeneratedCreds(null)}
                className="text-slate-400 hover:text-slate-700"
                aria-label="Close credentials"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Share these credentials securely with <strong>{generatedCreds.name}</strong>
              {generatedCreds.position ? ` (${generatedCreds.position})` : ''} ({generatedCreds.email}).
              The Access Key is only shown once; generate a new key if it is lost.
            </p>
            <div className="space-y-3 rounded-xl bg-slate-50 border border-slate-200 p-4">
              <div className="space-y-1.5">
                <span className="text-slate-500 text-xs font-medium">Admin ID</span>
                <div className="flex items-center justify-between gap-2 rounded-lg bg-white border border-slate-200 px-3 py-2">
                  <span className="font-mono text-sm font-semibold text-slate-900 break-all">
                    {generatedCreds.admin_code}
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyValue('admin_code', generatedCreds.admin_code)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {copiedField === 'admin_code' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" /> Copy ID
                      </>
                    )}
                  </button>
                </div>
              </div>
              <div className="space-y-1.5">
                <span className="text-slate-500 text-xs font-medium">Access Key</span>
                <div className="flex items-center justify-between gap-2 rounded-lg bg-white border border-slate-200 px-3 py-2">
                  <span className="font-mono text-sm font-semibold text-blue-700 break-all">
                    {generatedCreds.access_key}
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyValue('access_key', generatedCreds.access_key)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {copiedField === 'access_key' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" /> Copy Key
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setGeneratedCreds(null)}
                className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-blue-700"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
