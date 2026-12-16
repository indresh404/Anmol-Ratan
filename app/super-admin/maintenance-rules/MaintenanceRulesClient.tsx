'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  History,
  Loader2,
  Plus,
  Power,
  RefreshCw,
  TrendingUp,
  X,
} from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { formatINR } from '@/lib/super-admin/money';

interface Charge {
  charge_id: number;
  charge_name: string;
  charge_type: 'Common' | 'Dependent';
  calculation_type: 'Fixed_Per_Flat' | 'Per_BHK' | 'Per_Vehicle';
  rate: number;
  is_active: boolean;
  effective_from: string;
  effective_until: string | null;
  created_at: string;
}

const CALC_LABEL: Record<Charge['calculation_type'], string> = {
  Fixed_Per_Flat: 'Fixed per flat',
  Per_BHK: 'Per BHK',
  Per_Vehicle: 'Per vehicle',
};

function todayString(): string {
  return new Date().toISOString().slice(0, 10);
}

function nextDay(date: string): string {
  const d = new Date(`${date}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export function MaintenanceRulesClient() {
  const [charges, setCharges] = useState<Charge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [chargeType, setChargeType] = useState<'Common' | 'Dependent'>('Common');
  const [calcType, setCalcType] = useState<Charge['calculation_type']>('Fixed_Per_Flat');
  const [rate, setRate] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState(todayString());
  const [active, setActive] = useState(true);

  const [revising, setRevising] = useState<Charge | null>(null);
  const [newRate, setNewRate] = useState('');
  const [reviseFrom, setReviseFrom] = useState(todayString());

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/super-admin/charges', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to load charges.');
      setCharges((json.charges ?? []) as Charge[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load charges.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const activeCount = useMemo(() => charges.filter((c) => c.is_active).length, [charges]);
  const activeNames = useMemo(
    () => new Set(charges.filter((c) => c.is_active).map((c) => c.charge_name.toLowerCase())).size,
    [charges]
  );

  function openAdd() {
    setName('');
    setChargeType('Common');
    setCalcType('Fixed_Per_Flat');
    setRate('');
    setEffectiveFrom(todayString());
    setActive(true);
    setFormError('');
    setAddOpen(true);
  }

  function openRevise(charge: Charge) {
    setRevising(charge);
    setNewRate(String(charge.rate));
    const suggested = todayString();
    setReviseFrom(suggested > charge.effective_from ? suggested : nextDay(charge.effective_from));
    setFormError('');
  }

  async function submitAdd(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const res = await fetch('/api/super-admin/charges', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          charge_name: name,
          charge_type: chargeType,
          calculation_type: calcType,
          rate,
          effective_from: effectiveFrom,
          is_active: active,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Could not save charge.');
      setAddOpen(false);
      setNotice('Maintenance charge category added.');
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save charge.');
    } finally {
      setSaving(false);
    }
  }

  async function submitRevise(e: React.FormEvent) {
    e.preventDefault();
    if (!revising) return;
    setSaving(true);
    setFormError('');
    try {
      const res = await fetch('/api/super-admin/charges', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          charge_name: revising.charge_name,
          charge_type: revising.charge_type,
          calculation_type: revising.calculation_type,
          rate: newRate,
          effective_from: reviseFrom,
          is_active: true,
          previous_charge_id: revising.charge_id,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Could not revise rate.');
      setRevising(null);
      setNotice(
        `New rate for ${revising.charge_name} saved effective ${reviseFrom}. Previous rate remains in history.`
      );
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not revise rate.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(charge: Charge) {
    setBusyId(charge.charge_id);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/super-admin/charges', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ charge_id: charge.charge_id, is_active: !charge.is_active }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Could not update charge.');
      setNotice(
        `${charge.charge_name} (${charge.effective_from}) ${!charge.is_active ? 'activated' : 'deactivated'}.`
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update charge.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Maintenance Charges"
        description="Configure common and dependent charges. Rate changes create a new effective record so old bills stay unchanged."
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
              onClick={openAdd}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#2563EB] text-sm font-medium text-white hover:bg-blue-700"
            >
              <Plus className="w-4 h-4" /> Add Charge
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

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-blue-50 text-[#2563EB] flex items-center justify-center">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Active Rate Records</p>
            <p className="text-xl font-semibold text-slate-900">{activeCount}</p>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Charge Categories with Active Rates</p>
            <p className="text-xl font-semibold text-slate-900">{activeNames}</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-start gap-2">
          <History className="w-4 h-4 text-slate-400 mt-0.5" />
          <p className="text-xs text-slate-500 leading-relaxed">
            Rates are historical. Use <span className="font-medium text-slate-700">Revise Rate</span> to close the
            current record and add a new effective rate. Deactivated records are ignored when generating new bills.
          </p>
        </div>

        {loading && charges.length === 0 ? (
          <div className="p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading charges...
          </div>
        ) : charges.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">No charges configured</h3>
            <p className="text-xs text-slate-500 mt-1">Add a charge category to start generating bills.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="text-left font-medium px-5 py-3">Charge</th>
                  <th className="text-left font-medium px-4 py-3">Type</th>
                  <th className="text-left font-medium px-4 py-3">Calculation</th>
                  <th className="text-right font-medium px-4 py-3">Rate</th>
                  <th className="text-left font-medium px-4 py-3">Effective Period</th>
                  <th className="text-left font-medium px-4 py-3">Status</th>
                  <th className="text-right font-medium px-5 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {charges.map((c) => (
                  <tr key={c.charge_id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5 font-medium text-slate-900">{c.charge_name}</td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-md text-xs font-medium ${
                          c.charge_type === 'Common'
                            ? 'bg-slate-100 text-slate-700'
                            : 'bg-violet-50 text-violet-700'
                        }`}
                      >
                        {c.charge_type}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{CALC_LABEL[c.calculation_type]}</td>
                    <td className="px-4 py-3.5 text-right font-semibold text-slate-900">
                      {formatINR(c.rate)}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                      {c.effective_from} → {c.effective_until ?? 'ongoing'}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={c.is_active ? 'Active' : 'Inactive'} />
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openRevise(c)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <TrendingUp className="w-3.5 h-3.5" /> Revise Rate
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleActive(c)}
                          disabled={busyId === c.charge_id}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium disabled:opacity-50 ${
                            c.is_active
                              ? 'border-red-200 text-red-600 hover:bg-red-50'
                              : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          {busyId === c.charge_id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Power className="w-3.5 h-3.5" />
                          )}
                          {c.is_active ? 'Deactivate' : 'Activate'}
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

      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Add Maintenance Charge</h2>
                <p className="text-xs text-slate-500 mt-0.5">Define a new charge category and its rate.</p>
              </div>
              <button type="button" onClick={() => setAddOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={submitAdd} className="p-5 space-y-4">
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {formError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Charge name</label>
                <input
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                  placeholder="e.g. Sink Fund"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Charge type</label>
                  <select
                    value={chargeType}
                    onChange={(e) => setChargeType(e.target.value as 'Common' | 'Dependent')}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                  >
                    <option value="Common">Common</option>
                    <option value="Dependent">Dependent</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Calculation</label>
                  <select
                    value={calcType}
                    onChange={(e) => setCalcType(e.target.value as Charge['calculation_type'])}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                  >
                    <option value="Fixed_Per_Flat">Fixed per flat</option>
                    <option value="Per_BHK">Per BHK</option>
                    <option value="Per_Vehicle">Per vehicle</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Rate (₹)</label>
                  <input
                    required
                    type="number"
                    min={0}
                    step="0.01"
                    value={rate}
                    onChange={(e) => setRate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                    placeholder="300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Effective from</label>
                  <input
                    required
                    type="date"
                    value={effectiveFrom}
                    onChange={(e) => setEffectiveFrom(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Active for new bills
              </label>
              {calcType === 'Per_Vehicle' && (
                <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                  For vehicle charges, include &quot;Two&quot;/&quot;2&quot; or &quot;Four&quot;/&quot;4&quot; in the charge
                  name so bill generation uses the correct vehicle count.
                </p>
              )}
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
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
                  Add Charge
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {revising && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Revise Rate</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {revising.charge_name} · current rate {formatINR(revising.rate)}
                </p>
              </div>
              <button type="button" onClick={() => setRevising(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={submitRevise} className="p-5 space-y-4">
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {formError}
                </div>
              )}
              <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                The existing rate record will end the day before the new effective date and remain preserved for
                historical bills.
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">New rate (₹)</label>
                  <input
                    required
                    type="number"
                    min={0}
                    step="0.01"
                    value={newRate}
                    onChange={(e) => setNewRate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Effective from</label>
                  <input
                    required
                    type="date"
                    min={nextDay(revising.effective_from)}
                    value={reviseFrom}
                    onChange={(e) => setReviseFrom(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRevising(null)}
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
                  Save New Rate
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
