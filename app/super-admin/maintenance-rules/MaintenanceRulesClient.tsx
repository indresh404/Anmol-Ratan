'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, Plus, Power, Calculator, Info } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { ChargeType, MaintenanceRule } from '@/lib/super-admin/types';
import { formatINR } from '@/lib/super-admin/money';
import { InterestSettingsClient } from '../interest-settings/InterestSettingsClient';

export function MaintenanceRulesClient() {
  const [section, setSection] = useState<'rules' | 'penalty'>('rules');
  const [rules, setRules] = useState<MaintenanceRule[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [ruleName, setRuleName] = useState('');
  const [chargeType, setChargeType] = useState<ChargeType>('FIXED');
  const [applicableBhk, setApplicableBhk] = useState('ALL');
  const [occupancyCategory, setOccupancyCategory] = useState<'ALL' | 'OWNER' | 'NON_OWNER'>('ALL');
  const [amountRupees, setAmountRupees] = useState(0);
  const [frequency, setFrequency] = useState<'MONTHLY' | 'QUARTERLY' | 'ONE_TIME'>('MONTHLY');
  const [effectiveDate, setEffectiveDate] = useState('');
  const [applicableWings, setApplicableWings] = useState('ALL');
  const [description, setDescription] = useState('');

  // Preview state
  const [previewBhk, setPreviewBhk] = useState('2BHK');
  const [previewOccupancy, setPreviewOccupancy] = useState<'OWNER' | 'NON_OWNER'>('OWNER');
  const [preview2W, setPreview2W] = useState(1);
  const [preview4W, setPreview4W] = useState(1);

  async function loadRules() {
    setError('');
    try {
      const res = await fetch('/api/super-admin/maintenance-rules');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load maintenance rules.');
      setRules(data.rules || []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Network error while loading rules.');
    }
  }

  useEffect(() => {
    let active = true;
    fetch('/api/super-admin/maintenance-rules')
      .then(async (response) => ({ response, data: await response.json() }))
      .then(({ response, data }) => {
        if (!active) return;
        if (!response.ok) {
          setError(data.error || 'Could not load maintenance rules.');
          return;
        }
        setRules(data.rules || []);
      })
      .catch(() => {
        if (active) setError('Network error while loading rules.');
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await fetch('/api/super-admin/maintenance-rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ruleName,
          chargeType,
          applicableBhk,
          occupancyCategory,
          amountRupees: Number(amountRupees),
          frequency,
          effectiveDate,
          applicableWings,
          description,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save maintenance rule.');
      setRuleName('');
      setDescription('');
      await loadRules();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Network error while saving rule.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(id: string) {
    setError('');
    try {
      const res = await fetch('/api/super-admin/maintenance-rules', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not change rule status.');
      await loadRules();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Network error while updating rule.');
    }
  }

  // Live calculation preview using active rules
  const activeRules = rules.filter(
    (r) => r.status === 'ACTIVE' && (!r.occupancyCategory || r.occupancyCategory === 'ALL' || r.occupancyCategory === previewOccupancy)
  );
  const fixedPaise = activeRules
    .filter((r) => r.chargeType === 'FIXED')
    .reduce((sum, r) => sum + r.amountPaise, 0);
  const bhkPaise = activeRules
    .filter((r) => r.chargeType === 'BHK_BASED' && (r.applicableBhk === 'ALL' || r.applicableBhk === previewBhk))
    .reduce((sum, r) => sum + r.amountPaise, 0);
  const twoWPaise =
    activeRules
      .filter((r) => r.chargeType === 'TWO_WHEELER_PARKING')
      .reduce((sum, r) => sum + r.amountPaise, 0) * preview2W;
  const fourWPaise =
    activeRules
      .filter((r) => r.chargeType === 'FOUR_WHEELER_PARKING')
      .reduce((sum, r) => sum + r.amountPaise, 0) * preview4W;
  const additionalPaise = activeRules
    .filter((r) => r.chargeType === 'ADDITIONAL_RECURRING')
    .reduce((sum, r) => sum + r.amountPaise, 0);
  const discountPaise = activeRules
    .filter((r) => r.chargeType === 'DISCOUNT_EXEMPTION')
    .reduce((sum, r) => sum + r.amountPaise, 0);
  const totalPaise = fixedPaise + bhkPaise + twoWPaise + fourWPaise + additionalPaise - discountPaise;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Maintenance & Penalty"
        description="Configure maintenance rules and late-payment penalty/interest settings in one place."
      />

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      <div className="flex gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setSection('rules')}
          className={`px-4 py-2 text-sm font-medium rounded-lg cursor-pointer ${
            section === 'rules' ? 'bg-[#2563EB] text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Maintenance Rules
        </button>
        <button
          type="button"
          onClick={() => setSection('penalty')}
          className={`px-4 py-2 text-sm font-medium rounded-lg cursor-pointer ${
            section === 'penalty' ? 'bg-[#2563EB] text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Penalty & Interest Settings
        </button>
      </div>

      {section === 'penalty' ? (
        <InterestSettingsClient />
      ) : (
        <>

      <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 flex items-center gap-2.5 text-xs text-blue-800">
        <Info className="w-4 h-4 shrink-0" />
        <span>
          Previously generated bills retain their original charge breakdown and amounts. Updating or adding rules only applies from the effective date forward.
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleCreate} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 h-fit">
          <h3 className="text-sm font-semibold text-slate-900">Create Maintenance Rule</h3>
          <input
            type="text"
            required
            placeholder="Rule Name"
            value={ruleName}
            onChange={(e) => setRuleName(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
          />
          <select
            value={chargeType}
            onChange={(e) => setChargeType(e.target.value as ChargeType)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
          >
            <option value="FIXED">Fixed Charges</option>
            <option value="BHK_BASED">BHK-Based Charges</option>
            <option value="TWO_WHEELER_PARKING">Two-Wheeler Parking</option>
            <option value="FOUR_WHEELER_PARKING">Four-Wheeler Parking</option>
            <option value="ADDITIONAL_RECURRING">Additional Recurring</option>
            <option value="ONE_TIME">One-Time Charge</option>
            <option value="DISCOUNT_EXEMPTION">Discount / Exemption</option>
          </select>

          <div className="grid grid-cols-2 gap-3">
            <select
              value={applicableBhk}
              onChange={(e) => setApplicableBhk(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              <option value="ALL">All BHK</option>
              <option value="1BHK">1BHK</option>
              <option value="2BHK">2BHK</option>
              <option value="3BHK">3BHK</option>
              <option value="4BHK">4BHK</option>
            </select>
            <select
              value={occupancyCategory}
              onChange={(e) => setOccupancyCategory(e.target.value as 'ALL' | 'OWNER' | 'NON_OWNER')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              <option value="ALL">All (Owner & Rented)</option>
              <option value="OWNER">Owner Living</option>
              <option value="NON_OWNER">Non-Owner (Rented)</option>
            </select>
          </div>
          <div>
            <input
              type="number"
              min={0}
              required
              placeholder="Amount (₹)"
              value={amountRupees}
              onChange={(e) => setAmountRupees(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <select
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as typeof frequency)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              <option value="MONTHLY">Monthly</option>
              <option value="QUARTERLY">Quarterly</option>
              <option value="ONE_TIME">One-Time</option>
            </select>
            <input
              type="date"
              required
              value={effectiveDate}
              onChange={(e) => setEffectiveDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
            />
          </div>

          <input
            type="text"
            placeholder="Applicable Wings (e.g., ALL or A, B)"
            value={applicableWings}
            onChange={(e) => setApplicableWings(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
          />
          <textarea
            rows={2}
            placeholder="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
          />
          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#2563EB] text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> {saving ? 'Saving...' : 'Add Rule'}
          </button>
        </form>

        <div className="lg:col-span-2 space-y-6">
          {/* Calculation Preview */}
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Calculator className="w-4 h-4 text-[#2563EB]" />
                <h3 className="text-sm font-semibold text-slate-900">Maintenance Calculation Preview</h3>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <select
                  value={previewBhk}
                  onChange={(e) => setPreviewBhk(e.target.value)}
                  className="px-2 py-1 border border-slate-300 rounded bg-white text-slate-900"
                >
                  <option value="1BHK">1BHK</option>
                  <option value="2BHK">2BHK</option>
                  <option value="3BHK">3BHK</option>
                </select>
                <select
                  value={previewOccupancy}
                  onChange={(e) => setPreviewOccupancy(e.target.value as 'OWNER' | 'NON_OWNER')}
                  className="px-2 py-1 border border-slate-300 rounded bg-white text-slate-900"
                >
                  <option value="OWNER">Owner</option>
                  <option value="NON_OWNER">Non-Owner (Rent)</option>
                </select>
                <span>2W:</span>
                <input
                  type="number"
                  min={0}
                  value={preview2W}
                  onChange={(e) => setPreview2W(Number(e.target.value))}
                  className="w-12 px-2 py-1 border border-slate-300 rounded text-slate-900"
                />
                <span>4W:</span>
                <input
                  type="number"
                  min={0}
                  value={preview4W}
                  onChange={(e) => setPreview4W(Number(e.target.value))}
                  className="w-12 px-2 py-1 border border-slate-300 rounded text-slate-900"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50">
                <p className="text-slate-500">Fixed Charges</p>
                <p className="font-semibold text-slate-900 mt-0.5">{formatINR(fixedPaise)}</p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50">
                <p className="text-slate-500">BHK Charges ({previewBhk})</p>
                <p className="font-semibold text-slate-900 mt-0.5">{formatINR(bhkPaise)}</p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50">
                <p className="text-slate-500">Parking Charges</p>
                <p className="font-semibold text-slate-900 mt-0.5">{formatINR(twoWPaise + fourWPaise)}</p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50">
                <p className="text-slate-500">Additional Charges</p>
                <p className="font-semibold text-slate-900 mt-0.5">{formatINR(additionalPaise)}</p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50">
                <p className="text-slate-500">Approved Discounts</p>
                <p className="font-semibold text-emerald-700 mt-0.5">-{formatINR(discountPaise)}</p>
              </div>
              <div className="p-3 rounded-lg bg-blue-50 border border-blue-200">
                <p className="text-blue-700 font-medium">Total Maintenance</p>
                <p className="font-bold text-[#2563EB] text-sm mt-0.5">{formatINR(totalPaise)}</p>
              </div>
            </div>
          </div>

          {/* Rules Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Rule</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Effective</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rules.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{r.ruleName}</p>
                      <p className="text-xs text-slate-500">
                        BHK: {r.applicableBhk} • {r.occupancyCategory === 'OWNER' ? 'Owner' : r.occupancyCategory === 'NON_OWNER' ? 'Non-Owner (Rent)' : 'All'} • Wings: {r.applicableWings}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{r.chargeType.replace(/_/g, ' ')}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{formatINR(r.amountPaise)}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{r.effectiveDate}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggle(r.id)}
                        className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-[#2563EB] cursor-pointer"
                      >
                        <Power className="w-3.5 h-3.5" />
                        {r.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
