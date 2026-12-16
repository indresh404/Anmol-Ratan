'use client';

import { useCallback, useEffect, useState } from 'react';
import { UserPlus, Search, Power, KeyRound, CheckCircle2, Check, X, Loader2, AlertCircle } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { AdminAccount, ResidentAccount, RelationshipType } from '@/lib/super-admin/types';

export function AccountManagementClient() {
  const [tab, setTab] = useState<'admins' | 'residents' | 'requests'>('admins');
  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [residents, setResidents] = useState<ResidentAccount[]>([]);
  const [approvals, setApprovals] = useState<Array<{
    id: string;
    name: string;
    email: string;
    phone: string;
    roomLabel: string;
    occupancyType: string;
    requestedAt: string;
  }>>([]);
  const [decidingApproval, setDecidingApproval] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const [savingAccount, setSavingAccount] = useState(false);

  // Admin form
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [designation, setDesignation] = useState('Society Manager');

  // Resident form
  const [resName, setResName] = useState('');
  const [resEmail, setResEmail] = useState('');
  const [resPhone, setResPhone] = useState('');
  const [resFlat, setResFlat] = useState('');
  const [resWing, setResWing] = useState('A');
  const [relationship, setRelationship] = useState<RelationshipType>('OWNER');

  const loadAccounts = useCallback(async () => {
    const res = await fetch('/api/super-admin/accounts');
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not load accounts.');
    setAdmins(data.admins || []);
    setResidents(data.residents || []);
  }, []);

  const loadApprovals = useCallback(async () => {
    const res = await fetch('/api/super-admin/resident-approvals', { cache: 'no-store' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not load resident requests.');
    setApprovals(data.approvals || []);
  }, []);

  useEffect(() => {
    Promise.all([loadAccounts(), loadApprovals()]).catch((loadError: unknown) => {
      setError(loadError instanceof Error ? loadError.message : 'Could not load account data.');
    });
  }, [loadAccounts, loadApprovals]);

  async function decideApproval(
    approval: { id: string; name: string; email: string; roomLabel: string },
    action: 'approve' | 'reject'
  ) {
    if (decidingApproval) return;
    setDecidingApproval(approval.id);
    setError('');
    try {
      const res = await fetch('/api/super-admin/resident-approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: approval.id, action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not process the resident request.');
      setToast(
        action === 'approve'
          ? `${approval.name || approval.email} approved for room ${approval.roomLabel}.`
          : `${approval.name || approval.email}'s room request was rejected.`
      );
      await loadApprovals();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not process the resident request.');
    } finally {
      setDecidingApproval(null);
    }
  }

  async function handleCreateAdmin(e: React.FormEvent) {
    e.preventDefault();
    setSavingAccount(true);
    setError('');
    setToast('');
    try {
      const res = await fetch('/api/super-admin/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'admin',
          name: adminName,
          email: adminEmail,
          phone: adminPhone,
          designation,
          permissions: ['BILLING_MANAGE', 'PAYMENTS_VERIFY', 'REPORTS_VIEW'],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create admin account.');
      setAdminName('');
      setAdminEmail('');
      setAdminPhone('');
      setToast('Admin account created and invitation email sent.');
      await loadAccounts();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Could not create admin account.');
    } finally {
      setSavingAccount(false);
    }
  }

  async function handleCreateResident(e: React.FormEvent) {
    e.preventDefault();
    setSavingAccount(true);
    setError('');
    setToast('');
    try {
      const res = await fetch('/api/super-admin/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'resident',
          name: resName,
          email: resEmail,
          phone: resPhone,
          flatNumber: resFlat,
          wingCode: resWing,
          relationship,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not invite resident.');
      setResName('');
      setResEmail('');
      setResPhone('');
      setResFlat('');
      setToast('Resident invitation sent. Their room request will appear after profile setup.');
      await loadAccounts();
      await loadApprovals();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Could not invite resident.');
    } finally {
      setSavingAccount(false);
    }
  }

  async function handleAction(type: 'admin' | 'resident', id: string, action: 'toggle' | 'reset_password') {
    setError('');
    try {
      const res = await fetch('/api/super-admin/accounts', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, id, action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update account.');
      setToast(data.message || 'Account updated.');
      await loadAccounts();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Could not update account.');
    }
  }

  const filteredAdmins = admins.filter(
    (a) =>
      a.name.toLowerCase().includes(search.toLowerCase()) ||
      a.email.toLowerCase().includes(search.toLowerCase())
  );

  const filteredResidents = residents.filter(
    (r) =>
      r.name.toLowerCase().includes(search.toLowerCase()) ||
      r.flatNumber.toLowerCase().includes(search.toLowerCase()) ||
      r.email.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Account Management"
        description="Provision Society Admin and Resident accounts, manage status, and trigger secure password resets."
      />

      {toast && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> {toast}
          </span>
          <button type="button" onClick={() => setToast('')} className="text-xs underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}
      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-2">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('admins')}
            className={`px-4 py-2 text-sm font-medium rounded-lg cursor-pointer ${
              tab === 'admins' ? 'bg-[#2563EB] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Admin Management ({admins.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('residents')}
            className={`px-4 py-2 text-sm font-medium rounded-lg cursor-pointer ${
              tab === 'residents' ? 'bg-[#2563EB] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Resident Management ({residents.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('requests')}
            className={`px-4 py-2 text-sm font-medium rounded-lg cursor-pointer ${
              tab === 'requests' ? 'bg-[#2563EB] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Resident Requests ({approvals.length})
          </button>
        </div>

        <div className="relative w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search name, email, flat..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 bg-white"
          />
        </div>
      </div>

      {tab === 'admins' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleCreateAdmin} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 h-fit">
            <h3 className="text-sm font-semibold text-slate-900">Invite Society Admin</h3>
            <input
              type="text"
              required
              placeholder="Full Name"
              value={adminName}
              onChange={(e) => setAdminName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
            />
            <input
              type="email"
              required
              placeholder="Email Address"
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
            />
            <input
              type="text"
              required
              placeholder="Phone (+91 ...)"
              value={adminPhone}
              onChange={(e) => setAdminPhone(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
            />
            <input
              type="text"
              required
              placeholder="Designation"
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
            />
            <button
              type="submit"
              disabled={savingAccount}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#2563EB] text-white text-sm font-medium rounded-lg hover:bg-blue-700 cursor-pointer"
            >
              {savingAccount ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
              {savingAccount ? 'Sending invite...' : 'Create & Send Invite'}
            </button>
          </form>

          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Admin</th>
                  <th className="px-4 py-3">Designation</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAdmins.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{a.name}</p>
                      <p className="text-xs text-slate-500">{a.email} • {a.phone}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{a.designation}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={a.status} />
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => handleAction('admin', a.id, 'toggle')}
                        className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-[#2563EB] cursor-pointer"
                      >
                        <Power className="w-3.5 h-3.5" />
                        {a.status === 'INACTIVE' ? 'Activate' : 'Deactivate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAction('admin', a.id, 'reset_password')}
                        className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-[#2563EB] cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" /> Reset
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'residents' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleCreateResident} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 h-fit">
            <h3 className="text-sm font-semibold text-slate-900">Invite Resident</h3>
            <input
              type="text"
              required
              placeholder="Full Name"
              value={resName}
              onChange={(e) => setResName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
            />
            <input
              type="email"
              required
              placeholder="Email Address"
              value={resEmail}
              onChange={(e) => setResEmail(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
            />
            <input
              type="text"
              required
              placeholder="Phone (+91 ...)"
              value={resPhone}
              onChange={(e) => setResPhone(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Room number (e.g. 101)"
                value={resFlat}
                onChange={(e) => setResFlat(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
              <select
                required
                value={resWing}
                onChange={(e) => setResWing(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              >
                <option value="A">Wing A</option>
                <option value="B">Wing B</option>
                <option value="C">Wing C</option>
              </select>
            </div>
            <select
              value={relationship}
              onChange={(e) => setRelationship(e.target.value as RelationshipType)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              <option value="OWNER">Owner</option>
              <option value="TENANT">Tenant</option>
              <option value="AUTHORIZED_OCCUPANT">Authorized Occupant</option>
            </select>
            <button
              type="submit"
              disabled={savingAccount}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#2563EB] text-white text-sm font-medium rounded-lg hover:bg-blue-700 cursor-pointer"
            >
              {savingAccount ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
              {savingAccount ? 'Sending invite...' : 'Create & Send Invite'}
            </button>
          </form>

          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Resident</th>
                  <th className="px-4 py-3">Flat / Wing</th>
                  <th className="px-4 py-3">Relationship</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredResidents.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{r.name}</p>
                      <p className="text-xs text-slate-500">{r.email}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700 font-medium">
                      {r.flatNumber} (Wing {r.wingCode})
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{r.relationship.replace(/_/g, ' ')}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => handleAction('resident', r.id, 'toggle')}
                        className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-[#2563EB] cursor-pointer"
                      >
                        <Power className="w-3.5 h-3.5" />
                        {r.status === 'INACTIVE' ? 'Activate' : 'Deactivate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAction('resident', r.id, 'reset_password')}
                        className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-[#2563EB] cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" /> Reset
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Pending Resident Requests ({approvals.length})
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Approve or reject room requests submitted by residents.
            </p>
          </div>
          {approvals.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No resident requests are waiting for approval.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Resident</th>
                    <th className="px-4 py-3">Requested Room</th>
                    <th className="px-4 py-3">Occupancy</th>
                    <th className="px-4 py-3 text-right">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {approvals.map((approval) => (
                    <tr key={approval.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{approval.name || '—'}</p>
                        <p className="text-xs text-slate-500">
                          {approval.email}
                          {approval.phone ? ` · ${approval.phone}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800">{approval.roomLabel}</td>
                      <td className="px-4 py-3 text-slate-600">
                        {approval.occupancyType === 'Rent' ? 'Tenant' : 'Owner'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => decideApproval(approval, 'reject')}
                            disabled={decidingApproval === approval.id}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                          >
                            <X className="h-3.5 w-3.5" /> Reject
                          </button>
                          <button
                            type="button"
                            onClick={() => decideApproval(approval, 'approve')}
                            disabled={decidingApproval === approval.id}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            {decidingApproval === approval.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            )}
                            Approve & Map Room
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
