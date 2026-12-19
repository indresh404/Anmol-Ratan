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
import {
  calculateMaintenanceChargeAmount,
  formatINR,
  rupeesToPaise,
} from '@/lib/super-admin/money';
import { MONTH_NAMES, SOCIETY } from '@/lib/society';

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
  occupancy_type: 'Owner' | 'Tenant';
  two_wheeler_count: number;
  four_wheeler_count: number;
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
  expected_items: { charge_id: number; charge_name: string; quantity: number; rate: number; amount: number }[];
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
  pending_bills: {
    bill_id: number;
    period_label: string;
    due_date: string;
    status: string;
    outstanding: number;
  }[];
  pending_total: number;
}

interface ChargeOption {
  charge_id: number;
  charge_name: string;
  calculation_type: string;
  rate: number;
  rate_1bhk_owner: number;
  rate_1bhk_tenant: number;
  rate_2bhk_owner: number;
  rate_2bhk_tenant: number;
  rate_two_wheeler: number;
  rate_four_wheeler: number;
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

function formatDate(value: string): string {
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function defaultDueDateFor(year: number, month: number): string {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const dueDay = Math.min(Math.max(SOCIETY.dueDay, 1), lastDay);
  return `${year}-${String(month).padStart(2, '0')}-${String(dueDay).padStart(2, '0')}`;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function formatRupees(rupees: number): string {
  return formatINR(rupeesToPaise(rupees));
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
  const [expanded, setExpanded] = useState<number | null>(null);

  const [generateOpen, setGenerateOpen] = useState(false);
  const [generateMonth, setGenerateMonth] = useState(now.getMonth() + 1);
  const [generateYear, setGenerateYear] = useState(now.getFullYear());
  const [generateDueDate, setGenerateDueDate] = useState(defaultDueDateFor(now.getFullYear(), now.getMonth() + 1));
  const [selectedAssignments, setSelectedAssignments] = useState<Set<number>>(new Set());
  const [autoSelectPending, setAutoSelectPending] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState('');

  const [editingBill, setEditingBill] = useState<Bill | null>(null);
  const [editDueDate, setEditDueDate] = useState('');
  const [editLateFee, setEditLateFee] = useState('0');
  const [editItems, setEditItems] = useState<EditItem[]>([]);
  const [addChargeId, setAddChargeId] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  const load = useCallback(
    async (selectedMonth = month, selectedYear = year, silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const res = await fetch(`/api/super-admin/bills?year=${selectedYear}&month=${selectedMonth}`, {
          cache: 'no-store',
        });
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

  const eligibleEntries = useMemo(
    () =>
      flatEntries.filter(
        (entry) => entry.assignment_id !== null && !entry.bill && entry.expected_items.length > 0
      ),
    [flatEntries]
  );

  useEffect(() => {
    if (!generateOpen || !autoSelectPending || loading) return;
    setSelectedAssignments(
      new Set(eligibleEntries.map((entry) => entry.assignment_id as number))
    );
    setAutoSelectPending(false);
  }, [generateOpen, autoSelectPending, loading, eligibleEntries]);

  function changePeriod(nextMonth: number, nextYear: number) {
    setMonth(nextMonth);
    setYear(nextYear);
  }

  function openGenerateModal(presetAssignmentId: number | null = null) {
    setGenerateError('');
    setGenerateMonth(month);
    setGenerateYear(year);
    setGenerateDueDate(period?.default_due_date ?? defaultDueDateFor(year, month));
    if (presetAssignmentId !== null) {
      setSelectedAssignments(new Set([presetAssignmentId]));
    } else {
      setSelectedAssignments(
        new Set(eligibleEntries.map((entry) => entry.assignment_id as number))
      );
    }
    setGenerateOpen(true);
  }

  function changeGeneratePeriod(nextMonth: number, nextYear: number) {
    setGenerateMonth(nextMonth);
    setGenerateYear(nextYear);
    setGenerateDueDate(defaultDueDateFor(nextYear, nextMonth));
    setSelectedAssignments(new Set());
    setAutoSelectPending(true);
    changePeriod(nextMonth, nextYear);
  }

  function toggleAssignment(id: number) {
    setSelectedAssignments((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const selectedTotal = useMemo(
    () =>
      flatEntries
        .filter((entry) => entry.assignment_id !== null && selectedAssignments.has(entry.assignment_id))
        .reduce((sum, entry) => sum + entry.expected_total, 0),
    [flatEntries, selectedAssignments]
  );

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
      await load(generateMonth, generateYear, true);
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
  }

  function addChargeItem() {
    const charge = charges.find((item) => String(item.charge_id) === addChargeId);
    if (!charge || !editingBill) return;
    const rate = calculateMaintenanceChargeAmount(
      charge,
      editingBill.bhk ?? 2,
      editingBill.occupancy_type,
      editingBill.two_wheeler_count,
      editingBill.four_wheeler_count
    );
    setEditItems((prev) => [
      ...prev,
      {
        key: `new-${charge.charge_id}-${Date.now()}`,
        charge_id: charge.charge_id,
        charge_name: charge.charge_name,
        quantity: 1,
        rate,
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
      await load(month, year, true);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Could not update bill.');
    } finally {
      setSavingEdit(false);
    }
  }

  const totals = useMemo(() => {
    const totalBilled = bills.reduce((sum, bill) => sum + bill.total_amount, 0);
    const totalPaid = bills.reduce((sum, bill) => sum + bill.paid_amount, 0);
    const outstanding = bills
      .filter((bill) => bill.status !== 'Paid')
      .reduce((sum, bill) => sum + Math.max(0, bill.total_amount - bill.paid_amount), 0);
    return {
      totalBilled,
      totalPaid,
      outstanding,
      paidCount: bills.filter((bill) => bill.status === 'Paid').length,
      overdueCount: bills.filter((bill) => bill.status === 'Overdue').length,
      unpaidCount: bills.filter((bill) => bill.status !== 'Paid').length,
      pendingGeneration: eligibleEntries.length,
    };
  }, [bills, eligibleEntries]);

  const visible = useMemo(
    () => bills.filter((bill) => filter === 'All' || bill.status === filter),
    [bills, filter]
  );

  const editBase = useMemo(
    () => roundMoney(editItems.reduce((sum, item) => sum + Number(item.quantity || 0) * Number(item.rate || 0), 0)),
    [editItems]
  );
  const editTotal = useMemo(() => roundMoney(editBase + Number(editLateFee || 0)), [editBase, editLateFee]);

  return (
    <div>
      <PageHeader
        title="Bills & Dues"
        description="Generate monthly maintenance bills for individual flats or all flats, edit charges before finalizing, and track dues."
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
              onClick={() => openGenerateModal()}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#2563EB] text-sm font-medium text-white hover:bg-blue-700"
            >
              <Plus className="w-4 h-4" /> Generate Monthly Bills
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

      <div className="bg-white rounded-xl border border-slate-200 p-4 mb-5 flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Billing month</label>
            <select
              value={month}
              onChange={(e) => changePeriod(Number(e.target.value), year)}
              className="min-w-[150px] px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
            >
              {MONTH_NAMES.map((label, idx) => (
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
            <CalendarDays className="w-3.5 h-3.5" /> Viewing: {period?.label || `${MONTH_NAMES[month - 1]} ${year}`}
          </span>
          {refreshing && (
            <span className="inline-flex items-center gap-1.5 text-slate-500">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Updating...
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-blue-50 text-[#2563EB] flex items-center justify-center">
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Total Billed</p>
            <p className="text-lg font-semibold text-slate-900">{formatRupees(totals.totalBilled)}</p>
            <p className="text-[11px] text-slate-400">{bills.length} bills</p>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Approved Collections</p>
            <p className="text-lg font-semibold text-slate-900">{formatRupees(totals.totalPaid)}</p>
            <p className="text-[11px] text-slate-400">{totals.paidCount} bills paid</p>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Outstanding</p>
            <p className="text-lg font-semibold text-slate-900">{formatRupees(totals.outstanding)}</p>
            <p className="text-[11px] text-slate-400">{totals.unpaidCount} unpaid bills</p>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Pending Generation</p>
            <p className="text-lg font-semibold text-slate-900">{totals.pendingGeneration}</p>
            <p className="text-[11px] text-slate-400">Eligible flats for {period?.label || ''}</p>
          </div>
        </div>
      </div>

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
                All Flats & Residents · {period?.label || `${MONTH_NAMES[month - 1]} ${year}`}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Expected maintenance uses active database charges. Pending months show unpaid bills.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openGenerateModal()}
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
                              <p className="font-semibold text-slate-900">{formatRupees(entry.expected_total)}</p>
                              <div className="mt-1 space-y-0.5 text-[11px] text-slate-500">
                                {entry.expected_items.slice(0, 3).map((item) => (
                                  <p key={item.charge_id}>
                                    {item.charge_name}: {formatRupees(item.amount)}
                                  </p>
                                ))}
                                {entry.expected_items.length > 3 && (
                                  <p className="text-slate-400">+{entry.expected_items.length - 3} more</p>
                                )}
                              </div>
                            </>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          {currentBill ? (
                            <div className="space-y-1">
                              <StatusBadge status={currentBill.status} />
                              <p className="text-xs font-semibold text-slate-900">
                                {formatRupees(currentBill.total_amount)}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                Paid {formatRupees(currentBill.paid_amount)} · Due {formatDate(currentBill.due_date)}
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
                                  {formatRupees(pending.outstanding)}
                                </p>
                              ))}
                              <p className="text-xs font-semibold text-red-600 pt-0.5">
                                Total: {formatRupees(entry.pending_total)}
                              </p>
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          {currentBill ? (
                            <button
                              type="button"
                              onClick={() => {
                                const fullBill = bills.find((bill) => bill.bill_id === currentBill.bill_id);
                                if (fullBill) openEditModal(fullBill);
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
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563EB] text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-40"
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
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center gap-2">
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
                {key} ({key === 'All' ? bills.length : bills.filter((bill) => bill.status === key).length})
              </button>
            ))}
          </div>
          {loading && bills.length === 0 ? (
            <div className="p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading bills...
            </div>
          ) : visible.length === 0 ? (
            <div className="p-12 text-center">
              <Receipt className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="mt-3 text-sm font-semibold text-slate-900">No {filter.toLowerCase()} bills</h3>
              <p className="text-xs text-slate-500 mt-1">
                Generate monthly bills from the Flat Billing tab or the Generate button.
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
                    <th className="text-right font-medium px-4 py-3">Interest</th>
                    <th className="text-right font-medium px-4 py-3">Total</th>
                    <th className="text-right font-medium px-4 py-3">Paid</th>
                    <th className="text-left font-medium px-4 py-3">Status</th>
                    <th className="text-right font-medium px-5 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visible.map((bill) => {
                    const isOpen = expanded === bill.bill_id;
                    return (
                      <BillRow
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

      {generateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-3xl max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Generate Monthly Bills</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select flats to generate bills for the selected month. Existing bills are skipped.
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
                      {MONTH_NAMES.map((label, idx) => (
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
                      onChange={(e) =>
                        changeGeneratePeriod(generateMonth, Number(e.target.value) || generateYear)
                      }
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
                    {period?.label} · {eligibleEntries.length} eligible flat
                    {eligibleEntries.length === 1 ? '' : 's'} without a bill
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedAssignments(
                          new Set(eligibleEntries.map((entry) => entry.assignment_id as number))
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
                            <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-4 gap-2">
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
                                  {entry.assignment_id ? formatRupees(entry.expected_total) : '—'}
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
                                    Pending: {formatRupees(entry.pending_total)}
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
              </div>
              <div className="px-5 py-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-slate-600">
                  <span className="font-semibold text-slate-900">{selectedAssignments.size}</span> flat
                  {selectedAssignments.size === 1 ? '' : 's'} selected · Expected total{' '}
                  <span className="font-semibold text-slate-900">{formatRupees(selectedTotal)}</span>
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
                    disabled={generating || selectedAssignments.size === 0}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <CalendarDays className="w-4 h-4" />}
                    {generating ? 'Generating...' : 'Generate Bills'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-2xl max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Edit Bill #{editingBill.bill_id}</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {editingBill.flat_label} · {editingBill.resident_name} ·{' '}
                  {MONTH_NAMES[editingBill.billing_month - 1]} {editingBill.billing_year}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingBill(null)}
                disabled={savingEdit}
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
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Interest on Default Dues (₹)
                    </label>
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
                            {charge.charge_name} (
                            {formatRupees(
                              calculateMaintenanceChargeAmount(
                                charge,
                                editingBill?.bhk ?? 2,
                                editingBill?.occupancy_type ?? 'Owner',
                                editingBill?.two_wheeler_count ?? 0,
                                editingBill?.four_wheeler_count ?? 0
                              )
                            )}
                            )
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
                      No line items. Add a charge or keep only the interest amount.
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
                                      prev.map((row, index) =>
                                        index === idx ? { ...row, quantity: Number(e.target.value) } : row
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
                                      prev.map((row, index) =>
                                        index === idx ? { ...row, rate: Number(e.target.value) } : row
                                      )
                                    )
                                  }
                                  className="w-full px-2 py-1 rounded border border-slate-300 text-right"
                                />
                              </td>
                              <td className="px-3 py-2 text-right font-medium text-slate-800">
                                {formatRupees(roundMoney(Number(item.quantity || 0) * Number(item.rate || 0)))}
                              </td>
                              <td className="px-2 py-2 text-center">
                                <button
                                  type="button"
                                  onClick={() => setEditItems((prev) => prev.filter((_, index) => index !== idx))}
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
                    Base: <strong className="text-slate-900">{formatRupees(editBase)}</strong> · Interest:{' '}
                    <strong className="text-slate-900">{formatRupees(Number(editLateFee || 0))}</strong>
                  </span>
                  <span className="font-semibold text-slate-900">Total: {formatRupees(editTotal)}</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Approved payments: {formatRupees(editingBill.paid_amount)}. Total cannot be less than approved payments.
                </p>
              </div>
              <div className="px-5 py-4 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingBill(null)}
                  disabled={savingEdit}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {savingEdit && <Loader2 className="w-4 h-4 animate-spin" />}
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function BillRow({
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
          {MONTH_NAMES[bill.billing_month - 1]} {bill.billing_year}
        </td>
        <td className="px-4 py-3.5 text-slate-600">{formatDate(bill.due_date)}</td>
        <td className="px-4 py-3.5 text-right text-slate-700">{formatRupees(bill.base_amount)}</td>
        <td className="px-4 py-3.5 text-right text-slate-700">{formatRupees(bill.late_fee)}</td>
        <td className="px-4 py-3.5 text-right font-semibold text-slate-900">{formatRupees(bill.total_amount)}</td>
        <td className="px-4 py-3.5 text-right text-slate-700">{formatRupees(bill.paid_amount)}</td>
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
                        <td className="px-3 py-2 text-right text-slate-600">{formatRupees(item.rate)}</td>
                        <td className="px-3 py-2 text-right font-medium text-slate-800">
                          {formatRupees(item.amount)}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50">
                      <td colSpan={3} className="px-3 py-2 text-right font-semibold text-slate-700">
                        Base total
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-slate-900">
                        {formatRupees(bill.base_amount)}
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
