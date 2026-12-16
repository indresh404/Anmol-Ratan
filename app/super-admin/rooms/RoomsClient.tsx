'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Home,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';

interface Room {
  id: string;
  wing: string;
  room_number: string;
  bhk: string;
}

const WINGS = ['A', 'B', 'C'] as const;
const BHK_OPTIONS = ['1 BHK', '2 BHK'] as const;

export function RoomsClient() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [wing, setWing] = useState<string>('A');
  const [roomNumber, setRoomNumber] = useState('');
  const [bhk, setBhk] = useState<string>('2 BHK');

  async function loadRooms() {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/super-admin/rooms', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to load rooms.');
        return;
      }
      setRooms(data.rooms || []);
    } catch {
      setError('Network error while loading rooms.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRooms();
  }, []);

  const grouped = useMemo(() => {
    const map = new Map<string, Room[]>();
    for (const room of rooms) {
      const list = map.get(room.wing) ?? [];
      list.push(room);
      map.set(room.wing, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [rooms]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setToast('');

    if (!/^[0-9]{3}$/.test(roomNumber)) {
      setError('Room number must be exactly 3 digits, for example 001, 104 or 702.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/super-admin/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ wing, room_number: roomNumber, bhk }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not save the room.');
        return;
      }
      setRoomNumber('');
      setToast(`Room ${data.room.wing}-${data.room.room_number} saved.`);
      await loadRooms();
    } catch {
      setError('Network error while saving the room.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(room: Room) {
    if (
      !window.confirm(
        `Delete room ${room.wing}-${room.room_number}? Any resident assignments will be removed. Rooms with payment history cannot be deleted.`
      )
    ) return;
    setError('');
    setToast('');
    setDeletingId(room.id);
    try {
      const res = await fetch(`/api/super-admin/rooms?id=${encodeURIComponent(room.id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not delete the room.');
        return;
      }
      setToast(`Room ${room.wing}-${room.room_number} deleted.`);
      await loadRooms();
    } catch {
      setError('Network error while deleting the room.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Rooms & Wings"
        description="Add the flats residents can select. Rooms saved here appear immediately in the resident onboarding flow."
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
            <CheckCircle2 className="w-4 h-4" /> {toast}
          </span>
          <button
            type="button"
            onClick={() => setToast('')}
            className="text-xs underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleAdd}
          className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 h-fit"
        >
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-[#DBEAFE] text-[#2563EB] flex items-center justify-center">
              <Plus className="w-4 h-4" />
            </span>
            <h3 className="text-sm font-semibold text-slate-900">Add Room</h3>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Wing</label>
              <select
                value={wing}
                onChange={(e) => setWing(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              >
                {WINGS.map((option) => (
                  <option key={option} value={option}>
                    Wing {option}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Room No.</label>
              <input
                type="text"
                required
                inputMode="numeric"
                maxLength={3}
                pattern="[0-9]{3}"
                title="Exactly 3 digits, for example 001, 104 or 702"
                value={roomNumber}
                onChange={(e) => setRoomNumber(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
                placeholder="104"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
            <select
              value={bhk}
              onChange={(e) => setBhk(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              {BHK_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>

          <p className="text-[11px] text-slate-500">
            Room numbers are exactly 3 digits (001, 104, 702). Saving an existing wing + room number
            updates its type instead of creating a duplicate.
          </p>

          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-medium rounded-lg cursor-pointer"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            {saving ? 'Saving...' : 'Save Room'}
          </button>
        </form>

        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-700">
              {rooms.length} room{rooms.length === 1 ? '' : 's'} configured
            </p>
            <button
              type="button"
              onClick={loadRooms}
              className="text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer"
            >
              Refresh
            </button>
          </div>

          {loading ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading rooms...
            </div>
          ) : rooms.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
              <Home className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              No rooms yet. Add the first room on the left.
            </div>
          ) : (
            grouped.map(([wingCode, wingRooms]) => (
              <div key={wingCode} className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
                  <Building2 className="w-3.5 h-3.5 text-slate-500" />
                  <span className="text-xs font-semibold text-slate-700 uppercase">
                    Wing {wingCode}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    ({wingRooms.length} room{wingRooms.length === 1 ? '' : 's'})
                  </span>
                </div>
                <table className="w-full text-left text-sm">
                  <thead className="text-[11px] text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-2 font-medium">Room</th>
                      <th className="px-4 py-2 font-medium">Type</th>
                      <th className="px-4 py-2 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {wingRooms.map((room) => (
                      <tr key={room.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-medium text-slate-900 tabular-nums">
                          {room.wing}-{room.room_number}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">{room.bhk}</td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDelete(room)}
                            disabled={deletingId === room.id}
                            className="inline-flex items-center gap-1 text-xs text-red-600 hover:text-red-700 disabled:opacity-50 cursor-pointer"
                          >
                            {deletingId === room.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
