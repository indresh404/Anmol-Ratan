'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Edit3,
  Home,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';

interface Occupant {
  assignment_id: number;
  resident_id: string;
  resident_name: string;
  occupancy_type: 'Owner' | 'Tenant';
}

interface Flat {
  flat_id: number;
  wing: string;
  room_no: string;
  bhk: number;
  created_at: string;
  occupants: Occupant[];
}

export function RoomsClient() {
  const [flats, setFlats] = useState<Flat[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingFlat, setEditingFlat] = useState<Flat | null>(null);
  const [wing, setWing] = useState('A');
  const [roomNo, setRoomNo] = useState('');
  const [bhk, setBhk] = useState(2);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [deleting, setDeleting] = useState<Flat | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/super-admin/flats', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to load flats.');
      setFlats((json.flats ?? []) as Flat[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load flats.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const wings = useMemo(() => Array.from(new Set(flats.map((f) => f.wing))).sort(), [flats]);
  const occupiedCount = flats.filter((f) => f.occupants.length > 0).length;

  function openCreate() {
    setEditingFlat(null);
    setWing(wings[0] ?? 'A');
    setRoomNo('');
    setBhk(2);
    setFormError('');
    setModalOpen(true);
  }

  function openEdit(flat: Flat) {
    setEditingFlat(flat);
    setWing(flat.wing);
    setRoomNo(flat.room_no);
    setBhk(flat.bhk);
    setFormError('');
    setModalOpen(true);
  }

  async function submitFlat(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const res = await fetch('/api/super-admin/flats', {
        method: editingFlat ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          editingFlat
            ? { flat_id: editingFlat.flat_id, wing, room_no: roomNo, bhk }
            : { wing, room_numbers: roomNo, bhk }
        ),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Could not save flat.');
      setModalOpen(false);
      setNotice(
        editingFlat
          ? 'Flat updated successfully.'
          : `${json.count ?? 1} flat(s) added successfully.`
      );
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save flat.');
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    setError('');
    try {
      const res = await fetch('/api/super-admin/flats', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ flat_id: deleting.flat_id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Could not delete flat.');
      setNotice(`Flat ${deleting.wing}-${deleting.room_no} deleted.`);
      setDeleting(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete flat.');
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Flats & Wings"
        description="Configure every flat in the building before residents request an assignment."
        actions={
          <>
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#2563EB] text-sm font-medium text-white hover:bg-blue-700"
            >
              <Plus className="w-4 h-4" /> Add Flat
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

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-blue-50 text-[#2563EB] flex items-center justify-center">
            <Home className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Total Flats</p>
            <p className="text-xl font-semibold text-slate-900">{flats.length}</p>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Flats with Approved Residents</p>
            <p className="text-xl font-semibold text-slate-900">{occupiedCount}</p>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Wings</p>
            <p className="text-xl font-semibold text-slate-900">{wings.length}</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {loading && flats.length === 0 ? (
          <div className="p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading flats...
          </div>
        ) : flats.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
              <Home className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">No flats configured</h3>
            <p className="text-xs text-slate-500 mt-1">Add your first flat to begin assigning residents.</p>
            <button
              type="button"
              onClick={openCreate}
              className="mt-4 inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#2563EB] text-sm font-medium text-white hover:bg-blue-700"
            >
              <Plus className="w-4 h-4" /> Add Flat
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="text-left font-medium px-5 py-3">Flat</th>
                  <th className="text-left font-medium px-4 py-3">Wing</th>
                  <th className="text-left font-medium px-4 py-3">Room No.</th>
                  <th className="text-left font-medium px-4 py-3">BHK</th>
                  <th className="text-left font-medium px-4 py-3">Current Approved Residents</th>
                  <th className="text-right font-medium px-5 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {flats.map((flat) => (
                  <tr key={flat.flat_id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5 font-medium text-slate-900">
                      {flat.wing}-{flat.room_no}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{flat.wing}</td>
                    <td className="px-4 py-3.5 text-slate-600">{flat.room_no}</td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex px-2 py-0.5 rounded-md bg-slate-100 text-xs font-medium text-slate-700">
                        {flat.bhk} BHK
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      {flat.occupants.length === 0 ? (
                        <span className="text-xs text-slate-400">Vacant — no approved assignment</span>
                      ) : (
                        <div className="space-y-1">
                          {flat.occupants.map((o) => (
                            <p key={o.assignment_id} className="text-xs text-slate-700">
                              <span className="font-medium">{o.resident_name}</span>{' '}
                              <span className="text-slate-400">· {o.occupancy_type}</span>
                            </p>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(flat)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          disabled={flat.occupants.length > 0}
                          title={
                            flat.occupants.length > 0
                              ? 'Assigned flats cannot be deleted'
                              : 'Delete flat'
                          }
                          onClick={() => setDeleting(flat)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-red-200 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-sm">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {editingFlat ? 'Edit Flat' : 'Add Flat'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={submitFlat} className="p-5 space-y-4">
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {formError}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Wing</label>
                  <input
                    required
                    maxLength={10}
                    value={wing}
                    onChange={(e) => setWing(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm uppercase outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                    placeholder="A"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {editingFlat ? 'Room number' : 'Flat / Room numbers (comma or newline separated)'}
                  </label>
                  {editingFlat ? (
                    <input
                      required
                      maxLength={20}
                      value={roomNo}
                      onChange={(e) => setRoomNo(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                      placeholder="101"
                    />
                  ) : (
                    <textarea
                      required
                      rows={3}
                      value={roomNo}
                      onChange={(e) => setRoomNo(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                      placeholder="101, 102, 103, 104"
                    />
                  )}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">BHK</label>
                <select
                  value={bhk}
                  onChange={(e) => setBhk(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n} BHK
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  {editingFlat ? 'Save Changes' : 'Add Flat'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-sm p-5">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Delete flat {deleting.wing}-{deleting.room_no}?
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Flats linked to assignments or bills cannot be deleted. This action cannot be undone.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setDeleting(null)}
                disabled={deleteBusy}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmDelete()}
                disabled={deleteBusy}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deleteBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                Delete Flat
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
