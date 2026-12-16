'use client';

import { useEffect, useState } from 'react';
import { Save, Calculator, CheckCircle2 } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { InterestRule } from '@/lib/super-admin/types';
import { calculateSimpleInterestPaise, formatINR, rupeesToPaise } from '@/lib/super-admin/money';

export function InterestSettingsClient() {
  const [rules, setRules] = useState<InterestRule[]>([]);
  const [enabled, setEnabled] = useState(false);
  const [annualRatePercent, setAnnualRatePercent] = useState(0);
  const [calculationMethod, setCalculationMethod] = useState<'SIMPLE' | 'DAILY_PRO_RATA' | 'MONTHLY'>('SIMPLE');
  const [calculationFrequency, setCalculationFrequency] = useState<'DAILY' | 'MONTHLY'>('DAILY');
  const [gracePeriodDays, setGracePeriodDays] = useState(0);
  const [interestStartDate, setInterestStartDate] = useState('');
  const [eligibleBalanceRupees, setEligibleBalanceRupees] = useState(0);
  const [maxInterestCapRupees, setMaxInterestCapRupees] = useState(0);
  const [roundingMethod, setRoundingMethod] = useState<'NEAREST_RUPEE' | 'ROUND_UP' | 'EXACT_PAISE'>('NEAREST_RUPEE');
  const [effectiveDate, setEffectiveDate] = useState('');
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  // One-time monthly penalty after 15th
  const [latePenaltyEnabled, setLatePenaltyEnabled] = useState(false);
  const [latePenaltyDueDay, setLatePenaltyDueDay] = useState(15);
  const [latePenaltyAmountRupees, setLatePenaltyAmountRupees] = useState(0);

  // Preview inputs
  const [samplePrincipal, setSamplePrincipal] = useState(0);
  const [sampleDays, setSampleDays] = useState(0);

  async function loadRules() {
    try {
      const res = await fetch('/api/super-admin/interest-settings');
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not load interest settings.');
        return;
      }
      setRules(data.rules || []);
    } catch {
      setError('Network error while loading interest settings.');
    }
  }

  useEffect(() => {
    let active = true;
    fetch('/api/super-admin/interest-settings')
      .then(async (response) => ({ response, data: await response.json() }))
      .then(({ response, data }) => {
        if (!active) return;
        if (!response.ok) {
          setError(data.error || 'Could not load interest settings.');
          return;
        }
        setRules(data.rules || []);
        const currentRule = data.rules?.find((rule: InterestRule) => rule.status === 'ACTIVE');
        if (currentRule) {
          setEnabled(currentRule.enabled);
          setAnnualRatePercent(currentRule.annualRateBps / 100);
          setCalculationMethod(currentRule.calculationMethod);
          setCalculationFrequency(currentRule.calculationFrequency);
          setGracePeriodDays(currentRule.gracePeriodDays);
          setInterestStartDate(currentRule.interestStartDate);
          setEligibleBalanceRupees(currentRule.eligibleBalancePaise / 100);
          setMaxInterestCapRupees(
            currentRule.maxInterestCapPaise === null ? 0 : currentRule.maxInterestCapPaise / 100
          );
          setRoundingMethod(currentRule.roundingMethod);
          setEffectiveDate(currentRule.effectiveDate);
        }
        if (data.latePenalty) {
          setLatePenaltyEnabled(data.latePenalty.enabled);
          setLatePenaltyDueDay(data.latePenalty.dueDay);
          setLatePenaltyAmountRupees(data.latePenalty.amountPaise / 100);
        }
      })
      .catch(() => {
        if (active) setError('Network error while loading interest settings.');
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const res = await fetch('/api/super-admin/interest-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled,
          annualRatePercent: Number(annualRatePercent),
          calculationMethod,
          calculationFrequency,
          gracePeriodDays: Number(gracePeriodDays),
          interestStartDate,
          eligibleBalanceRupees: Number(eligibleBalanceRupees),
          maxInterestCapRupees: Number(maxInterestCapRupees),
          roundingMethod,
          effectiveDate,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save interest configuration.');
      setToast('New interest configuration saved and activated for future billing.');
      await loadRules();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Network error while saving interest settings.');
    }
  }

  async function savePenalty() {
    setError('');
    try {
      const res = await fetch('/api/super-admin/interest-settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled: latePenaltyEnabled,
          dueDay: Number(latePenaltyDueDay),
          amountRupees: Number(latePenaltyAmountRupees),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save late penalty rule.');
      setToast('Late penalty rule saved and will apply to payments recorded after the due day.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Network error while saving late penalty rule.');
    }
  }

  const previewInterestPaise = enabled
    ? calculateSimpleInterestPaise(
        rupeesToPaise(samplePrincipal),
        Math.round(annualRatePercent * 100),
        sampleDays,
        roundingMethod,
        rupeesToPaise(maxInterestCapRupees)
      )
    : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Interest Settings"
        description="Configure late-payment interest rules. Historical finalized interest records are never silently recalculated."
      />

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <span>{error}</span>
        </div>
      )}

      {toast && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{toast}</span>
        </div>
      )}

      {/* One-time Late Penalty after 15th of every month */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              One-Time Monthly Late Penalty (After {latePenaltyDueDay}th of Every Month)
            </h3>
            <p className="text-xs text-slate-500">
              Automatically adds a one-time penalty amount if payment is made after the {latePenaltyDueDay}th of the month.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={latePenaltyEnabled}
              onChange={(e) => setLatePenaltyEnabled(e.target.checked)}
              className="w-4 h-4 accent-[#2563EB]"
            />
            Enabled
          </label>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Due Day of Month</label>
            <input
              type="number"
              min={1}
              max={28}
              value={latePenaltyDueDay}
              onChange={(e) => setLatePenaltyDueDay(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">One-Time Penalty Amount (₹)</label>
            <input
              type="number"
              min={0}
              value={latePenaltyAmountRupees}
              onChange={(e) => setLatePenaltyAmountRupees(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
            />
          </div>
          <button
            type="button"
            onClick={savePenalty}
            className="px-4 py-2 bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-medium rounded-lg cursor-pointer"
          >
            Save Penalty Rule
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleSave} className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Interest Configuration</h3>
              <p className="text-xs text-slate-500">Formula: Principal × Annual Rate × Days / 365</p>
            </div>
            <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#2563EB]"
              />
              Enable Interest
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Annual Rate (%)</label>
              <input
                type="number"
                step="0.1"
                min={0}
                max={100}
                value={annualRatePercent}
                onChange={(e) => setAnnualRatePercent(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Calculation Method</label>
              <select
                value={calculationMethod}
                onChange={(e) => setCalculationMethod(e.target.value as typeof calculationMethod)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              >
                <option value="SIMPLE">Simple Interest</option>
                <option value="DAILY_PRO_RATA">Daily Pro-Rata</option>
                <option value="MONTHLY">Monthly Calculation</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Frequency</label>
              <select
                value={calculationFrequency}
                onChange={(e) => setCalculationFrequency(e.target.value as typeof calculationFrequency)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              >
                <option value="DAILY">Daily</option>
                <option value="MONTHLY">Monthly</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Grace Period (Days)</label>
              <input
                type="number"
                min={0}
                value={gracePeriodDays}
                onChange={(e) => setGracePeriodDays(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Eligible Balance (₹)</label>
              <input
                type="number"
                min={0}
                value={eligibleBalanceRupees}
                onChange={(e) => setEligibleBalanceRupees(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Max Interest Cap (₹)</label>
              <input
                type="number"
                min={0}
                value={maxInterestCapRupees}
                onChange={(e) => setMaxInterestCapRupees(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Rounding Method</label>
              <select
                value={roundingMethod}
                onChange={(e) => setRoundingMethod(e.target.value as typeof roundingMethod)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              >
                <option value="NEAREST_RUPEE">Nearest Rupee</option>
                <option value="ROUND_UP">Round Up</option>
                <option value="EXACT_PAISE">Exact Paise</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Interest Start Date</label>
              <input
                type="date"
                value={interestStartDate}
                onChange={(e) => setInterestStartDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Effective Date</label>
              <input
                type="date"
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-medium rounded-lg cursor-pointer"
            >
              <Save className="w-4 h-4" /> Save Interest Configuration
            </button>
          </div>
        </form>

        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Calculator className="w-4 h-4 text-[#2563EB]" />
              <h3 className="text-sm font-semibold text-slate-900">Interest Preview</h3>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Principal (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={samplePrincipal}
                  onChange={(e) => setSamplePrincipal(Number(e.target.value))}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Overdue Days</label>
                <input
                  type="number"
                  min={0}
                  value={sampleDays}
                  onChange={(e) => setSampleDays(Number(e.target.value))}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-blue-50 border border-blue-200">
              <p className="text-xs text-blue-700">Calculated Interest</p>
              <p className="text-lg font-bold text-[#2563EB] mt-0.5">{formatINR(previewInterestPaise)}</p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Configuration History</h3>
            {rules.map((r) => (
              <div key={r.id} className="p-3 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-slate-800">
                    {(r.annualRateBps / 100).toFixed(2)}% p.a. • {r.calculationMethod}
                  </p>
                  <p className="text-[11px] text-slate-500">Effective: {r.effectiveDate}</p>
                </div>
                <StatusBadge status={r.status} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
