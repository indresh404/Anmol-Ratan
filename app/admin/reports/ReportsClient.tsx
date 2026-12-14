'use client';

import { useState } from 'react';
import { BarChart3, FileSpreadsheet, FileText, Info } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatCard } from '@/components/super-admin/StatCard';
import { formatINR } from '@/lib/super-admin/money';

const REPORT_CATEGORIES = [
  { id: 'monthly', label: 'Monthly Collection Report' },
  { id: 'yearly', label: 'Yearly Collection Report' },
  { id: 'wing', label: 'Wing-wise Collection' },
  { id: 'flat', label: 'Flat-wise Payment Report' },
  { id: 'pending', label: 'Pending Dues Report' },
  { id: 'overdue', label: 'Overdue Report' },
  { id: 'history', label: 'Payment History' },
  { id: 'expense', label: 'Expense Summary' },
];

const WING_SUMMARY = [
  { wing: 'Wing A (28 Flats)', billed: 6400000, collected: 4950000, pending: 1450000 },
  { wing: 'Wing B (28 Flats)', billed: 6450000, collected: 4650000, pending: 1800000 },
  { wing: 'Wing C (28 Flats)', billed: 6400000, collected: 4500000, pending: 1900000 },
];

export function ReportsClient() {
  const [selectedReport, setSelectedReport] = useState('monthly');
  const [period, setPeriod] = useState('December 2026');
  const [exportNotice, setExportNotice] = useState('');

  function handleExportPreview(format: 'PDF' | 'Excel') {
    setExportNotice(
      `${format} export for "${REPORT_CATEGORIES.find((r) => r.id === selectedReport)?.label}" (${period}) is a static UI preview — backend export will be connected in Stage 2.`
    );
    setTimeout(() => setExportNotice(''), 4500);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        description="Financial summaries, wing-wise collections, and export previews (Sample Data)"
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleExportPreview('PDF')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-red-600" />
              Export PDF
            </button>
            <button
              type="button"
              onClick={() => handleExportPreview('Excel')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              Export Excel
            </button>
          </div>
        }
      />

      {exportNotice && (
        <div className="flex items-start gap-2 px-4 py-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-xs font-medium">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{exportNotice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          title="Total Billed (Dec)"
          value={formatINR(19250000)}
          subtitle="Sample figure"
          icon={BarChart3}
          tone="blue"
        />
        <StatCard
          title="Total Collected (Dec)"
          value={formatINR(14100000)}
          subtitle="73.2% collection rate"
          icon={BarChart3}
          tone="emerald"
        />
        <StatCard
          title="Total Expenses (Dec)"
          value={formatINR(7515000)}
          subtitle="4 recorded entries"
          icon={BarChart3}
          tone="amber"
        />
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center gap-3">
        <select
          value={selectedReport}
          onChange={(e) => setSelectedReport(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 bg-white"
        >
          {REPORT_CATEGORIES.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </select>
        <select
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 bg-white"
        >
          <option>December 2026</option>
          <option>November 2026</option>
          <option>FY 2026-27</option>
        </select>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">
            {REPORT_CATEGORIES.find((r) => r.id === selectedReport)?.label} · {period}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500 uppercase">
                <th className="py-3 px-4">Wing</th>
                <th className="py-3 px-4 text-right">Billed Amount</th>
                <th className="py-3 px-4 text-right">Collected</th>
                <th className="py-3 px-4 text-right">Pending</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {WING_SUMMARY.map((row) => (
                <tr key={row.wing} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-medium text-slate-900">{row.wing}</td>
                  <td className="py-3 px-4 text-right text-slate-700">{formatINR(row.billed)}</td>
                  <td className="py-3 px-4 text-right font-medium text-emerald-700">
                    {formatINR(row.collected)}
                  </td>
                  <td className="py-3 px-4 text-right font-medium text-amber-700">
                    {formatINR(row.pending)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
