'use client';

import { useEffect, useState } from 'react';
import { Plus, Search, History, Power } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { EmptyState } from '@/components/super-admin/EmptyState';
import { Wing, Floor, Flat, BhkCategory, OccupancyStatus } from '@/lib/super-admin/types';

export function FlatManagementClient() {
  const [tab, setTab] = useState<'flats' | 'wings' | 'floors'>('flats');
  const [wings, setWings] = useState<Wing[]>([]);
  const [floors, setFloors] = useState<Floor[]>([]);
  const [flats, setFlats] = useState<Flat[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [wingFilter, setWingFilter] = useState('ALL');
  const [occupancyFilter, setOccupancyFilter] = useState('ALL');
  const [selectedFlatHistory, setSelectedFlatHistory] = useState<Flat | null>(null);

  // Add Wing state
  const [wingName, setWingName] = useState('');
  const [wingCode, setWingCode] = useState('');
  const [wingFloors, setWingFloors] = useState(4);

  // Add Floor state
  const [floorWingId, setFloorWingId] = useState('');
  const [floorNumber, setFloorNumber] = useState(1);
  const [floorLabel, setFloorLabel] = useState('');

  // Add Flat state
  const [flatWingId, setFlatWingId] = useState('');
  const [flatFloorId, setFlatFloorId] = useState('');
  const [flatNumber, setFlatNumber] = useState('');
  const [bhkCategory, setBhkCategory] = useState<BhkCategory>('2BHK');
  const [occupancyStatus, setOccupancyStatus] = useState<OccupancyStatus>('VACANT');
  const [ownerName, setOwnerName] = useState('');
  const [twoWheeler, setTwoWheeler] = useState(1);
  const [fourWheeler, setFourWheeler] = useState(1);

  async function loadData() {
    setLoading(true);
    const res = await fetch('/api/super-admin/flats');
    const data = await res.json();
    setWings(data.wings || []);
    setFloors(data.floors || []);
    setFlats(data.flats || []);
    if (data.wings?.[0] && !floorWingId) setFloorWingId(data.wings[0].id);
    if (data.wings?.[0] && !flatWingId) setFlatWingId(data.wings[0].id);
    if (data.floors?.[0] && !flatFloorId) setFlatFloorId(data.floors[0].id);
    setLoading(false);
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleAddWing(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/super-admin/flats', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entity: 'wing', name: wingName, code: wingCode, totalFloors: Number(wingFloors) }),
    });
    if (res.ok) {
      setWingName('');
      setWingCode('');
      loadData();
    }
  }

  async function handleToggleWing(id: string) {
    await fetch('/api/super-admin/flats', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entity: 'wing_toggle', id }),
    });
    loadData();
  }

  async function handleAddFloor(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/super-admin/flats', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        entity: 'floor',
        wingId: floorWingId,
        floorNumber: Number(floorNumber),
        label: floorLabel || `${floorNumber} Floor`,
      }),
    });
    if (res.ok) {
      setFloorLabel('');
      loadData();
    }
  }

  async function handleAddFlat(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/super-admin/flats', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        entity: 'flat',
        wingId: flatWingId,
        floorId: flatFloorId,
        flatNumber,
        bhkCategory,
        occupancyStatus,
        ownerName: ownerName || null,
        tenantName: null,
        twoWheelerParking: Number(twoWheeler),
        fourWheelerParking: Number(fourWheeler),
      }),
    });
    if (res.ok) {
      setFlatNumber('');
      setOwnerName('');
      loadData();
    }
  }

  const filteredFlats = flats.filter((f) => {
    const matchesSearch =
      f.flatNumber.toLowerCase().includes(search.toLowerCase()) ||
      (f.ownerName || '').toLowerCase().includes(search.toLowerCase()) ||
      (f.tenantName || '').toLowerCase().includes(search.toLowerCase());
    const matchesWing = wingFilter === 'ALL' || f.wingId === wingFilter;
    const matchesOcc = occupancyFilter === 'ALL' || f.occupancyStatus === occupancyFilter;
    return matchesSearch && matchesWing && matchesOcc;
  });

  if (loading) {
    return <div className="h-64 bg-white rounded-xl border border-slate-200 animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Flat Management"
        description="Manage society wings, floors, flats, parking allocations, and historical occupancy records."
      />

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200">
        {[
          { key: 'flats', label: `Flats (${flats.length})` },
          { key: 'wings', label: `Wings (${wings.length})` },
          { key: 'floors', label: `Floors (${floors.length})` },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key as typeof tab)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
              tab === t.key
                ? 'border-[#2563EB] text-[#2563EB]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'wings' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleAddWing} className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 h-fit">
            <h3 className="text-sm font-semibold text-slate-900">Add New Wing</h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Wing Name</label>
              <input
                type="text"
                required
                placeholder="e.g., Wing C - Ruby"
                value={wingName}
                onChange={(e) => setWingName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Code</label>
                <input
                  type="text"
                  required
                  placeholder="C"
                  value={wingCode}
                  onChange={(e) => setWingCode(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Total Floors</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={wingFloors}
                  onChange={(e) => setWingFloors(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#2563EB] text-white text-sm font-medium rounded-lg hover:bg-blue-700 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Wing
            </button>
          </form>

          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Wing</th>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Floors</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {wings.map((w) => (
                  <tr key={w.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">{w.name}</td>
                    <td className="px-4 py-3 text-slate-600">{w.code}</td>
                    <td className="px-4 py-3 text-slate-600">{w.totalFloors}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={w.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleWing(w.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-[#2563EB] cursor-pointer"
                      >
                        <Power className="w-3.5 h-3.5" />
                        {w.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'floors' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleAddFloor} className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 h-fit">
            <h3 className="text-sm font-semibold text-slate-900">Add Floor to Wing</h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Wing</label>
              <select
                value={floorWingId}
                onChange={(e) => setFloorWingId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              >
                {wings.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Floor #</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={floorNumber}
                  onChange={(e) => setFloorNumber(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Label</label>
                <input
                  type="text"
                  required
                  placeholder="3rd Floor"
                  value={floorLabel}
                  onChange={(e) => setFloorLabel(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#2563EB] text-white text-sm font-medium rounded-lg hover:bg-blue-700 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Floor
            </button>
          </form>

          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Wing</th>
                  <th className="px-4 py-3">Floor Number</th>
                  <th className="px-4 py-3">Label</th>
                  <th className="px-4 py-3">Flats Count</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {floors.map((fl) => {
                  const wing = wings.find((w) => w.id === fl.wingId);
                  const count = flats.filter((f) => f.floorId === fl.id).length;
                  return (
                    <tr key={fl.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900">{wing?.name || fl.wingId}</td>
                      <td className="px-4 py-3 text-slate-600">{fl.floorNumber}</td>
                      <td className="px-4 py-3 text-slate-600">{fl.label}</td>
                      <td className="px-4 py-3 text-slate-600">{count} flats</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'flats' && (
        <div className="space-y-4">
          {/* Filters */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search flat number, owner, or tenant..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
            <select
              value={wingFilter}
              onChange={(e) => setWingFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              <option value="ALL">All Wings</option>
              {wings.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
            <select
              value={occupancyFilter}
              onChange={(e) => setOccupancyFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              <option value="ALL">All Occupancy</option>
              <option value="OWNER_OCCUPIED">Owner Occupied</option>
              <option value="TENANT_OCCUPIED">Tenant Occupied</option>
              <option value="VACANT">Vacant</option>
            </select>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={handleAddFlat} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 h-fit">
              <h3 className="text-sm font-semibold text-slate-900">Add New Flat</h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Wing</label>
                  <select
                    value={flatWingId}
                    onChange={(e) => setFlatWingId(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
                  >
                    {wings.map((w) => (
                      <option key={w.id} value={w.id}>{w.code}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Floor</label>
                  <select
                    value={flatFloorId}
                    onChange={(e) => setFlatFloorId(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
                  >
                    {floors.map((fl) => (
                      <option key={fl.id} value={fl.id}>{fl.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Flat Number</label>
                  <input
                    type="text"
                    required
                    placeholder="A-203"
                    value={flatNumber}
                    onChange={(e) => setFlatNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">BHK</label>
                  <select
                    value={bhkCategory}
                    onChange={(e) => setBhkCategory(e.target.value as BhkCategory)}
                    className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
                  >
                    <option value="1BHK">1BHK</option>
                    <option value="2BHK">2BHK</option>
                    <option value="3BHK">3BHK</option>
                    <option value="4BHK">4BHK</option>
                    <option value="PENTHOUSE">Penthouse</option>
                    <option value="SHOP">Shop</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Occupancy Status</label>
                <select
                  value={occupancyStatus}
                  onChange={(e) => setOccupancyStatus(e.target.value as OccupancyStatus)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
                >
                  <option value="VACANT">Vacant</option>
                  <option value="OWNER_OCCUPIED">Owner Occupied</option>
                  <option value="TENANT_OCCUPIED">Tenant Occupied</option>
                  <option value="UNDER_MAINTENANCE">Under Maintenance</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Owner Name</label>
                <input
                  type="text"
                  placeholder="Optional"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">2-Wheeler</label>
                  <input
                    type="number"
                    min={0}
                    value={twoWheeler}
                    onChange={(e) => setTwoWheeler(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">4-Wheeler</label>
                  <input
                    type="number"
                    min={0}
                    value={fourWheeler}
                    onChange={(e) => setFourWheeler(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#2563EB] text-white text-sm font-medium rounded-lg hover:bg-blue-700 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add Flat
              </button>
            </form>

            <div className="lg:col-span-2">
              {filteredFlats.length === 0 ? (
                <EmptyState title="No flats found" description="Try adjusting your search or filter criteria." />
              ) : (
                <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                      <tr>
                        <th className="px-4 py-3">Flat</th>
                        <th className="px-4 py-3">BHK</th>
                        <th className="px-4 py-3">Owner / Tenant</th>
                        <th className="px-4 py-3">Parking</th>
                        <th className="px-4 py-3">Occupancy</th>
                        <th className="px-4 py-3 text-right">History</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredFlats.map((f) => (
                        <tr key={f.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-semibold text-slate-900">{f.flatNumber}</td>
                          <td className="px-4 py-3 text-slate-600">{f.bhkCategory}</td>
                          <td className="px-4 py-3">
                            <p className="text-slate-900 font-medium">{f.ownerName || 'Unassigned'}</p>
                            {f.tenantName && <p className="text-xs text-slate-500">Tenant: {f.tenantName}</p>}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            2W: {f.twoWheelerParking} • 4W: {f.fourWheelerParking}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge status={f.occupancyStatus} />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedFlatHistory(f)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                            >
                              <History className="w-3.5 h-3.5" /> View
                            </button>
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
      )}

      {selectedFlatHistory && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900">
              Flat {selectedFlatHistory.flatNumber} — Ownership & Tenancy History
            </h3>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {selectedFlatHistory.history.map((h, i) => (
                <div key={i} className="p-3 rounded-lg bg-slate-50 border border-slate-100 text-xs">
                  <p className="font-medium text-slate-800">{h.event}</p>
                  <p className="text-slate-500 mt-0.5">{h.date} • {h.actor}</p>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setSelectedFlatHistory(null)}
              className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium rounded-lg cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
