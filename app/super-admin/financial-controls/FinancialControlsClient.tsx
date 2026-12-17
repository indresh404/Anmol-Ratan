'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Edit3,
  Loader2,
  Plus,
  Receipt,
  RefreshCw,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { formatINR } from '@/lib/super-admin/money';

interface BillItem {
  item_id: number;
  charge_id: number;
  charge_name: string;
  quantity: number;
  rate: number;
  amount: number;
}

interface Bill {
  bill_id: number;
  flat_id: number;
  flat_label: string;
  bhk: number | null;
  resident_id: string | null;
  resident_name: string;
  assignment_id: number;
  billing_month: number;
  billing_year: number;
  base_amount: number;
  late_fee: number;
  total_amount: number;
  paid_amount: number;
  due_date: string;
  status: 'Pending' | 'Paid' | 'Overdue';
  generated_at: string;
  items: BillItem[];
}

interface PendingBill {
  bill_id: number;
  billing_month: number;
  billing_year: number;
  period_label: string;
  due_date: string;
  status: 'Pending' | 'Paid' | 'Overdue';
  outstanding: number;
}

interface FlatEntry {
  flat_id: number;
  flat_label: string;
  wing: string;
  room_no: string;
  bhk: number;
  assignment_id: number | null;
  resident_id: string | null;
  resident_name: string | null;
  resident_email: string | null;
  occupancy_type: 'Owner' | 'Tenant' | null;
  two_wheeler_count: number;
  four_wheeler_count: number;
  expected_items: {
    charge_id: number;
    charge_name: string;
    quantity: number;
    rate: number;
    amount: number;
  }[];
  expected_total: number;
  bill: {
    bill_id: number;
    base_amount: number;
    late_fee: number;
    total_amount: number;
    paid_amount: number;
    due_date: string;
    status: 'Pending' | 'Paid' | 'Overdue';
    generated_at: string;
  } | null;
  pending_bills: PendingBill[];
  pending_total: number;
}

interface ChargeOption {
  charge_id: number;
  charge_name: string;
  charge_type: string;
  calculation_type: string;
  rate: number;
  is_active: boolean;
  effective_from: string;
  effective_until: string | null;
}

interface PeriodInfo {
  year: number;
  month: number;
  label: string;
  default_due_date: string;
  is_current: boolean;
}

