'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Download, Loader2, Printer, Save, Search } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { Flat, OccupancyStatus } from '@/lib/super-admin/types';
import { formatINR } from '@/lib/super-admin/money';

interface Resident {
  id: string;
  name: string;
  email: string;
  roomId: string | null;
}

interface PaymentRow {
  month: number;
  status: string;
  maintenanceAmountPaise: number;
  latePenaltyPaise: number;
  paidAmountPaise: number;
  dueDate: string;
}

interface RoomRow extends Flat {
  ownerEmail: string | null;
  tenantEmail: string | null;
  paymentRows: PaymentRow[];
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function csvCell(value: string | number): string {
  const text = String(value).replace(/[\r\n]+/g, ' ');
  const safeText = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character] || character);
}

export function FlatManagementClient() {
  const [rooms, setRooms] = useState<RoomRow[]>([]);
  const [residents, setResidents] = useState<Resident[]>([]);
  const [year, setYear] = useState(new Date().getFullYear());
  const [search, setSearch] = useState('');
  const [wingFilter, setWingFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [busyRoom, setBusyRoom] = useState<string | null>(null);
  const [assignmentSelection, setAssignmentSelection] = useState<Record<string, string>>({});
  const [occupancySelection, setOccupancySelection] = useState<Record<string, 'Owner' | 'Rent'>>({});
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  async function fetchData(targetYear: number) {
    const response = await fetch(`/api/super-admin/flats?year=${targetYear}`, { cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not load rooms.');
    return data as { flats: RoomRow[]; residents: Resident[] };
  }

  async function loadData(nextYear = year) {
    setLoading(true);
    setError('');
    try {
      const data = await fetchData(nextYear);
      setRooms(data.flats || []);
      setResidents(data.residents || []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Network error while loading rooms.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetchData(year)
      .then((data) => {
        if (active) {
          setRooms(data.flats || []);
          setResidents(data.residents || []);
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Network error while loading rooms.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [year]);

  const filteredRooms = useMemo(() => rooms.filter((room) => {
    const text = `${room.flatNumber} ${room.ownerName || ''} ${room.tenantName || ''}`.toLowerCase();
    return text.includes(search.toLowerCase()) && (wingFilter === 'ALL' || room.wingId === wingFilter);
  }), [rooms, search, wingFilter]);

  async function saveAssignment(room: RoomRow) {
    const userId = assignmentSelection[room.id];
    if (!userId) {
      setError('Choose a resident before saving an allotment.');
      return;
    }
    setBusyRoom(room.id);
    setError('');
    setToast('');
    try {
      const response = await fetch('/api/super-admin/flats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entity: 'assign',
          roomId: room.id,
          userId,
          occupancyType: occupancySelection[room.id] || 'Owner',
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not allot resident.');
      setToast(`Resident allotted to ${room.flatNumber}.`);
      setAssignmentSelection((current) => ({ ...current, [room.id]: '' }));
      await loadData();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Network error while allotting resident.');
    } finally {
      setBusyRoom(null);
    }
  }

  function exportCsv() {
    const currentYear = new Date().getFullYear();
    const monthsDue = year < currentYear ? 12 : year > currentYear ? 0 : new Date().getMonth() + 1;
    const headers = ['Wing', 'Room', 'Member(s)', 'BHK', 'Occupancy', 'Monthly Fee (INR)', 'Paid Months', 'Paid Total (INR)', 'Outstanding (INR)', ...MONTHS];
    const rows = filteredRooms.map((room) => {
      const paidMonths = room.yearlyPayments?.filter(Boolean).length || 0;
      const monthlyFee = Number(room.monthlyMaintenancePaise || 0);
      const paymentsByMonth = new Map((room.paymentRows || []).map((payment) => [payment.month, payment]));
      const outstandingPaise = Array.from({ length: monthsDue }, (_, index) => {
        const payment = paymentsByMonth.get(index + 1);
        if (payment?.status === 'PAID') return 0;
        return Number(payment?.maintenanceAmountPaise ?? monthlyFee) + Number(payment?.latePenaltyPaise || 0);
      }).reduce((sum, amount) => sum + amount, 0);
      const paidTotal = (room.paymentRows || []).reduce(
        (sum, payment) => sum + (payment.status === 'PAID' ? payment.paidAmountPaise : 0),
        0
      );
      return [
        room.wingId,
        room.flatNumber,
        [room.ownerName, room.tenantName].filter(Boolean).join(', ') || 'Vacant',
        room.bhkCategory,
        room.occupancyStatus,
        (monthlyFee / 100).toFixed(2),
        paidMonths,
        (paidTotal / 100).toFixed(2),
        (outstandingPaise / 100).toFixed(2),
        ...MONTHS.map((_, index) => (room.yearlyPayments?.[index] ? 'Paid' : 'Unpaid')),
      ].map(csvCell).join(',');
    });
    const blob = new Blob([`\uFEFF${[headers.map(csvCell).join(','), ...rows].join('\r\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `room-maintenance-${year}.csv`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function printReport() {
    const printWindow = window.open('', '_blank', 'width=1100,height=750');
    if (!printWindow) {
      setError('Allow pop-ups to print this report.');
      return;
    }
    const headings = ['Room', 'Member(s)', 'BHK', 'Monthly Fee', ...MONTHS];
    const rows = filteredRooms.map((room) => `<tr><td>${escapeHtml(room.flatNumber)}</td><td>${escapeHtml([room.ownerName, room.tenantName].filter(Boolean).join(', ') || 'Vacant')}</td><td>${escapeHtml(room.bhkCategory)}</td><td>${escapeHtml(formatINR(Number(room.monthlyMaintenancePaise || 0)))}</td>${MONTHS.map((_, index) => `<td>${room.yearlyPayments?.[index] ? 'Paid' : 'Unpaid'}</td>`).join('')}</tr>`).join('');
    printWindow.document.write(`<html><head><title>Maintenance report ${year}</title><style>body{font-family:Arial,sans-serif;padding:20px}table{border-collapse:collapse;width:100%;font-size:11px}th,td{border:1px solid #cbd5e1;padding:5px;text-align:left}th{background:#f1f5f9}</style></head><body><h2>Room & Maintenance Report — ${year}</h2><table><thead><tr>${headings.map((heading) => `<th>${escapeHtml(heading)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></body></html>`);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  }

  const wings = Array.from(new Set(rooms.map((room) => room.wingId))).sort();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Room Allotment & Exports"
        description="Allot active residents to rooms and export current-year maintenance status."
        actions={
          <div className="flex items-center gap-2">
            <label htmlFor="allotment-year" className="text-xs font-medium text-slate-600">Year</label>
            <select id="allotment-year" value={year} onChange={(event) => { setLoading(true); setYear(Number(event.target.value)); }} className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm text-slate-900">
              {Array.from({ length: 7 }, (_, index) => new Date().getFullYear() - 3 + index).map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </div>
        }
      />

      {error && <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle className="h-4 w-4 shrink-0" />{error}</div>}
      {toast && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{toast}</div>}

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search room or resident" className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900" />
        </div>
        <select value={wingFilter} onChange={(event) => setWingFilter(event.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900">
          <option value="ALL">All wings</option>
          {wings.map((wing) => <option key={wing} value={wing}>Wing {wing}</option>)}
        </select>
        <button type="button" onClick={exportCsv} disabled={loading} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"><Download className="h-3.5 w-3.5" /> Export CSV</button>
        <button type="button" onClick={printReport} disabled={loading} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"><Printer className="h-3.5 w-3.5" /> Print / PDF</button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading rooms and payment data...</div>
        ) : filteredRooms.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">No rooms match your filters.</div>
        ) : (
          <table className="w-full min-w-[1000px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">Room</th><th className="px-4 py-3">Member(s)</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Monthly Fee</th><th className="px-4 py-3">Allot Resident</th><th className="px-4 py-3">Occupancy</th><th className="px-4 py-3 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRooms.map((room) => {
                const availableResidents = residents;
                return (
                  <tr key={room.id}>
                    <td className="px-4 py-3 font-semibold text-slate-900">{room.flatNumber}</td>
                    <td className="px-4 py-3 text-slate-700">{[room.ownerName, room.tenantName].filter(Boolean).join(', ') || 'Vacant'}</td>
                    <td className="px-4 py-3 text-slate-600">{room.bhkCategory}</td>
                    <td className="px-4 py-3 font-medium text-slate-800">{formatINR(Number(room.monthlyMaintenancePaise || 0))}</td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <select value={assignmentSelection[room.id] || ''} onChange={(event) => setAssignmentSelection((current) => ({ ...current, [room.id]: event.target.value }))} className="min-w-[180px] rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900">
                          <option value="">Choose resident</option>
                          {availableResidents.map((resident) => {
                            const currentRoom = rooms.find((item) => item.id === resident.roomId);
                            return <option key={resident.id} value={resident.id}>{resident.name || resident.email}{currentRoom ? ` · currently ${currentRoom.flatNumber}` : ''}</option>;
                          })}
                        </select>
                        <select value={occupancySelection[room.id] || 'Owner'} onChange={(event) => setOccupancySelection((current) => ({ ...current, [room.id]: event.target.value as 'Owner' | 'Rent' }))} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900">
                          <option value="Owner">Owner</option><option value="Rent">Tenant</option>
                        </select>
                      </div>
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={room.occupancyStatus as OccupancyStatus} /></td>
                    <td className="px-4 py-3 text-right">
                      <button type="button" onClick={() => saveAssignment(room)} disabled={busyRoom === room.id || !assignmentSelection[room.id]} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                        {busyRoom === room.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Allot
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
