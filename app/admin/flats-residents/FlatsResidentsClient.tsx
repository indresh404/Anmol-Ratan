'use client';

import { useEffect, useMemo, useState } from 'react';
import { Search, Eye, Edit3, X, Check, AlertCircle } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { Pagination } from '@/components/super-admin/Pagination';
import { EmptyState } from '@/components/super-admin/EmptyState';
import { formatINR } from '@/lib/super-admin/money';
import { FlatResidentRecord, WingCode } from '@/lib/admin/types';

export function FlatsResidentsClient() {
  const [flats, setFlats] = useState<FlatResidentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/admin/flats', { credentials: 'same-origin' })
      .then(async (r) => ({ ok: r.ok, status: r.status, data: await r.json() }))
      .then(({ ok, status, data }) => {
        if (!active) return;
        if (!ok) {
          setErrorMsg(
            status === 401
              ? 'Please sign in with an active Admin account at /admin/login.'
              : data.error || 'Failed to load flats.'
          );
          setFlats([]);
        } else if (data?.flats && Array.isArray(data.flats)) {
          setFlats(
            data.flats.map((f: Record<string, unknown>) => ({
              id: String(f.id),
              wing: f.wing as WingCode,
              floor: Number(f.floor || 1),
              flatNumber: String(f.flatNumber),
              bhkType: (f.bhkType as '1 BHK' | '2 BHK' | '3 BHK') || '2 BHK',
              occupancyStatus:
                (f.occupancyStatus as FlatResidentRecord['occupancyStatus']) || 'VACANT',
              ownerName: String(f.ownerName || 'Unassigned'),
              ownerPhone: String(f.ownerPhone || '—'),
              ownerEmail: String(f.ownerEmail || '—'),
              authorizedOccupants: [],
              twoWheelers: Number(f.twoWheelers || 0),
              fourWheelers: Number(f.fourWheelers || 0),
              parkingSlots: [],
              monthlyMaintenancePaise: 0,
              outstandingPaise: Number(f.outstandingPaise || 0),
              maintenanceStatus:
                (f.maintenanceStatus as FlatResidentRecord['maintenanceStatus']) || 'PAID',
              residentUserId: f.residentUserId ? String(f.residentUserId) : undefined,
            }))
          );
        }
      })
      .catch(() => {
        if (active) setErrorMsg('Failed to load flats.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  const [wing, setWing] = useState<'ALL' | WingCode>('ALL');
  const [floor, setFloor] = useState<'ALL' | number>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedFlat, setSelectedFlat] = useState<FlatResidentRecord | null>(null);
  const [editingFlat, setEditingFlat] = useState<FlatResidentRecord | null>(null);
  const [editPhone, setEditPhone] = useState('');
  const [editTenant, setEditTenant] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  const pageSize = 12;

  const filtered = useMemo(() => {
    return flats.filter((f) => {
      if (wing !== 'ALL' && f.wing !== wing) return false;
      if (floor !== 'ALL' && f.floor !== floor) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const match =
          f.flatNumber.toLowerCase().includes(q) ||
          f.ownerName.toLowerCase().includes(q) ||
          (f.tenantName && f.tenantName.toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    });
  }, [flats, wing, floor, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  function openEdit(flat: FlatResidentRecord) {
    setEditingFlat(flat);
    setEditPhone(flat.ownerPhone);
    setEditTenant(flat.tenantName || '');
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingFlat) return;
    const residentUserId = (editingFlat as FlatResidentRecord & { residentUserId?: string })
      .residentUserId;
    if (residentUserId) {
      await fetch('/api/admin/flats', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: residentUserId, phone: editPhone }),
      });
    }
    setFlats((prev) =>
      prev.map((f) =>
        f.id === editingFlat.id
          ? {
              ...f,
              ownerPhone: editPhone,
              tenantName: editTenant.trim() ? editTenant.trim() : undefined,
            }
          : f
      )
    );
    setSavedNotice(
      residentUserId
        ? `Updated contact info for ${editingFlat.flatNumber} in Supabase.`
        : `Updated local preview for ${editingFlat.flatNumber} (no linked user account).`
    );
    setEditingFlat(null);
    setTimeout(() => setSavedNotice(''), 3500);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Flats & Residents"
        description="Search any flat, check owner or tenant details, and see parking and dues"
      />

      {savedNotice && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
          <Check className="w-4 h-4 shrink-0" />
          {savedNotice}
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {errorMsg}
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
            {(['ALL', 'A', 'B', 'C'] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => {
                  setWing(w);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  wing === w ? 'bg-[#2563EB] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {w === 'ALL' ? 'All Wings' : `Wing ${w}`}
              </button>
            ))}
          </div>

          <select
            value={floor}
            onChange={(e) => {
              setFloor(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value));
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 bg-white"
          >
            <option value="ALL">All Floors (1–7)</option>
            {[1, 2, 3, 4, 5, 6, 7].map((fl) => (
              <option key={fl} value={fl}>
                Floor {fl}
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search flat, owner, or tenant..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-[#2563EB]"
          />
        </div>
      </div>

      {/* Directory Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <p className="p-6 text-sm text-slate-500">Loading flats from Supabase...</p>
        ) : paginated.length === 0 ? (
          <EmptyState
            title="No matching flats"
            description="Adjust your wing, floor, or search filter to view flats."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500 uppercase">
                  <th className="py-3 px-4">Flat</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Occupancy</th>
                  <th className="py-3 px-4">Owner / Resident</th>
                  <th className="py-3 px-4">Parking</th>
                  <th className="py-3 px-4 text-right">Outstanding</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {paginated.map((flat) => (
                  <tr key={flat.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-semibold text-slate-900">{flat.flatNumber}</td>
                    <td className="py-3 px-4 text-slate-600 text-xs">{flat.bhkType}</td>
                    <td className="py-3 px-4">
                      <StatusBadge status={flat.occupancyStatus} />
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900 text-xs">{flat.ownerName}</p>
                      {flat.tenantName && (
                        <p className="text-[11px] text-slate-500">Tenant: {flat.tenantName}</p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {flat.twoWheelers} TW · {flat.fourWheelers} FW
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-900">
                      {formatINR(flat.outstandingPaise)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={flat.maintenanceStatus} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSelectedFlat(flat)}
                          className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#2563EB] cursor-pointer"
                          title="View flat profile"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(flat)}
                          className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#2563EB] cursor-pointer"
                          title="Edit permitted resident info"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination
          page={page}
          totalPages={totalPages}
          onPageChange={setPage}
        />
      </div>

      {/* Flat Detail Modal */}
      {selectedFlat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">
                  Flat {selectedFlat.flatNumber} Profile
                </h3>
                <p className="text-xs text-slate-500">
                  Wing {selectedFlat.wing} · Floor {selectedFlat.floor} · {selectedFlat.bhkType}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFlat(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                <p className="font-semibold text-slate-700 uppercase tracking-wide">
                  Owner Information
                </p>
                <p className="text-sm font-semibold text-slate-900">{selectedFlat.ownerName}</p>
                <p className="text-slate-600">{selectedFlat.ownerPhone}</p>
                <p className="text-slate-600">{selectedFlat.ownerEmail}</p>
              </div>

              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                <p className="font-semibold text-slate-700 uppercase tracking-wide">
                  Occupancy & Parking
                </p>
                <StatusBadge status={selectedFlat.occupancyStatus} />
                {selectedFlat.tenantName && (
                  <p className="text-slate-700 mt-1">
                    Tenant: <span className="font-medium">{selectedFlat.tenantName}</span> (
                    {selectedFlat.tenantPhone})
                  </p>
                )}
                <p className="text-slate-600">
                  Parking Slots:{' '}
                  {selectedFlat.parkingSlots.length > 0
                    ? selectedFlat.parkingSlots.join(', ')
                    : 'None allocated'}
                </p>
              </div>
            </div>

            <div className="p-4 rounded-lg border border-slate-200">
              <p className="text-xs text-slate-500">Outstanding Balance</p>
              <p className="text-lg font-semibold text-red-600">
                {formatINR(selectedFlat.outstandingPaise)}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Edit Permitted Info Modal */}
      {editingFlat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                Edit Permitted Info · {editingFlat.flatNumber}
              </h3>
              <button
                type="button"
                onClick={() => setEditingFlat(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Admins can update permitted contact details. Structural flat attributes and
              maintenance rules are managed by Super Admin.
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Owner Contact Number
                </label>
                <input
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tenant Name (if occupied by tenant)
                </label>
                <input
                  type="text"
                  value={editTenant}
                  onChange={(e) => setEditTenant(e.target.value)}
                  placeholder="Leave blank if owner-occupied"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingFlat(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-medium hover:bg-blue-700 cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
