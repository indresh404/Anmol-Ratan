'use client';

import { useEffect, useState } from 'react';
import { UserPlus, Search, Power, KeyRound, CheckCircle2 } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { AdminAccount, ResidentAccount, RelationshipType } from '@/lib/super-admin/types';

export function AccountManagementClient() {
  const [tab, setTab] = useState<'admins' | 'residents'>('admins');
  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [residents, setResidents] = useState<ResidentAccount[]>([]);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');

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

  async function loadAccounts() {
    const res = await fetch('/api/super-admin/accounts');
    const data = await res.json();
    setAdmins(data.admins || []);
    setResidents(data.residents || []);
  }

  useEffect(() => {
    loadAccounts();
  }, []);

  async function handleCreateAdmin(e: React.FormEvent) {
    e.preventDefault();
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
    if (res.ok) {
      setAdminName('');
      setAdminEmail('');
      setAdminPhone('');
      setToast('Admin account created and activation invitation logged.');
      loadAccounts();
    }
  }

  async function handleCreateResident(e: React.FormEvent) {
    e.preventDefault();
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
    if (res.ok) {
      setResName('');
      setResEmail('');
      setResPhone('');
      setResFlat('');
      setToast('Resident account created and activation invitation logged.');
      loadAccounts();
    }
  }

  async function handleAction(type: 'admin' | 'resident', id: string, action: 'toggle' | 'reset_password') {
    const res = await fetch('/api/super-admin/accounts', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, id, action }),
    });
    const data = await res.json();
    if (res.ok) {
      setToast(data.message || 'Account updated.');
      loadAccounts();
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
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#2563EB] text-white text-sm font-medium rounded-lg hover:bg-blue-700 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" /> Create & Send Invite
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
                        {a.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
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
      ) : (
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
                placeholder="Flat (e.g. A-101)"
                value={resFlat}
                onChange={(e) => setResFlat(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
              <input
                type="text"
                required
                placeholder="Wing (A)"
                value={resWing}
                onChange={(e) => setResWing(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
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
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#2563EB] text-white text-sm font-medium rounded-lg hover:bg-blue-700 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" /> Create & Send Invite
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
                        {r.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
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
      )}
    </div>
  );
}
