'use client';

import { useEffect, useMemo, useState } from 'react';
import { FileText, Plus, Eye, Send, X, Check } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatCard } from '@/components/super-admin/StatCard';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { ConfirmationDialog } from '@/components/super-admin/ConfirmationDialog';
import { formatINR } from '@/lib/super-admin/money';
import { BillStatus, MaintenanceBill, WingCode } from '@/lib/admin/types';

const MONTH_NAMES = [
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

export function BillingClient() {
  const [bills, setBills] = useState<MaintenanceBill[]>([]);

  async function loadBills() {
    try {
      const res = await fetch('/api/admin/billing');
      if (!res.ok) return;
      const data = await res.json();
      if (data?.bills && Array.isArray(data.bills) && data.bills.length > 0) {
        setBills(
          data.bills.map((b: Record<string, unknown>) => {
            const room = Array.isArray(b.rooms) ? b.rooms[0] : (b.rooms as Record<string, unknown> | null);
            const usr = Array.isArray(b.users) ? b.users[0] : (b.users as Record<string, unknown> | null);
            const wing = (room?.wing as WingCode) || 'A';
            const roomNum = String(room?.room_number || '101');
            const mIdx = Number(b.billing_month || 1) - 1;
            const mName = MONTH_NAMES[mIdx] || 'Month';
            const currentPaise = Number(b.maintenance_amount_paise || 0);
            const penaltyPaise = Number(b.late_penalty_paise || 0);
            return {
              id: String(b.id),
              billNumber: `BILL-${b.billing_year}-${String(b.billing_month).padStart(2, '0')}-${wing}${roomNum}`,
              flatId: String(b.room_id),
              flatNumber: `${wing}-${roomNum}`,
              wing,
              residentName: String(usr?.name || 'Unassigned'),
              billingMonth: `${mName} ${b.billing_year}`,
              issueDate: String(b.due_date || ''),
              dueDate: String(b.due_date || ''),
              items: [{ label: 'Monthly Maintenance', amountPaise: currentPaise }],
              currentChargePaise: currentPaise,
              previousDuesPaise: 0,
              interestPaise: penaltyPaise,
              adjustmentsPaise: 0,
              totalPayablePaise: currentPaise + penaltyPaise,
              paidPaise: Number(b.paid_amount_paise || 0),
              status: b.status === 'PAID' ? 'PAID' : 'ISSUED',
            } as MaintenanceBill;
          })
        );
      }
    } catch {
      // keep fallback
    }
  }

  useEffect(() => {
    let active = true;
    fetch('/api/admin/billing')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        if (data?.bills && Array.isArray(data.bills) && data.bills.length > 0) {
          setBills(
            data.bills.map((b: Record<string, unknown>) => {
              const room = Array.isArray(b.rooms)
                ? b.rooms[0]
                : (b.rooms as Record<string, unknown> | null);
              const usr = Array.isArray(b.users)
                ? b.users[0]
                : (b.users as Record<string, unknown> | null);
              const wing = (room?.wing as WingCode) || 'A';
              const roomNum = String(room?.room_number || '101');
              const mIdx = Number(b.billing_month || 1) - 1;
              const mName = MONTH_NAMES[mIdx] || 'Month';
              const currentPaise = Number(b.maintenance_amount_paise || 0);
              const penaltyPaise = Number(b.late_penalty_paise || 0);
              return {
                id: String(b.id),
                billNumber: `BILL-${b.billing_year}-${String(b.billing_month).padStart(2, '0')}-${wing}${roomNum}`,
                flatId: String(b.room_id),
                flatNumber: `${wing}-${roomNum}`,
                wing,
                residentName: String(usr?.name || 'Unassigned'),
                billingMonth: `${mName} ${b.billing_year}`,
                issueDate: String(b.due_date || ''),
                dueDate: String(b.due_date || ''),
                items: [{ label: 'Monthly Maintenance', amountPaise: currentPaise }],
                currentChargePaise: currentPaise,
                previousDuesPaise: 0,
                interestPaise: penaltyPaise,
                adjustmentsPaise: 0,
                totalPayablePaise: currentPaise + penaltyPaise,
                paidPaise: Number(b.paid_amount_paise || 0),
                status: b.status === 'PAID' ? 'PAID' : 'ISSUED',
              } as MaintenanceBill;
            })
          );
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const [wingFilter, setWingFilter] = useState<'ALL' | WingCode>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | BillStatus>('ALL');
  const [selectedBill, setSelectedBill] = useState<MaintenanceBill | null>(null);
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [confirmIssueBill, setConfirmIssueBill] = useState<MaintenanceBill | null>(null);
  const [genMonth, setGenMonth] = useState('');
  const [genYear, setGenYear] = useState('');
  const [genScope, setGenScope] = useState('');
  const [genDueDate, setGenDueDate] = useState('');
  const [notice, setNotice] = useState('');

  const filtered = useMemo(() => {
    return bills.filter((b) => {
      if (wingFilter !== 'ALL' && b.wing !== wingFilter) return false;
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      return true;
    });
  }, [bills, wingFilter, statusFilter]);

  function handleIssueDraft(bill: MaintenanceBill) {
    setBills((prev) =>
      prev.map((b) => (b.id === bill.id ? { ...b, status: 'ISSUED' } : b))
    );
    setConfirmIssueBill(null);
    setNotice(`Bill ${bill.billNumber} marked as Issued (Static preview).`);
    setTimeout(() => setNotice(''), 3500);
  }

  async function handleGeneratePreview(e: React.FormEvent) {
    e.preventDefault();
    if (!genMonth || !genYear || !genScope || !genDueDate) return;
    const monthNumber = MONTH_NAMES.indexOf(genMonth) + 1;
    const wingParam =
      genScope === 'WING_A' ? 'A' : genScope === 'WING_B' ? 'B' : genScope === 'WING_C' ? 'C' : 'ALL';

    const res = await fetch('/api/admin/billing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        billingYear: Number(genYear),
        billingMonth: monthNumber,
        dueDate: genDueDate,
        wing: wingParam,
      }),
    });
    const data = await res.json();
    setShowGenerateModal(false);
    if (res.ok) {
      setNotice(`Generated ${data.inserted ?? 0} bills for ${genMonth} ${genYear} in Supabase.`);
      loadBills();
    } else {
      setNotice(data.error || 'Failed to generate bills.');
    }
    setTimeout(() => setNotice(''), 4000);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Monthly Maintenance Bills"
        description="Check monthly bills for all flats, view charge details, and send new bills (Sample Data)"
        actions={
          <button
            type="button"
            onClick={() => setShowGenerateModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-medium hover:bg-blue-700 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Send Monthly Bills
          </button>
        }
      />

      {notice && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
          <Check className="w-4 h-4 shrink-0" />
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Bills" value={bills.length} subtitle="From Supabase" icon={FileText} tone="blue" />
        <StatCard
          title="Paid Bills"
          value={bills.filter((b) => b.status === 'PAID').length}
          subtitle="Settled"
          icon={FileText}
          tone="emerald"
        />
        <StatCard
          title="Issued / Pending"
          value={bills.filter((b) => b.status === 'ISSUED' || b.status === 'PARTIALLY_PAID').length}
          subtitle="Awaiting payment"
          icon={FileText}
          tone="amber"
        />
        <StatCard
          title="Overdue Bills"
          value={bills.filter((b) => b.status === 'OVERDUE').length}
          subtitle="Past due date"
          icon={FileText}
          tone="red"
        />
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center gap-3">
        <select
          value={wingFilter}
          onChange={(e) => setWingFilter(e.target.value as 'ALL' | WingCode)}
          className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 bg-white"
        >
          <option value="ALL">All Wings</option>
          <option value="A">Wing A</option>
          <option value="B">Wing B</option>
          <option value="C">Wing C</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | BillStatus)}
          className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 bg-white"
        >
          <option value="ALL">All Statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="ISSUED">Issued</option>
          <option value="PARTIALLY_PAID">Partially Paid</option>
          <option value="PAID">Paid</option>
          <option value="OVERDUE">Overdue</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      {/* Bills Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500 uppercase">
                <th className="py-3 px-4">Bill Number</th>
                <th className="py-3 px-4">Flat</th>
                <th className="py-3 px-4">Resident</th>
                <th className="py-3 px-4">Month</th>
                <th className="py-3 px-4 text-right">Current</th>
                <th className="py-3 px-4 text-right">Prev. Dues + Int.</th>
                <th className="py-3 px-4 text-right">Total Payable</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((bill) => (
                <tr key={bill.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-medium text-slate-900">{bill.billNumber}</td>
                  <td className="py-3 px-4 text-slate-700">{bill.flatNumber}</td>
                  <td className="py-3 px-4 text-slate-700">{bill.residentName}</td>
                  <td className="py-3 px-4 text-slate-500 text-xs">{bill.billingMonth}</td>
                  <td className="py-3 px-4 text-right text-slate-700">
                    {formatINR(bill.currentChargePaise)}
                  </td>
                  <td className="py-3 px-4 text-right text-slate-500">
                    {formatINR(bill.previousDuesPaise + bill.interestPaise)}
                  </td>
                  <td className="py-3 px-4 text-right font-semibold text-slate-900">
                    {formatINR(bill.totalPayablePaise)}
                  </td>
                  <td className="py-3 px-4">
                    <StatusBadge status={bill.status} />
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setSelectedBill(bill)}
                        className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#2563EB] cursor-pointer"
                        title="View bill breakdown"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      {bill.status === 'DRAFT' && (
                        <button
                          type="button"
                          onClick={() => setConfirmIssueBill(bill)}
                          className="p-1.5 rounded-lg text-[#2563EB] hover:bg-blue-50 cursor-pointer"
                          title="Issue draft bill"
                        >
                          <Send className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Individual Bill Detail Modal */}
      {selectedBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">{selectedBill.billNumber}</h3>
                <p className="text-xs text-slate-500">
                  Flat {selectedBill.flatNumber} · {selectedBill.residentName} ·{' '}
                  {selectedBill.billingMonth}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBill(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <p className="font-semibold text-slate-700 uppercase">Charge Breakdown</p>
              {selectedBill.items.map((item) => (
                <div key={item.label} className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">{item.label}</span>
                  <span className="font-medium text-slate-900">{formatINR(item.amountPaise)}</span>
                </div>
              ))}
              {selectedBill.previousDuesPaise > 0 && (
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-600">Previous Outstanding Dues</span>
                  <span className="font-medium text-slate-900">
                    {formatINR(selectedBill.previousDuesPaise)}
                  </span>
                </div>
              )}
              {selectedBill.interestPaise > 0 && (
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-red-600">Overdue Interest</span>
                  <span className="font-medium text-red-600">
                    {formatINR(selectedBill.interestPaise)}
                  </span>
                </div>
              )}
              {selectedBill.adjustmentsPaise !== 0 && (
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-emerald-700">Adjustments / Credits</span>
                  <span className="font-medium text-emerald-700">
                    {formatINR(selectedBill.adjustmentsPaise)}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-2 text-sm font-semibold text-slate-900">
                <span>Total Payable</span>
                <span>{formatINR(selectedBill.totalPayablePaise)}</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 text-xs text-slate-500">
              <span>Due Date: {selectedBill.dueDate}</span>
              <StatusBadge status={selectedBill.status} />
            </div>
          </div>
        </div>
      )}

      {/* Generate Bills Modal */}
      {showGenerateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <form
            onSubmit={handleGeneratePreview}
            className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Generate Monthly Bills</h3>
              <button
                type="button"
                onClick={() => setShowGenerateModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Bills are calculated using society-approved maintenance and interest rules configured
              by the Super Admin.
            </p>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Billing Month
                  </label>
                  <select
                    value={genMonth}
                    onChange={(e) => setGenMonth(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                    required
                  >
                    <option value="">Select month</option>
                    {[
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
                    ].map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Billing Year
                  </label>
                  <select
                    value={genYear}
                    onChange={(e) => setGenYear(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                    required
                  >
                    <option value="">Select year</option>
                    {['2024', '2025', '2026', '2027', '2028'].map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Target Flats
                </label>
                <select
                  value={genScope}
                  onChange={(e) => setGenScope(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                  required
                >
                  <option value="">Select target flats</option>
                  <option value="ALL">All Flats (84 flats)</option>
                  <option value="WING_A">Wing A (28 flats)</option>
                  <option value="WING_B">Wing B (28 flats)</option>
                  <option value="WING_C">Wing C (28 flats)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Due Date</label>
                <input
                  type="date"
                  value={genDueDate}
                  onChange={(e) => setGenDueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  required
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowGenerateModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-medium hover:bg-blue-700 cursor-pointer"
              >
                Preview Draft Bills
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(confirmIssueBill)}
        title="Issue Maintenance Bill"
        message={`Issue ${confirmIssueBill?.billNumber} for Flat ${confirmIssueBill?.flatNumber}? Once issued, bill amounts cannot be silently edited.`}
        confirmLabel="Issue Bill"
        onConfirm={() => confirmIssueBill && handleIssueDraft(confirmIssueBill)}
        onCancel={() => setConfirmIssueBill(null)}
      />
    </div>
  );
}
