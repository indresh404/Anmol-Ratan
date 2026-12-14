'use client';

import { useEffect, useState } from 'react';
import { Plus, Search, History, Power, Download, Printer } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { EmptyState } from '@/components/super-admin/EmptyState';
import { Wing, Floor, Flat, BhkCategory, OccupancyStatus } from '@/lib/super-admin/types';

export function FlatManagementClient() {
  const [tab, setTab] = useState<'flats' | 'wings'>('flats');
  const [selectedWingTab, setSelectedWingTab] = useState<string>('W-A');
  const [wings, setWings] = useState<Wing[]>([]);
  const [floors, setFloors] = useState<Floor[]>([]);
  const [flats, setFlats] = useState<Flat[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [wingFilter, setWingFilter] = useState('ALL');
  const [floorFilter, setFloorFilter] = useState('ALL');
  const [maintenanceFilter, setMaintenanceFilter] = useState('ALL');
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
  const [editingAmounts, setEditingAmounts] = useState<Record<string, number>>({});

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

  async function handleSaveAmount(flatId: string, amountRupees: number) {
    await fetch('/api/super-admin/flats', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entity: 'flat_amount', id: flatId, amountRupees }),
    });
    loadData();
  }

  const currentMonthIdx = new Date().getMonth();
  const filteredFlats = flats.filter((f) => {
    const matchesSearch =
      f.flatNumber.toLowerCase().includes(search.toLowerCase()) ||
      (f.ownerName || '').toLowerCase().includes(search.toLowerCase()) ||
      (f.tenantName || '').toLowerCase().includes(search.toLowerCase());
    const matchesWing = wingFilter === 'ALL' || f.wingId === wingFilter;
    const matchesFloor = floorFilter === 'ALL' || f.floorId === floorFilter;
    const isPaidCurrent = Boolean(f.yearlyPayments?.[currentMonthIdx]);
    const matchesMaintenance =
      maintenanceFilter === 'ALL' ||
      (maintenanceFilter === 'PENDING' && !isPaidCurrent) ||
      (maintenanceFilter === 'COMPLETE' && isPaidCurrent);
    return matchesSearch && matchesWing && matchesFloor && matchesMaintenance;
  });

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function exportToExcel(targetFlats: Flat[], filenamePrefix: string) {
    const headers = ['Wing', 'Room No', 'Name', 'BHK', 'Owner/Rent', 'Monthly Amount (INR)', 'Total Paid (INR)', 'Total Remaining (INR)', ...MONTHS];
    const rows = targetFlats.map((f) => {
      const wing = wings.find((w) => w.id === f.wingId)?.code || f.wingId;
      const name = f.tenantName || f.ownerName || 'Vacant';
      const ownerRent =
        f.occupancyStatus === 'TENANT_OCCUPIED'
          ? 'Rent'
          : f.occupancyStatus === 'OWNER_OCCUPIED'
            ? 'Owner'
            : 'Vacant';
      const amt = Math.round((f.monthlyMaintenancePaise ?? 280000) / 100);
      const paidMonths = (f.yearlyPayments || []).filter(Boolean).length;
      const totalPaid = paidMonths * amt;
      const totalRemaining = (12 - paidMonths) * amt;
      const months = MONTHS.map((_, idx) => (f.yearlyPayments?.[idx] ? 'Yes' : 'No'));
      return [wing, f.flatNumber, `"${name}"`, f.bhkCategory, ownerRent, amt, totalPaid, totalRemaining, ...months].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportToPdf(targetFlats: Flat[], title: string) {
    const win = window.open('', '_blank', 'width=1000,height=700');
    if (!win) return;
    const rowsHtml = targetFlats
      .map((f) => {
        const wing = wings.find((w) => w.id === f.wingId)?.code || f.wingId;
        const name = f.tenantName || f.ownerName || 'Vacant';
        const ownerRent =
          f.occupancyStatus === 'TENANT_OCCUPIED'
            ? 'Rent'
            : f.occupancyStatus === 'OWNER_OCCUPIED'
              ? 'Owner'
              : 'Vacant';
        const amt = Math.round((f.monthlyMaintenancePaise ?? 280000) / 100);
        const paidMonths = (f.yearlyPayments || []).filter(Boolean).length;
        const totalPaid = paidMonths * amt;
        const totalRemaining = (12 - paidMonths) * amt;
        const months = MONTHS.map(
          (_, idx) => `<td style="text-align:center;border:1px solid #cbd5e1;padding:4px;">${f.yearlyPayments?.[idx] ? 'Yes' : 'No'}</td>`
        ).join('');
        return `<tr>
          <td style="border:1px solid #cbd5e1;padding:4px;">${wing}</td>
          <td style="border:1px solid #cbd5e1;padding:4px;">${f.flatNumber}</td>
          <td style="border:1px solid #cbd5e1;padding:4px;">${name}</td>
          <td style="border:1px solid #cbd5e1;padding:4px;">${f.bhkCategory}</td>
          <td style="border:1px solid #cbd5e1;padding:4px;">${ownerRent}</td>
          <td style="border:1px solid #cbd5e1;padding:4px;">₹${amt}</td>
          <td style="border:1px solid #cbd5e1;padding:4px;">₹${totalPaid}</td>
          <td style="border:1px solid #cbd5e1;padding:4px;">₹${totalRemaining}</td>
          ${months}
        </tr>`;
      })
      .join('');
    win.document.write(`
      <html><head><title>${title}</title></head><body style="font-family:sans-serif;padding:20px;">
        <h2>${title}</h2>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead><tr style="background:#f1f5f9;">
            <th style="border:1px solid #cbd5e1;padding:6px;">Wing</th>
            <th style="border:1px solid #cbd5e1;padding:6px;">Room</th>
            <th style="border:1px solid #cbd5e1;padding:6px;">Name</th>
            <th style="border:1px solid #cbd5e1;padding:6px;">BHK</th>
            <th style="border:1px solid #cbd5e1;padding:6px;">Owner/Rent</th>
            <th style="border:1px solid #cbd5e1;padding:6px;">Amount</th>
            <th style="border:1px solid #cbd5e1;padding:6px;">Paid</th>
            <th style="border:1px solid #cbd5e1;padding:6px;">Remaining</th>
            ${MONTHS.map((m) => `<th style="border:1px solid #cbd5e1;padding:6px;">${m}</th>`).join('')}
          </tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </body></html>
    `);
    win.document.close();
    win.print();
  }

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
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            {wings.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => setSelectedWingTab(w.id)}
                className={`px-5 py-2.5 rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                  selectedWingTab === w.id
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Wing {w.code}
              </button>
            ))}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Wing</th>
                  <th className="px-4 py-3">Room No</th>
                  <th className="px-4 py-3">Member Name</th>
                  <th className="px-4 py-3">BHK</th>
                  <th className="px-4 py-3">Owner / Rent</th>
                  <th className="px-4 py-3 text-right">Monthly Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {flats
                  .filter((f) => f.wingId === selectedWingTab)
                  .map((f) => {
                    const wing = wings.find((w) => w.id === f.wingId);
                    const memberName = f.tenantName || f.ownerName || 'Vacant';
                    const ownerOrRent =
                      f.occupancyStatus === 'TENANT_OCCUPIED'
                        ? 'Rent'
                        : f.occupancyStatus === 'OWNER_OCCUPIED'
                          ? 'Owner'
                          : 'Vacant';
                    return (
                      <tr key={f.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-medium text-slate-900">{wing?.code || f.wingId}</td>
                        <td className="px-4 py-3 font-semibold text-slate-900">{f.flatNumber}</td>
                        <td className="px-4 py-3 text-slate-700">{memberName}</td>
                        <td className="px-4 py-3 text-slate-600">{f.bhkCategory}</td>
                        <td className="px-4 py-3 text-xs font-medium text-slate-700">{ownerOrRent}</td>
                        <td className="px-4 py-3 text-right font-semibold text-[#2563EB]">
                          ₹{Math.round((f.monthlyMaintenancePaise ?? 280000) / 100)}
                        </td>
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
              <option value="ALL">All Wings (A, B, C)</option>
              {wings.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
            <select
              value={floorFilter}
              onChange={(e) => setFloorFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              <option value="ALL">All Floors</option>
              {floors.map((fl) => (
                <option key={fl.id} value={fl.id}>{fl.label}</option>
              ))}
            </select>
            <select
              value={maintenanceFilter}
              onChange={(e) => setMaintenanceFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              <option value="ALL">All Maintenance</option>
              <option value="PENDING">Pending Maintenance</option>
              <option value="COMPLETE">Complete Maintenance</option>
            </select>
            <button
              type="button"
              onClick={() => exportToExcel(filteredFlats, 'maintenance-history')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export Excel
            </button>
            <button
              type="button"
              onClick={() => exportToPdf(filteredFlats, 'Society Maintenance History')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#2563EB] hover:bg-blue-700 text-white rounded-lg cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Export PDF
            </button>
          </div>

          <div className="w-full">
            {filteredFlats.length === 0 ? (
                <EmptyState title="No flats found" description="Try adjusting your search or filter criteria." />
              ) : (
                <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                      <tr>
                        <th className="px-4 py-3">Wing</th>
                        <th className="px-4 py-3">Room No</th>
                        <th className="px-4 py-3">Name</th>
                        <th className="px-4 py-3">BHK</th>
                        <th className="px-4 py-3">Owner / Rent</th>
                        <th className="px-4 py-3">Monthly Amount (₹)</th>
                        <th className="px-4 py-3">Paid / Remaining</th>
                        <th className="px-4 py-3 text-right">History</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredFlats.map((f) => {
                        const wing = wings.find((w) => w.id === f.wingId);
                        const memberName = f.tenantName || f.ownerName || 'Vacant';
                        const ownerOrRent =
                          f.occupancyStatus === 'TENANT_OCCUPIED'
                            ? 'Rent'
                            : f.occupancyStatus === 'OWNER_OCCUPIED'
                              ? 'Owner'
                              : 'Vacant';
                        return (
                        <tr key={f.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-medium text-slate-900">{wing?.code || f.wingId}</td>
                          <td className="px-4 py-3 font-semibold text-slate-900">{f.flatNumber}</td>
                          <td className="px-4 py-3 text-slate-700">{memberName}</td>
                          <td className="px-4 py-3 text-slate-600">{f.bhkCategory}</td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${
                                ownerOrRent === 'Owner'
                                  ? 'bg-blue-50 text-blue-700'
                                  : ownerOrRent === 'Rent'
                                    ? 'bg-amber-50 text-amber-700'
                                    : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {ownerOrRent}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min={0}
                                value={
                                  editingAmounts[f.id] ?? Math.round((f.monthlyMaintenancePaise ?? 280000) / 100)
                                }
                                onChange={(e) =>
                                  setEditingAmounts({ ...editingAmounts, [f.id]: Number(e.target.value) })
                                }
                                className="w-24 px-2 py-1 text-xs border border-slate-300 rounded text-slate-900"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  handleSaveAmount(
                                    f.id,
                                    editingAmounts[f.id] ?? Math.round((f.monthlyMaintenancePaise ?? 280000) / 100)
                                  )
                                }
                                className="px-2 py-1 text-xs font-medium bg-[#2563EB] text-white rounded hover:bg-blue-700 cursor-pointer"
                              >
                                Save
                              </button>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <p className="text-emerald-700 font-semibold">
                              Paid: ₹{(f.yearlyPayments || []).filter(Boolean).length * Math.round((f.monthlyMaintenancePaise ?? 280000) / 100)}
                            </p>
                            <p className="text-red-600 font-medium">
                              Rem: ₹{(12 - (f.yearlyPayments || []).filter(Boolean).length) * Math.round((f.monthlyMaintenancePaise ?? 280000) / 100)}
                            </p>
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
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
      )}

      {selectedFlatHistory && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900">
              Room {selectedFlatHistory.flatNumber} — Monthly Payment History
            </h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200">
                <p className="text-emerald-700">Total Paid</p>
                <p className="font-bold text-emerald-800 text-sm">
                  ₹{(selectedFlatHistory.yearlyPayments || []).filter(Boolean).length * Math.round((selectedFlatHistory.monthlyMaintenancePaise ?? 280000) / 100)}
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200">
                <p className="text-red-700">Total Remaining</p>
                <p className="font-bold text-red-800 text-sm">
                  ₹{(12 - (selectedFlatHistory.yearlyPayments || []).filter(Boolean).length) * Math.round((selectedFlatHistory.monthlyMaintenancePaise ?? 280000) / 100)}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 max-h-64 overflow-y-auto">
              {['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map(
                (month, idx) => {
                  const paid = Boolean(selectedFlatHistory.yearlyPayments?.[idx]);
                  return (
                    <div
                      key={month}
                      className={`p-2.5 rounded-lg border text-xs flex items-center justify-between ${
                        paid
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-red-50 border-red-200 text-red-700'
                      }`}
                    >
                      <span className="font-medium">{month}</span>
                      <span className="font-semibold">{paid ? 'Paid' : 'Pending'}</span>
                    </div>
                  );
                }
              )}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => exportToExcel([selectedFlatHistory], `room-${selectedFlatHistory.flatNumber}`)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Export Excel
              </button>
              <button
                type="button"
                onClick={() => exportToPdf([selectedFlatHistory], `Room ${selectedFlatHistory.flatNumber} Maintenance History`)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-medium rounded-lg cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Export PDF
              </button>
              <button
                type="button"
                onClick={() => setSelectedFlatHistory(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium rounded-lg cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
