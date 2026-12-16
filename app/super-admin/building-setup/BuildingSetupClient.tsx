'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Check, CheckCircle2, Loader2, Plus, Save, X } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { formatINR } from '@/lib/super-admin/money';

interface Room {
  id: string;
  wing: string;
  room_number: string;
  bhk: string;
  monthly_fee_paise: number;
}

interface Member {
  id: string;
  name: string;
  email: string;
  phone: string;
  active: boolean;
  roomId: string;
  roomLabel: string;
  occupancyType: string;
  monthlyFeePaise: number;
}

interface PendingApproval {
  id: string;
  userId: string;
  name: string;
  email: string;
  phone: string;
  roomLabel: string;
  occupancyType: string;
  requestedAt: string;
}

export function BuildingSetupClient() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<PendingApproval[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingMember, setSavingMember] = useState(false);
  const [savingRoom, setSavingRoom] = useState<string | null>(null);
  const [decidingApproval, setDecidingApproval] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [roomId, setRoomId] = useState('');
  const [occupancyType, setOccupancyType] = useState<'Owner' | 'Rent'>('Owner');
  const [fees, setFees] = useState<Record<string, string>>({});

  async function fetchData() {
    const [response, approvalsResponse] = await Promise.all([
      fetch('/api/super-admin/building-setup', { cache: 'no-store' }),
      fetch('/api/super-admin/resident-approvals', { cache: 'no-store' }),
    ]);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not load society members.');
    const approvalsData = approvalsResponse.ok ? await approvalsResponse.json() : { approvals: [] };
    return {
      rooms: data.rooms as Room[],
      members: data.members as Member[],
      approvals: (approvalsData.approvals || []) as PendingApproval[],
    };
  }

  const applyData = useCallback(
    (data: { rooms: Room[]; members: Member[]; approvals: PendingApproval[] }) => {
      setRooms(data.rooms || []);
      setMembers(data.members || []);
      setPendingApprovals(data.approvals || []);
      setFees(
        Object.fromEntries(
          (data.rooms || []).map((room) => [room.id, String(Number(room.monthly_fee_paise) / 100)])
        )
      );
    },
    []
  );

  async function loadData() {
    setLoading(true);
    setError('');
    try {
      applyData(await fetchData());
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Network error while loading members.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetchData()
      .then((data) => {
        if (active) applyData(data);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Network error while loading members.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applyData]);

  async function addMember(event: React.FormEvent) {
    event.preventDefault();
    setSavingMember(true);
    setError('');
    setToast('');
    try {
      const response = await fetch('/api/super-admin/building-setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, phone, roomId: roomId || rooms[0]?.id, occupancyType }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not add member.');
      setToast(data.invitationSent ? `Resident invitation sent to ${email}.` : 'Resident allotted successfully.');
      setName('');
      setEmail('');
      setPhone('');
      await loadData();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Network error while adding member.');
    } finally {
      setSavingMember(false);
    }
  }

  async function decideApproval(approval: PendingApproval, action: 'approve' | 'reject') {
    if (decidingApproval) return;
    setDecidingApproval(approval.id);
    setError('');
    setToast('');
    try {
      const response = await fetch('/api/super-admin/resident-approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: approval.id, action }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not process this request.');
      setToast(
        action === 'approve'
          ? `${approval.name || approval.email} approved for room ${approval.roomLabel}.`
          : `${approval.name || approval.email}'s room request was rejected.`
      );
      await loadData();
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : 'Network error while processing approval.'
      );
    } finally {
      setDecidingApproval(null);
    }
  }

  async function saveFee(room: Room) {
    const monthlyFeeRupees = Number(fees[room.id]);
    if (!Number.isFinite(monthlyFeeRupees) || monthlyFeeRupees < 0) {
      setError('Monthly fee must be a non-negative amount.');
      return;
    }
    setSavingRoom(room.id);
    setError('');
    setToast('');
    try {
      const response = await fetch('/api/super-admin/building-setup', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: room.id, monthlyFeeRupees }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not update monthly fee.');
      setToast(`Monthly fee updated for ${room.wing}-${room.room_number}.`);
      await loadData();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Network error while saving fee.');
    } finally {
      setSavingRoom(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Society Members & Fees"
        description="Invite residents, assign their room, and maintain the monthly maintenance fee per room."
      />

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" /> {error}
        </div>
      )}
      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {toast}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form onSubmit={addMember} className="h-fit space-y-3 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2">
            <Plus className="h-4 w-4 text-blue-600" />
            <h2 className="text-sm font-semibold text-slate-900">Invite & Allot Member</h2>
          </div>
          <input required minLength={2} value={name} onChange={(event) => setName(event.target.value)} placeholder="Full name" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900" />
          <input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email address" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900" />
          <input required minLength={7} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="Phone number" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900" />
          <select required value={roomId || rooms[0]?.id || ''} onChange={(event) => setRoomId(event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900">
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>{room.wing}-{room.room_number} · {room.bhk}</option>
            ))}
          </select>
          <select value={occupancyType} onChange={(event) => setOccupancyType(event.target.value as 'Owner' | 'Rent')} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900">
            <option value="Owner">Owner</option>
            <option value="Rent">Tenant</option>
          </select>
          <p className="text-xs text-slate-500">A new resident receives a Supabase invitation email. Existing resident accounts are allotted immediately.</p>
          <button disabled={savingMember || rooms.length === 0} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
            {savingMember ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            {savingMember ? 'Saving...' : 'Invite & Allot'}
          </button>
        </form>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-2">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">Allotted Members ({members.length})</h2>
          </div>
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading member data...</div>
          ) : members.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No residents have been allotted yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr><th className="px-4 py-3">Member</th><th className="px-4 py-3">Room</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Status</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {members.map((member) => (
                    <tr key={member.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{member.name || '—'}</p>
                        <p className="text-xs text-slate-500">{member.email} · {member.phone}</p>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800">{member.roomLabel}</td>
                      <td className="px-4 py-3 text-slate-600">{member.occupancyType}</td>
                      <td className="px-4 py-3"><StatusBadge status={member.active ? 'ACTIVE' : 'INACTIVE'} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section className="overflow-hidden rounded-xl border border-amber-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-100 bg-amber-50 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Pending Resident Approvals ({pendingApprovals.length})
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Approving maps only the room requested here to that resident. Until then the room
              stays unassigned.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading approval requests...</div>
        ) : pendingApprovals.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No resident registrations are waiting for approval.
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
                {pendingApprovals.map((approval) => (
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
                          Approve &amp; Map Room
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">Room Fees ({rooms.length})</h2>
          <p className="mt-1 text-xs text-slate-500">The fee is saved in paise and used as the bill amount for new payment records.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">Room</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Current Monthly Fee</th><th className="px-4 py-3">New Fee (₹)</th><th className="px-4 py-3"></th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rooms.map((room) => (
                <tr key={room.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{room.wing}-{room.room_number}</td>
                  <td className="px-4 py-3 text-slate-600">{room.bhk}</td>
                  <td className="px-4 py-3 text-slate-700">{formatINR(Number(room.monthly_fee_paise))}</td>
                  <td className="px-4 py-3">
                    <input type="number" min={0} step="0.01" value={fees[room.id] ?? ''} onChange={(event) => setFees((current) => ({ ...current, [room.id]: event.target.value }))} className="w-32 rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900" />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={() => saveFee(room)} disabled={savingRoom === room.id} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                      {savingRoom === room.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
