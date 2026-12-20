'use client';

import { useEffect, useState } from 'react';
import { BarChart3, Download, Info, Printer, Wallet } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatCard } from '@/components/super-admin/StatCard';
import { formatINR } from '@/lib/super-admin/money';

type WingSummary = {
  wing: string;
  billed: number;
  collected: number;
  pending: number;
};

export function ReportsClient() {
  const [totalBilled, setTotalBilled] = useState(0);
  const [totalCollected, setTotalCollected] = useState(0);
  const [totalExpenses, setTotalExpenses] = useState(0);
  const [wingSummary, setWingSummary] = useState<WingSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/admin/reports', { credentials: 'same-origin', cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Could not load the financial summary.');
        return response.json();
      })
      .then((data) => {
        if (!active) return;
        setTotalBilled(Number(data.totalBilledPaise || 0));
        setTotalCollected(Number(data.totalCollectedPaise || 0));
        setTotalExpenses(Number(data.totalExpensesPaise || 0));
        setWingSummary(Array.isArray(data.wingSummary) ? data.wingSummary : []);
      })
      .catch((error: unknown) => {
        if (active) {
          setLoadError(
            error instanceof Error ? error.message : 'Could not load the financial summary.'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const totalPending = Math.max(0, totalBilled - totalCollected);
  const collectionRate =
    totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0;

  function downloadCsv() {
    const header = 'Wing,Total billed (INR),Collected (INR),Remaining due (INR)\n';
    const rows = wingSummary
      .map(
        (row) =>
          `"${row.wing.replace(/"/g, '""')}",${(row.billed / 100).toFixed(2)},${(
            row.collected / 100
          ).toFixed(2)},${(row.pending / 100).toFixed(2)}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'society-financial-summary.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financial Reports"
        description="A clear overview of maintenance bills, payments received, outstanding dues, and expenses."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print / Save as PDF
            </button>
            <button
              type="button"
              onClick={downloadCsv}
              disabled={loading || Boolean(loadError)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2563EB] text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Download CSV
            </button>
          </div>
        }
      />

      <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          <span className="font-semibold">All-time summary:</span> figures include all recorded
          bills, confirmed payments, and expenses. No month or financial-year filter is applied.
        </p>
      </div>

      {loading && (
        <p role="status" className="text-sm text-slate-500">
          Loading the latest financial summary…
        </p>
      )}
      {loadError && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {loadError} Please refresh the page and try again.
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Total billed"
          value={formatINR(totalBilled)}
          subtitle="Maintenance bills issued"
          icon={BarChart3}
          tone="blue"
        />
        <StatCard
          title="Payments received"
          value={formatINR(totalCollected)}
          subtitle={`${collectionRate}% of billed amount`}
          icon={BarChart3}
          tone="emerald"
        />
        <StatCard
          title="Outstanding dues"
          value={formatINR(totalPending)}
          subtitle="Billed amount not yet collected"
          icon={Wallet}
          tone="amber"
        />
        <StatCard
          title="Recorded expenses"
          value={formatINR(totalExpenses)}
          subtitle="Expenses entered by the admin"
          icon={Wallet}
          tone="red"
        />
      </div>

      <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-slate-900">What these figures mean</h3>
        <dl className="mt-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 text-sm">
          <div>
            <dt className="font-medium text-slate-800">Payments received</dt>
            <dd className="mt-1 text-slate-600">
              Payments marked approved, verified, or paid in the system.
            </dd>
          </div>
          <div>
            <dt className="font-medium text-slate-800">Outstanding dues</dt>
            <dd className="mt-1 text-slate-600">
              Total billed minus payments received. This amount cannot go below zero.
            </dd>
          </div>
          <div>
            <dt className="font-medium text-slate-800">Collection rate</dt>
            <dd className="mt-1 text-slate-600">
              Payments received as a percentage of the total billed amount.
            </dd>
          </div>
          <div>
            <dt className="font-medium text-slate-800">Recorded expenses</dt>
            <dd className="mt-1 text-slate-600">
              All expense records entered in the Society Expenses section.
            </dd>
          </div>
        </dl>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">Collection by wing</h3>
          <p className="mt-1 text-xs text-slate-500">
            Compare bills issued, payments received, and dues still outstanding in each wing.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                <th scope="col" className="py-3 px-4">Wing</th>
                <th scope="col" className="py-3 px-4 text-right">Total billed</th>
                <th scope="col" className="py-3 px-4 text-right">Payments received</th>
                <th scope="col" className="py-3 px-4 text-right">Outstanding dues</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {wingSummary.map((row) => (
                <tr key={row.wing} className="hover:bg-slate-50">
                  <th scope="row" className="py-3 px-4 font-medium text-slate-900">
                    {row.wing}
                  </th>
                  <td className="py-3 px-4 text-right text-slate-700">{formatINR(row.billed)}</td>
                  <td className="py-3 px-4 text-right font-medium text-emerald-700">
                    {formatINR(row.collected)}
                  </td>
                  <td className="py-3 px-4 text-right font-medium text-amber-700">
                    {formatINR(row.pending)}
                  </td>
                </tr>
              ))}
              {!loading && !loadError && wingSummary.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center text-sm text-slate-500">
                    No wing collection data is available yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