interface EditItem {
  key: string;
  item_id?: number;
  charge_id: number;
  charge_name: string;
  quantity: number;
  rate: number;
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function formatDate(value: string): string {
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function defaultDueDateFor(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}-15`;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function FinancialControlsClient() {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());

  const [bills, setBills] = useState<Bill[]>([]);
  const [flatEntries, setFlatEntries] = useState<FlatEntry[]>([]);
  const [charges, setCharges] = useState<ChargeOption[]>([]);
  const [period, setPeriod] = useState<PeriodInfo | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [tab, setTab] = useState<'monthly' | 'all'>('monthly');
  const [filter, setFilter] = useState<'All' | 'Pending' | 'Overdue' | 'Paid'>('All');
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<number | null>(null);

  // Generate modal state
  const [generateOpen, setGenerateOpen] = useState(false);
  const [generatePreset, setGeneratePreset] = useState<number | null>(null);
  const [generateMonth, setGenerateMonth] = useState(now.getMonth() + 1);
  const [generateYear, setGenerateYear] = useState(now.getFullYear());
  const [generateDueDate, setGenerateDueDate] = useState(defaultDueDateFor(now.getFullYear(), now.getMonth() + 1));
  const [selectedAssignments, setSelectedAssignments] = useState<Set<number>>(new Set());
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState('');

  // Edit modal state
  const [editingBill, setEditingBill] = useState<Bill | null>(null);
  const [editDueDate, setEditDueDate] = useState('');
  const [editLateFee, setEditLateFee] = useState('0');
  const [editItems, setEditItems] = useState<EditItem[]>([]);
  const [addChargeId, setAddChargeId] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingBill, setDeletingBill] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editError, setEditError] = useState('');

  const load = useCallback(
    async (selectedMonth = month, selectedYear = year, silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const res = await fetch(
          `/api/super-admin/bills?year=${selectedYear}&month=${selectedMonth}`,
          { cache: 'no-store' }
        );
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || 'Failed to load bills.');
        setBills((json.bills ?? []) as Bill[]);
        setFlatEntries((json.flatEntries ?? []) as FlatEntry[]);
        setCharges((json.charges ?? []) as ChargeOption[]);
        setPeriod((json.period ?? null) as PeriodInfo | null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load bills.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [month, year]
  );

  useEffect(() => {
    void load(month, year);
  }, [load, month, year]);

  function changePeriod(nextMonth: number, nextYear: number) {
    setMonth(nextMonth);
    setYear(nextYear);
    setGenerateMonth(nextMonth);
    setGenerateYear(nextYear);
    setGenerateDueDate(defaultDueDateFor(nextYear, nextMonth));
  }

  // Keep generate modal defaults in sync with the selected period.
  useEffect(() => {
    if (!generateOpen || !period) return;
    setGenerateMonth(period.month);
    setGenerateYear(period.year);
    setGenerateDueDate(period.default_due_date);
    const eligible = flatEntries.filter(
      (entry) => entry.assignment_id !== null && !entry.bill && entry.expected_items.length > 0
    );
    if (generatePreset !== null) {
      setSelectedAssignments(new Set([generatePreset]));
    } else {
      setSelectedAssignments(new Set(eligible.map((entry) => entry.assignment_id as number)));
    }
  }, [generateOpen, period, flatEntries, generatePreset]);

  function openGenerateModal(presetAssignmentId: number | null = null) {
    setGeneratePreset(presetAssignmentId);
    setGenerateError('');
    setGenerateOpen(true);
  }

  function changeGeneratePeriod(nextMonth: number, nextYear: number) {
    setGenerateMonth(nextMonth);
    setGenerateYear(nextYear);
    setGenerateDueDate(defaultDueDateFor(nextYear, nextMonth));
    setGeneratePreset(null);
    changePeriod(nextMonth, nextYear);
  }

  const totals = useMemo(() => {
    const flatsWithResident = flatEntries.filter((entry) => entry.assignment_id !== null);
    const periodGenerated = flatEntries.filter((entry) => entry.bill !== null);
    const pendingGeneration = flatsWithResident.filter((entry) => entry.bill === null);
    const totalPending = flatEntries.reduce((sum, entry) => sum + entry.pending_total, 0);
    const totalBilled = bills.reduce((sum, bill) => sum + bill.total_amount, 0);
    const totalPaid = bills.reduce((sum, bill) => sum + bill.paid_amount, 0);
    const outstanding = bills
      .filter((bill) => bill.status !== 'Paid')
      .reduce((sum, bill) => sum + Math.max(0, bill.total_amount - bill.paid_amount), 0);
    return {
      flatsWithResident: flatsWithResident.length,
      totalFlats: flatEntries.length,
      periodGenerated: periodGenerated.length,
      pendingGeneration: pendingGeneration.length,
      totalPending,
      totalBilled,
      totalPaid,
      outstanding,
      paidCount: bills.filter((bill) => bill.status === 'Paid').length,
      overdueCount: bills.filter((bill) => bill.status === 'Overdue').length,
      unpaidCount: bills.filter((bill) => bill.status !== 'Paid').length,
    };
  }, [bills, flatEntries]);

  const visibleBills = useMemo(() => {
    const query = search.trim().toLowerCase();
    return bills.filter((bill) => {
      if (filter !== 'All' && bill.status !== filter) return false;
      if (!query) return true;
      return [bill.flat_label, bill.resident_name, String(bill.bill_id)]
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
  }, [bills, filter, search]);

  const eligibleForSelectedPeriod = useMemo(
    () =>
      flatEntries.filter(
        (entry) => entry.assignment_id !== null && !entry.bill && entry.expected_items.length > 0
      ),
    [flatEntries]
  );

  function toggleAssignment(assignmentId: number) {
    setSelectedAssignments((prev) => {
      const next = new Set(prev);
      if (next.has(assignmentId)) next.delete(assignmentId);
      else next.add(assignmentId);
      return next;
    });
  }

  async function submitGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (generating) return;
    if (selectedAssignments.size === 0) {
      setGenerateError('Select at least one flat to generate a bill for.');
      return;
    }
    setGenerating(true);
    setGenerateError('');
    try {
      const res = await fetch('/api/super-admin/bills', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate',
          billing_year: generateYear,
          billing_month: generateMonth,
          due_date: generateDueDate,
          assignment_ids: Array.from(selectedAssignments),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Could not generate bills.');
      setGenerateOpen(false);
      setNotice(json.message || 'Bills generated.');
      await load(generateMonth, generateYear);
    } catch (err) {
      setGenerateError(err instanceof Error ? err.message : 'Could not generate bills.');
    } finally {
      setGenerating(false);
    }
  }

  function openEditModal(bill: Bill) {
    setEditingBill(bill);
    setEditDueDate(bill.due_date);
    setEditLateFee(String(bill.late_fee));
    setEditItems(
      bill.items.map((item) => ({
        key: `item-${item.item_id}`,
        item_id: item.item_id,
        charge_id: item.charge_id,
        charge_name: item.charge_name,
        quantity: item.quantity,
        rate: item.rate,
      }))
    );
    setAddChargeId('');
    setEditError('');
    setConfirmDelete(false);
    setDeletingBill(false);
  }

  function addChargeItem() {
    const charge = charges.find((c) => String(c.charge_id) === addChargeId);
    if (!charge) return;
    setEditItems((prev) => [
      ...prev,
      {
        key: `new-${charge.charge_id}-${Date.now()}`,
        charge_id: charge.charge_id,
        charge_name: charge.charge_name,
        quantity: 1,
        rate: charge.rate,
      },
    ]);
    setAddChargeId('');
  }

  async function submitEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingBill || savingEdit) return;
    setSavingEdit(true);
    setEditError('');
    try {
      const res = await fetch('/api/super-admin/bills', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_bill',
          bill_id: editingBill.bill_id,
          due_date: editDueDate,
          late_fee: Number(editLateFee || 0),
          items: editItems.map((item) => ({
            ...(item.item_id ? { item_id: item.item_id } : {}),
            charge_id: item.charge_id,
            quantity: Number(item.quantity || 0),
            rate: Number(item.rate || 0),
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Could not update bill.');
      setEditingBill(null);
      setNotice(json.message || 'Bill updated.');
      await load(month, year);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Could not update bill.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteBill() {
    if (!editingBill || deletingBill) return;
    setDeletingBill(true);
    setEditError('');
    try {
      const res = await fetch('/api/super-admin/bills', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_bill', bill_id: editingBill.bill_id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Could not delete bill.');
      setEditingBill(null);
      setNotice(json.message || 'Bill deleted.');
      await load(month, year);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Could not delete bill.');
    } finally {
      setDeletingBill(false);
    }
  }

  const editBase = useMemo(
    () => roundMoney(editItems.reduce((sum, item) => sum + Number(item.quantity || 0) * Number(item.rate || 0), 0)),
    [editItems]
  );
  const editTotal = useMemo(() => roundMoney(editBase + Number(editLateFee || 0)), [editBase, editLateFee]);

  const selectedCount = selectedAssignments.size;
  const selectedExpectedTotal = useMemo(() => {
    return flatEntries
      .filter((entry) => entry.assignment_id !== null && selectedAssignments.has(entry.assignment_id))
      .reduce((sum, entry) => sum + entry.expected_total, 0);
  }, [flatEntries, selectedAssignments]);

  return (
    <div>
      <PageHeader
        title="Bills & Dues"
        description="View every flat and resident, generate monthly maintenance bills, and edit or remove bills with full control."
        actions={
          <>
            <button
              type="button"
              onClick={() => void load(month, year, true)}
              disabled={loading || refreshing}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${loading || refreshing ? 'animate-spin' : ''}`} /> Refresh
            </button>
            <button
              type="button"
              onClick={() => openGenerateModal(null)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#2563EB] text-sm font-medium text-white hover:bg-blue-700"
            >
              <Plus className="w-4 h-4" /> Generate Bills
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

      {/* Period selector */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 mb-5 flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Billing month</label>
            <select
              value={month}
              onChange={(e) => changePeriod(Number(e.target.value), year)}
              className="min-w-[150px] px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
            >
              {MONTHS.map((label, idx) => (
                <option key={label} value={idx + 1}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Billing year</label>
            <input
              type="number"
              min={2000}
              max={2200}
              value={year}
              onChange={(e) => changePeriod(month, Number(e.target.value) || now.getFullYear())}
              className="w-28 px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <button
            type="button"
            onClick={() => changePeriod(now.getMonth() + 1, now.getFullYear())}
            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Current Month
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 font-medium">
            <CalendarDays className="w-3.5 h-3.5" /> Viewing: {period?.label || `${MONTHS[month - 1]} ${year}`}
          </span>
          {period?.is_current && (
            <span className="inline-flex items-center px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-medium">
              Current Month
            </span>
          )}
          {refreshing && (
            <span className="inline-flex items-center gap-1.5 text-slate-500">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Updating...
            </span>
          )}
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-blue-50 text-[#2563EB] flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Flats with Residents</p>
            <p className="text-lg font-semibold text-slate-900">
              {totals.flatsWithResident} <span className="text-xs font-normal text-slate-400">/ {totals.totalFlats} flats</span>
            </p>
            <p className="text-[11px] text-slate-400">Approved active assignments</p>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Bills Generated · {period?.label || ''}</p>
            <p className="text-lg font-semibold text-slate-900">{totals.periodGenerated}</p>
            <p className="text-[11px] text-slate-400">{totals.pendingGeneration} still pending</p>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Total Pending Dues</p>
            <p className="text-lg font-semibold text-slate-900">{formatINR(totals.totalPending)}</p>
            <p className="text-[11px] text-slate-400">All unpaid months across flats</p>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">All-time Outstanding</p>
            <p className="text-lg font-semibold text-slate-900">{formatINR(totals.outstanding)}</p>
            <p className="text-[11px] text-slate-400">
              {totals.unpaidCount} unpaid · {totals.overdueCount} overdue
            </p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 mb-4">
        <button
          type="button"
          onClick={() => setTab('monthly')}
          className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
            tab === 'monthly'
              ? 'bg-[#2563EB] border-[#2563EB] text-white'
              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          Flat Billing · {period?.label || ''}
        </button>
        <button
          type="button"
          onClick={() => setTab('all')}
          className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
            tab === 'all'
              ? 'bg-[#2563EB] border-[#2563EB] text-white'
              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          All Bills ({bills.length})
        </button>
      </div>

      {tab === 'monthly' ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                All Flats & Residents · {period?.label || `${MONTHS[month - 1]} ${year}`}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Expected maintenance is calculated from active charges. Pending months show every unpaid bill for each flat.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openGenerateModal(null)}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-[#2563EB] text-sm font-medium text-white hover:bg-blue-700 shrink-0"
            >
              <Plus className="w-4 h-4" /> Generate for Month
            </button>
          </div>

          {loading && flatEntries.length === 0 ? (
            <div className="p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading flats and billing status...
            </div>
          ) : flatEntries.length === 0 ? (
            <div className="p-12 text-center">
              <Receipt className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="mt-3 text-sm font-semibold text-slate-900">No flats configured yet</h3>
              <p className="text-xs text-slate-500 mt-1">Add flats and approve resident assignments first.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="text-left font-medium px-5 py-3">Flat</th>
                    <th className="text-left font-medium px-4 py-3">Resident</th>
                    <th className="text-left font-medium px-4 py-3">Expected Maintenance</th>
                    <th className="text-left font-medium px-4 py-3">This Month Bill</th>
                    <th className="text-left font-medium px-4 py-3">Pending Months</th>
                    <th className="text-right font-medium px-5 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {flatEntries.map((entry) => {
                    const currentBill = entry.bill;
                    return (
                    <tr key={entry.flat_id} className="hover:bg-slate-50/60 align-top">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-900">{entry.flat_label}</p>
                        <p className="text-xs text-slate-500 mt-0.5">{entry.bhk} BHK</p>
                      </td>
                      <td className="px-4 py-3.5">
                        {entry.assignment_id ? (
                          <>
                            <p className="font-medium text-slate-900">{entry.resident_name || 'Resident'}</p>
                            <p className="text-xs text-slate-500">
                              {entry.occupancy_type || 'Resident'}
                              {entry.resident_email ? ` · ${entry.resident_email}` : ''}
                            </p>
                            {(entry.two_wheeler_count > 0 || entry.four_wheeler_count > 0) && (
                              <p className="text-[11px] text-slate-400 mt-0.5">
                                {entry.two_wheeler_count} two-wheeler · {entry.four_wheeler_count} four-wheeler
                              </p>
                            )}
                          </>
                        ) : (
                          <span className="inline-flex px-2 py-1 rounded-full bg-slate-100 text-slate-500 text-[11px] font-medium">
                            No approved resident
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        {entry.assignment_id ? (
                          <>
                            <p className="font-semibold text-slate-900">{formatINR(entry.expected_total)}</p>
                            {entry.expected_items.length > 0 ? (
                              <div className="mt-1 space-y-0.5 text-[11px] text-slate-500">
                                {entry.expected_items.slice(0, 3).map((item) => (
                                  <p key={item.charge_id}>
                                    {item.charge_name}: {formatINR(item.amount)}
                                  </p>
                                ))}
                                {entry.expected_items.length > 3 && (
                                  <p className="text-slate-400">+{entry.expected_items.length - 3} more charges</p>
                                )}
                              </div>
                            ) : (
                              <p className="text-[11px] text-amber-600 mt-1">No active charges for this period</p>
                            )}
                          </>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        {entry.bill ? (
                          <div className="space-y-1">
                            <StatusBadge status={entry.bill.status} />
                            <p className="text-xs font-semibold text-slate-900">{formatINR(entry.bill.total_amount)}</p>
                            <p className="text-[11px] text-slate-500">
                              Paid {formatINR(entry.bill.paid_amount)} · Due {formatDate(entry.bill.due_date)}
                            </p>
                          </div>
                        ) : (
                          <span className="inline-flex px-2 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[11px] font-semibold">
                            Not Generated
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        {entry.pending_bills.length === 0 ? (
                          <span className="text-xs text-emerald-600 font-medium">No pending dues</span>
                        ) : (
                          <div className="space-y-1">
                            {entry.pending_bills.slice(0, 3).map((pending) => (
                              <p key={pending.bill_id} className="text-[11px] text-slate-600">
                                <span className="font-medium text-slate-800">{pending.period_label}</span> ·{' '}
                                {formatINR(pending.outstanding)}
                              </p>
                            ))}
                            {entry.pending_bills.length > 3 && (
                              <p className="text-[11px] text-slate-400">+{entry.pending_bills.length - 3} more</p>
                            )}
                            <p className="text-xs font-semibold text-red-600 pt-0.5">
                              Total: {formatINR(entry.pending_total)}
                            </p>
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {currentBill ? (
                          <button
                            type="button"
                            onClick={() => {
                              const fullBill = bills.find((b) => b.bill_id === currentBill.bill_id);
                              openEditModal(
                                fullBill ?? {
                                  bill_id: currentBill.bill_id,
                                  flat_id: entry.flat_id,
                                  flat_label: entry.flat_label,
                                  bhk: entry.bhk,
                                  resident_id: entry.resident_id,
                                  resident_name: entry.resident_name || 'Resident',
                                  assignment_id: entry.assignment_id || 0,
                                  billing_month: month,
                                  billing_year: year,
                                  base_amount: currentBill.base_amount,
                                  late_fee: currentBill.late_fee,
                                  total_amount: currentBill.total_amount,
                                  paid_amount: currentBill.paid_amount,
                                  due_date: currentBill.due_date,
                                  status: currentBill.status,
                                  generated_at: currentBill.generated_at,
                                  items: [],
                                }
                              );
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Edit Bill
                          </button>
                        ) : entry.assignment_id ? (
                          <button
                            type="button"
                            onClick={() => openGenerateModal(entry.assignment_id)}
                            disabled={entry.expected_items.length === 0}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563EB] text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Plus className="w-3.5 h-3.5" /> Generate
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(['All', 'Pending', 'Overdue', 'Paid'] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    filter === key
                      ? 'bg-[#2563EB] border-[#2563EB] text-white'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {key} ({key === 'All' ? bills.length : bills.filter((b) => b.status === key).length})
                </button>
              ))}
            </div>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search flat, resident or bill #"
              className="w-full md:w-72 px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
            />
          </div>

          {loading && bills.length === 0 ? (
            <div className="p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading bills...
            </div>
          ) : visibleBills.length === 0 ? (
            <div className="p-12 text-center">
              <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                <Receipt className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-semibold text-slate-900">No {filter.toLowerCase()} bills found</h3>
              <p className="text-xs text-slate-500 mt-1">
                Generate bills for a month from the Flat Billing tab or the Generate Bills button.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="w-10 px-4 py-3" />
                    <th className="text-left font-medium px-3 py-3">Flat / Resident</th>
                    <th className="text-left font-medium px-4 py-3">Period</th>
                    <th className="text-left font-medium px-4 py-3">Due Date</th>
                    <th className="text-right font-medium px-4 py-3">Base</th>
                    <th className="text-right font-medium px-4 py-3">Late Fee</th>
                    <th className="text-right font-medium px-4 py-3">Total</th>
                    <th className="text-right font-medium px-4 py-3">Paid</th>
                    <th className="text-left font-medium px-4 py-3">Status</th>
                    <th className="text-right font-medium px-5 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleBills.map((bill) => {
                    const isOpen = expanded === bill.bill_id;
                    return (
                      <FragmentRow
                        key={bill.bill_id}
                        bill={bill}
                        isOpen={isOpen}
                        onToggle={() => setExpanded(isOpen ? null : bill.bill_id)}
                        onEdit={() => openEditModal(bill)}
                      />
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Generate modal */}
      {generateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-3xl max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Generate Monthly Bills</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select flats to generate maintenance bills for the chosen month. Existing bills are skipped.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGenerateOpen(false)}
                disabled={generating}
                className="text-slate-400 hover:text-slate-700 disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={submitGenerate} className="flex flex-col min-h-0 flex-1">
              <div className="p-5 space-y-4 overflow-y-auto">
                {generateError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {generateError}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Billing month</label>
                    <select
                      value={generateMonth}
                      onChange={(e) => changeGeneratePeriod(Number(e.target.value), generateYear)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                    >
                      {MONTHS.map((label, idx) => (
                        <option key={label} value={idx + 1}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Billing year</label>
                    <input
                      required
                      type="number"
                      min={2000}
                      max={2200}
                      value={generateYear}
                      onChange={(e) => changeGeneratePeriod(generateMonth, Number(e.target.value) || generateYear)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Due date</label>
                    <input
                      required
                      type="date"
                      value={generateDueDate}
                      onChange={(e) => setGenerateDueDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-600">
                  <span>
                    {period?.label} · {eligibleForSelectedPeriod.length} eligible flat
                    {eligibleForSelectedPeriod.length === 1 ? '' : 's'} without a bill
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedAssignments(
                          new Set(eligibleForSelectedPeriod.map((entry) => entry.assignment_id as number))
                        )
                      }
                      className="text-[#2563EB] font-medium hover:underline"
                    >
                      Select all eligible
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() => setSelectedAssignments(new Set())}
                      className="text-slate-600 font-medium hover:underline"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                {loading && flatEntries.length === 0 ? (
                  <div className="py-10 flex items-center justify-center gap-2 text-sm text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading flats...
                  </div>
                ) : flatEntries.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-500">No flats configured.</p>
                ) : (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="max-h-[320px] overflow-y-auto divide-y divide-slate-100">
                      {flatEntries.map((entry) => {
                        const eligible =
                          entry.assignment_id !== null &&
                          !entry.bill &&
                          entry.expected_items.length > 0;
                        const checked =
                          entry.assignment_id !== null && selectedAssignments.has(entry.assignment_id);
                        return (
                          <label
                            key={entry.flat_id}
                            className={`flex items-start gap-3 px-4 py-3 ${
                              eligible ? 'cursor-pointer hover:bg-slate-50' : 'bg-slate-50/60 cursor-not-allowed'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!eligible || generating}
                              onChange={() => {
                                if (entry.assignment_id !== null) toggleAssignment(entry.assignment_id);
                              }}
                              className="mt-1 w-4 h-4 rounded border-slate-300 text-[#2563EB] focus:ring-blue-500 disabled:opacity-40"
                            />
                            <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-4 gap-2 sm:gap-3">
                              <div>
                                <p className="text-sm font-semibold text-slate-900">{entry.flat_label}</p>
                                <p className="text-xs text-slate-500">{entry.bhk} BHK</p>
                              </div>
                              <div>
                                <p className="text-xs font-medium text-slate-800">
                                  {entry.resident_name || 'No approved resident'}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {entry.occupancy_type || (entry.assignment_id ? 'Resident' : 'Unassigned')}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs font-medium text-slate-800">
                                  {entry.assignment_id ? formatINR(entry.expected_total) : '—'}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {entry.bill
                                    ? `Already billed (${entry.bill.status})`
                                    : entry.assignment_id && entry.expected_items.length === 0
                                      ? 'No active charges'
                                      : 'Ready to generate'}
                                </p>
                              </div>
                              <div>
                                {entry.pending_bills.length > 0 ? (
                                  <p className="text-[11px] text-red-600 font-medium">
                                    Pending: {formatINR(entry.pending_total)} ({entry.pending_bills.length} month
                                    {entry.pending_bills.length === 1 ? '' : 's'})
                                  </p>
                                ) : (
                                  <p className="text-[11px] text-emerald-600">No pending dues</p>
                                )}
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-600 leading-relaxed">
                  Only Approved active assignments with active charges effective on the due date are included. One bill is
                  generated per flat for the selected month. You can edit the bill after generation.
                </div>
              </div>
              <div className="px-5 py-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-slate-600">
                  <span className="font-semibold text-slate-900">{selectedCount}</span> flat
                  {selectedCount === 1 ? '' : 's'} selected · Expected total{' '}
                  <span className="font-semibold text-slate-900">{formatINR(selectedExpectedTotal)}</span>
                </p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setGenerateOpen(false)}
                    disabled={generating}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={generating || selectedCount === 0}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <CalendarDays className="w-4 h-4" />}
                    {generating ? 'Generating...' : `Generate ${selectedCount || ''} Bill${selectedCount === 1 ? '' : 's'}`}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit bill modal */}
      {editingBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-2xl max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Edit Bill #{editingBill.bill_id}</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {editingBill.flat_label} · {editingBill.resident_name} · {MONTHS[editingBill.billing_month - 1]}{' '}
                  {editingBill.billing_year}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingBill(null)}
                disabled={savingEdit || deletingBill}
                className="text-slate-400 hover:text-slate-700 disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={submitEdit} className="flex flex-col min-h-0 flex-1">
              <div className="p-5 space-y-4 overflow-y-auto">
                {editError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {editError}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Due date</label>
                    <input
                      required
                      type="date"
                      value={editDueDate}
                      onChange={(e) => setEditDueDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Late fee (₹)</label>
                    <input
                      required
                      type="number"
                      min={0}
                      step="0.01"
                      value={editLateFee}
                      onChange={(e) => setEditLateFee(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Bill Items</p>
                    <div className="flex items-center gap-2">
                      <select
                        value={addChargeId}
                        onChange={(e) => setAddChargeId(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white outline-none focus:border-[#2563EB]"
                      >
                        <option value="">Add charge...</option>
                        {charges.map((charge) => (
                          <option key={charge.charge_id} value={charge.charge_id}>
                            {charge.charge_name} ({formatINR(charge.rate)})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={addChargeItem}
                        disabled={!addChargeId}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add
                      </button>
                    </div>
                  </div>

                  {editItems.length === 0 ? (
                    <p className="text-xs text-slate-500 rounded-lg border border-dashed border-slate-300 p-4 text-center">
                      No line items. Add a charge or keep only the late fee.
                    </p>
                  ) : (
                    <div className="border border-slate-200 rounded-lg overflow-hidden">
                      <table className="w-full text-xs">
                        <thead className="bg-slate-50 text-slate-500">
                          <tr>
                            <th className="text-left font-medium px-3 py-2">Charge</th>
                            <th className="text-right font-medium px-2 py-2 w-24">Qty</th>
                            <th className="text-right font-medium px-2 py-2 w-32">Rate</th>
                            <th className="text-right font-medium px-3 py-2">Amount</th>
                            <th className="w-10" />
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {editItems.map((item, idx) => (
                            <tr key={item.key}>
                              <td className="px-3 py-2 text-slate-700">{item.charge_name}</td>
                              <td className="px-2 py-2">
                                <input
                                  type="number"
                                  min={0}
                                  step="0.01"
                                  value={item.quantity}
                                  onChange={(e) =>
                                    setEditItems((prev) =>
                                      prev.map((row, i) =>
                                        i === idx ? { ...row, quantity: Number(e.target.value) } : row
                                      )
                                    )
                                  }
                                  className="w-full px-2 py-1 rounded border border-slate-300 text-right"
                                />
                              </td>
                              <td className="px-2 py-2">
                                <input
                                  type="number"
                                  min={0}
                                  step="0.01"
                                  value={item.rate}
                                  onChange={(e) =>
                                    setEditItems((prev) =>
                                      prev.map((row, i) =>
                                        i === idx ? { ...row, rate: Number(e.target.value) } : row
                                      )
                                    )
                                  }
                                  className="w-full px-2 py-1 rounded border border-slate-300 text-right"
                                />
                              </td>
                              <td className="px-3 py-2 text-right font-medium text-slate-800">
                                {formatINR(roundMoney(Number(item.quantity || 0) * Number(item.rate || 0)))}
                              </td>
                              <td className="px-2 py-2 text-center">
                                <button
                                  type="button"
                                  onClick={() => setEditItems((prev) => prev.filter((_, i) => i !== idx))}
                                  className="text-slate-400 hover:text-red-600"
                                  aria-label={`Remove ${item.charge_name}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5 text-sm flex flex-wrap items-center justify-between gap-2">
                  <span className="text-slate-600">
                    Base: <strong className="text-slate-900">{formatINR(editBase)}</strong> · Late fee:{' '}
                    <strong className="text-slate-900">{formatINR(Number(editLateFee || 0))}</strong>
                  </span>
                  <span className="font-semibold text-slate-900">Total: {formatINR(editTotal)}</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Already approved payments: {formatINR(editingBill.paid_amount)}. Bill total cannot be reduced below
                  approved payments.
                </p>

                {confirmDelete && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span>Delete this bill permanently? This is only allowed when no payments exist.</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-2.5 py-1 rounded border border-red-300 bg-white font-medium"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteBill()}
                        disabled={deletingBill}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-600 text-white font-medium disabled:opacity-60"
                      >
                        {deletingBill && <Loader2 className="w-3 h-3 animate-spin" />}
                        Delete Bill
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <div className="px-5 py-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  disabled={savingEdit || deletingBill}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Bill
                </button>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingBill(null)}
                    disabled={savingEdit || deletingBill}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit || deletingBill}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {savingEdit && <Loader2 className="w-4 h-4 animate-spin" />}
                    {savingEdit ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function FragmentRow({
  bill,
  isOpen,
  onToggle,
  onEdit,
}: {
  bill: Bill;
  isOpen: boolean;
  onToggle: () => void;
  onEdit: () => void;
}) {
  return (
    <>
      <tr className="hover:bg-slate-50/60">
        <td className="px-4 py-3.5">
          <button
            type="button"
            onClick={onToggle}
            aria-label={`${isOpen ? 'Hide' : 'Show'} bill items for ${bill.flat_label}`}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
        </td>
        <td className="px-3 py-3.5">
          <p className="font-medium text-slate-900">{bill.flat_label}</p>
          <p className="text-xs text-slate-500">
            {bill.resident_name} {bill.bhk ? `· ${bill.bhk} BHK` : ''}
          </p>
        </td>
        <td className="px-4 py-3.5 text-slate-700">
          {MONTHS[bill.billing_month - 1]} {bill.billing_year}
        </td>
        <td className="px-4 py-3.5 text-slate-600">{formatDate(bill.due_date)}</td>
        <td className="px-4 py-3.5 text-right text-slate-700">{formatINR(bill.base_amount)}</td>
        <td className="px-4 py-3.5 text-right text-slate-700">{formatINR(bill.late_fee)}</td>
        <td className="px-4 py-3.5 text-right font-semibold text-slate-900">{formatINR(bill.total_amount)}</td>
        <td className="px-4 py-3.5 text-right text-slate-700">{formatINR(bill.paid_amount)}</td>
        <td className="px-4 py-3.5">
          <StatusBadge status={bill.status} />
        </td>
        <td className="px-5 py-3.5 text-right">
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Edit3 className="w-3.5 h-3.5" /> Edit
          </button>
        </td>
      </tr>
      {isOpen && (
        <tr className="bg-slate-50/70">
          <td colSpan={10} className="px-6 py-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
              Charge Breakdown · Bill #{bill.bill_id}
            </p>
            {bill.items.length === 0 ? (
              <p className="text-xs text-slate-500">No bill items recorded for this bill.</p>
            ) : (
              <div className="max-w-2xl overflow-hidden rounded-lg border border-slate-200 bg-white">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="text-left font-medium px-3 py-2">Charge</th>
                      <th className="text-right font-medium px-3 py-2">Quantity</th>
                      <th className="text-right font-medium px-3 py-2">Rate</th>
                      <th className="text-right font-medium px-3 py-2">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bill.items.map((item) => (
                      <tr key={item.item_id}>
                        <td className="px-3 py-2 text-slate-700">{item.charge_name}</td>
                        <td className="px-3 py-2 text-right text-slate-600">{item.quantity}</td>
                        <td className="px-3 py-2 text-right text-slate-600">{formatINR(item.rate)}</td>
                        <td className="px-3 py-2 text-right font-medium text-slate-800">{formatINR(item.amount)}</td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50">
                      <td colSpan={3} className="px-3 py-2 text-right font-semibold text-slate-700">
                        Base total
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-slate-900">
                        {formatINR(bill.base_amount)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  );
}
