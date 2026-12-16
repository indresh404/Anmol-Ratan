'use client';

import { useEffect, useMemo, useState } from 'react';
import { Search, Eye, X } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { EmptyState } from '@/components/super-admin/EmptyState';
import { formatINR } from '@/lib/super-admin/money';
import { FinancialTransaction, PaymentMethod, WingCode } from '@/lib/admin/types';

export function FinancialHistoryClient() {
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [search, setSearch] = useState('');
  const [wing, setWing] = useState<'ALL' | WingCode>('ALL');
  const [method, setMethod] = useState<'ALL' | PaymentMethod>('ALL');
  const [status, setStatus] = useState<'ALL' | FinancialTransaction['status']>('ALL');
  const [selectedTxn, setSelectedTxn] = useState<FinancialTransaction | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/payments', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.payments) return;
        setTransactions(
          data.payments.map((p: Record<string, unknown>) => {
            const room = Array.isArray(p.rooms)
              ? p.rooms[0]
              : (p.rooms as Record<string, unknown> | null);
            const usr = Array.isArray(p.users)
              ? p.users[0]
              : (p.users as Record<string, unknown> | null);
            const wingCode = (room?.wing as WingCode) || 'A';
            const roomNum = String(room?.room_number || '101');
            return {
              id: String(p.id),
              flatNumber: `${wingCode}-${roomNum}`,
              wing: wingCode,
              residentName: String(usr?.name || 'Unassigned'),
              billingMonth: `${p.billing_month}/${p.billing_year}`,
              amountPaise: Number(p.paid_amount_paise || p.maintenance_amount_paise || 0),
              method: 'BANK_TRANSFER',
              reference: String(p.id).slice(0, 8).toUpperCase(),
              date: String(p.paid_at || p.due_date || '').slice(0, 10),
              status: p.status === 'PAID' ? 'APPROVED' : 'PENDING',
              verifiedBy: p.status === 'PAID' ? 'Admin' : 'Pending',
            } as FinancialTransaction;
          })
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    return transactions.filter((t) => {
      if (wing !== 'ALL' && t.wing !== wing) return false;
      if (method !== 'ALL' && t.method !== method) return false;
      if (status !== 'ALL' && t.status !== status) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const match =
          t.flatNumber.toLowerCase().includes(q) ||
          t.residentName.toLowerCase().includes(q) ||
          t.reference.toLowerCase().includes(q) ||
          (t.receiptNumber && t.receiptNumber.toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    });
  }, [transactions, search, wing, method, status]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payment History"
        description="Search past maintenance payments, receipts, and reversed entries (Sample Data)"
      />

      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2.5">
          <select
            value={wing}
            onChange={(e) => setWing(e.target.value as 'ALL' | WingCode)}
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 bg-white"
          >
            <option value="ALL">All Wings</option>
            <option value="A">Wing A</option>
            <option value="B">Wing B</option>
            <option value="C">Wing C</option>
          </select>
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value as 'ALL' | PaymentMethod)}
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 bg-white"
          >
            <option value="ALL">All Methods</option>
            <option value="UPI">UPI</option>
            <option value="CASH">Cash</option>
            <option value="CHEQUE">Cheque</option>
            <option value="BANK_TRANSFER">Bank Transfer</option>
          </select>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as 'ALL' | FinancialTransaction['status'])}
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 bg-white"
          >
            <option value="ALL">All Statuses</option>
            <option value="APPROVED">Approved</option>
            <option value="PENDING">Pending</option>
            <option value="REJECTED">Rejected</option>
            <option value="REVERSED">Reversed</option>
          </select>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search flat, resident, UTR, receipt..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-[#2563EB]"
          />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            title="No matching transactions"
            description="Try clearing or adjusting your filters."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500 uppercase">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Flat & Resident</th>
                  <th className="py-3 px-4">Method & Ref</th>
                  <th className="py-3 px-4">Receipt No.</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((txn) => (
                  <tr key={txn.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 text-xs text-slate-600">{txn.date}</td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900 text-xs">
                        {txn.flatNumber} · {txn.residentName}
                      </p>
                      <p className="text-[11px] text-slate-500">{txn.billingMonth}</p>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <p className="font-medium text-slate-800">{txn.method.replace('_', ' ')}</p>
                      <p className="text-slate-500">{txn.reference}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">
                      {txn.receiptNumber || '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-900">
                      {formatINR(txn.amountPaise)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={txn.status} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedTxn(txn)}
                        className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#2563EB] cursor-pointer"
                        title="View transaction"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedTxn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Transaction Details</h3>
                <p className="text-xs text-slate-500">{selectedTxn.reference}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTxn(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Flat & Resident</span>
                <span className="font-medium text-slate-900">
                  {selectedTxn.flatNumber} · {selectedTxn.residentName}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Amount</span>
                <span className="font-semibold text-slate-900">
                  {formatINR(selectedTxn.amountPaise)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Verified By</span>
                <span className="font-medium text-slate-900">{selectedTxn.verifiedBy}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Status</span>
                <StatusBadge status={selectedTxn.status} />
              </div>
              {selectedTxn.notes && (
                <div className="p-3 rounded-lg bg-slate-50 text-slate-700 mt-2">
                  {selectedTxn.notes}
                </div>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              Approved payment records are immutable and cannot be permanently deleted.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
