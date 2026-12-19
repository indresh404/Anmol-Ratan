'use client';

import { useEffect, useState } from 'react';
import { CalendarDays, Download, FileSpreadsheet, Loader2, RefreshCw } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';

const MONTH_OPTIONS = [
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

interface MonthColumn {
  year: number;
  month: number;
  key: string;
  label: string;
  full_label: string;
}

interface PaymentDetail {
  payment_id: number;
  amount: number;
  payment_date: string;
  payment_date_label: string;
  payment_mode: string;
  approved_by: string;
  verified_at: string | null;
}

interface MatrixCell {
  status: 'Paid' | 'Partial' | 'Unpaid' | 'No Bill';
  bill_id: number | null;
  total_amount: number;
  paid_amount: number;
  outstanding: number;
  paid_date: string | null;
  paid_date_label: string | null;
  approved_by_name: string | null;
  payment_mode: string | null;
  payment_details: PaymentDetail[];
  hover_text: string;
}

interface MatrixRow {
  flat_id: number;
  flat_label: string;
  resident_name: string;
  cells: Record<string, MatrixCell>;
  total_billed: number;
  total_paid: number;
  total_outstanding: number;
}

interface ExportPayload {
  filters: {
    yearFrom: number;
    monthFrom: number;
    yearTo: number;
    monthTo: number;
    from_label: string;
    to_label: string;
  };
  months: MonthColumn[];
  rows: MatrixRow[];
  summary: {
    total_flats: number;
    total_billed: number;
    total_paid: number;
    total_outstanding: number;
    paid_cells: number;
    unpaid_cells: number;
    partial_cells: number;
    no_bill_cells: number;
  };
}

interface HoveredCell {
  flatLabel: string;
  residentName: string;
  monthLabel: string;
  cell: MatrixCell;
}

const STATUS_STYLE: Record<MatrixCell['status'], string> = {
  Paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Unpaid: 'bg-red-50 text-red-700 border-red-200',
  Partial: 'bg-amber-50 text-amber-700 border-amber-200',
  'No Bill': 'bg-slate-50 text-slate-400 border-slate-200',
};

function formatMoney(value: number): string {
  return `₹${Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function YearlyExportClient() {
  const now = new Date();
  const defaultStartYear = now.getMonth() + 1 >= 6 ? now.getFullYear() : now.getFullYear() - 1;

  const [yearFrom, setYearFrom] = useState(defaultStartYear);
  const [monthFrom, setMonthFrom] = useState(6);
  const [yearTo, setYearTo] = useState(defaultStartYear + 1);
  const [monthTo, setMonthTo] = useState(5);

  const [data, setData] = useState<ExportPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const [hoveredCell, setHoveredCell] = useState<HoveredCell | null>(null);

  const baseYear = Math.max(now.getFullYear(), defaultStartYear + 1);
  const yearOptions = Array.from({ length: 12 }, (_, index) => baseYear - 8 + index).filter(
    (year, index, array) => array.indexOf(year) === index
  );
  const allYearOptions = Array.from(
    new Set([...yearOptions, yearFrom, yearTo, defaultStartYear, defaultStartYear + 1])
  ).sort((a, b) => a - b);

  const rangeIsValid =
    Number.isInteger(yearFrom) &&
    Number.isInteger(yearTo) &&
    Number.isInteger(monthFrom) &&
    Number.isInteger(monthTo) &&
    yearFrom * 12 + monthFrom <= yearTo * 12 + monthTo;

  const queryString = (format: 'json' | 'xlsx') => {
    const params = new URLSearchParams({
      yearFrom: String(yearFrom),
      monthFrom: String(monthFrom),
      yearTo: String(yearTo),
      monthTo: String(monthTo),
      format,
    });
    return params.toString();
  };

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    if (!rangeIsValid) {
      setData(null);
      setLoading(false);
      setError('The From month must be before or equal to the To month.');
      return () => {
        cancelled = true;
        controller.abort();
      };
    }

    setLoading(true);
    setError('');
    fetch(`/api/super-admin/yearly-export?${queryString('json')}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || 'Failed to load register.');
        return json as ExportPayload;
      })
      .then((payload) => {
        if (!cancelled) setData(payload);
      })
      .catch((err) => {
        if (cancelled || err?.name === 'AbortError') return;
        setData(null);
        setError(err instanceof Error ? err.message : 'Failed to load register.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yearFrom, monthFrom, yearTo, monthTo, rangeIsValid]);

  async function handleDownload() {
    if (!rangeIsValid) {
      setError('The From month must be before or equal to the To month.');
      return;
    }
    setDownloading(true);
    setError('');
    try {
      const res = await fetch(`/api/super-admin/yearly-export?${queryString('xlsx')}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json?.error || 'Failed to generate Excel export.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `maintenance-register-${yearFrom}-${String(monthFrom).padStart(2, '0')}-to-${yearTo}-${String(monthTo).padStart(2, '0')}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to download Excel file.');
    } finally {
      setDownloading(false);
    }
  }

  const summary = data?.summary;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Yearly Excel Export"
        description="View and export a month-by-month, flat-wise maintenance register with paid/unpaid status and payment approval details."
      />

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">Maintenance Register Filters</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Select any From and To month range. Every flat is shown against each month with Paid,
              Partial, Unpaid, or No Bill status.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Year From</label>
            <select
              value={yearFrom}
              onChange={(e) => setYearFrom(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
            >
              {allYearOptions.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Month From</label>
            <select
              value={monthFrom}
              onChange={(e) => setMonthFrom(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
            >
              {MONTH_OPTIONS.map((month, index) => (
                <option key={month} value={index + 1}>
                  {month}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Year To</label>
            <select
              value={yearTo}
              onChange={(e) => setYearTo(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
            >
              {allYearOptions.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Month To</label>
            <select
              value={monthTo}
              onChange={(e) => setMonthTo(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
            >
              {MONTH_OPTIONS.map((month, index) => (
                <option key={month} value={index + 1}>
                  {month}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            <CalendarDays className="w-4 h-4 text-[#2563EB]" />
            {data
              ? `${data.filters.from_label} to ${data.filters.to_label}`
              : `${MONTH_OPTIONS[monthFrom - 1]} ${yearFrom} to ${MONTH_OPTIONS[monthTo - 1]} ${yearTo}`}
          </div>
          <p className="text-[11px] text-slate-500">
            Excel export uses exactly these selected filters.
          </p>
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Total Flats</p>
            <p className="mt-1 text-xl font-bold text-slate-900">{summary.total_flats}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Total Billed</p>
            <p className="mt-1 text-xl font-bold text-slate-900">
              {formatMoney(summary.total_billed)}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <p className="text-xs font-medium text-emerald-700">Total Paid</p>
            <p className="mt-1 text-xl font-bold text-emerald-800">
              {formatMoney(summary.total_paid)}
            </p>
          </div>
          <div className="rounded-xl border border-red-200 bg-red-50 p-4">
            <p className="text-xs font-medium text-red-700">Outstanding</p>
            <p className="mt-1 text-xl font-bold text-red-800">
              {formatMoney(summary.total_outstanding)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Month Cells</p>
            <p className="mt-1 text-xs text-slate-600">
              <span className="font-semibold text-emerald-700">{summary.paid_cells} Paid</span>
              {' · '}
              <span className="font-semibold text-amber-700">
                {summary.partial_cells} Partial
              </span>
              {' · '}
              <span className="font-semibold text-red-700">{summary.unpaid_cells} Unpaid</span>
            </p>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Flat-wise Monthly Register</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Hover over a Paid / Partial / Unpaid cell to see payment date and who approved it.
            </p>
          </div>
          <div className="flex items-center gap-3">
            {loading && (
              <span className="inline-flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" /> Updating...
              </span>
            )}
            <button
              type="button"
              onClick={() => void handleDownload()}
              disabled={downloading || !rangeIsValid || loading}
              title="Download Excel containing only the currently filtered period"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
            >
              {downloading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Exporting...
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" /> Export Filtered Excel
                </>
              )}
            </button>
          </div>
        </div>

        <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 min-h-[58px]">
          {hoveredCell ? (
            <div className="flex flex-wrap items-start gap-x-4 gap-y-1 text-xs text-slate-700">
              <span className="font-semibold text-slate-900">
                {hoveredCell.flatLabel} ({hoveredCell.residentName}) · {hoveredCell.monthLabel}
              </span>
              {hoveredCell.cell.payment_details.length > 0 ? (
                <span className="flex flex-wrap gap-x-3 gap-y-1">
                  {hoveredCell.cell.payment_details.map((payment) => (
                    <span key={payment.payment_id} className="text-slate-600">
                      Paid {payment.payment_date_label || 'date not recorded'} ·{' '}
                      {formatMoney(payment.amount)} · {payment.payment_mode} · Approved by{' '}
                      <strong className="text-slate-800">{payment.approved_by}</strong>
                    </span>
                  ))}
                </span>
              ) : (
                <span className="text-slate-500">{hoveredCell.cell.hover_text}</span>
              )}
              {hoveredCell.cell.status !== 'Paid' && hoveredCell.cell.bill_id !== null && (
                <span className="text-slate-600">
                  {hoveredCell.cell.status} · Outstanding{' '}
                  <strong className="text-red-700">
                    {formatMoney(hoveredCell.cell.outstanding)}
                  </strong>
                </span>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              Payment date and approver details will appear here when you hover over a table cell.
            </p>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-sm">
            <thead>
              <tr className="bg-slate-100 text-[11px] uppercase tracking-wide text-slate-600">
                <th className="sticky left-0 z-20 bg-slate-100 px-3 py-3 text-left font-semibold border-r border-slate-200">
                  Flat No.
                </th>
                <th className="sticky left-[92px] z-20 bg-slate-100 px-3 py-3 text-left font-semibold border-r border-slate-200 min-w-[160px]">
                  Resident Name
                </th>
                {data?.months.map((month) => (
                  <th
                    key={month.key}
                    className="px-2 py-3 text-center font-semibold whitespace-nowrap border-r border-slate-200 last:border-r-0"
                    title={month.full_label}
                  >
                    {month.label}
                  </th>
                ))}
                <th className="px-3 py-3 text-right font-semibold whitespace-nowrap border-l border-slate-200 bg-slate-100">
                  Total Billed
                </th>
                <th className="px-3 py-3 text-right font-semibold whitespace-nowrap bg-slate-100">
                  Total Paid
                </th>
                <th className="px-3 py-3 text-right font-semibold whitespace-nowrap bg-slate-100">
                  Outstanding
                </th>
              </tr>
            </thead>
            <tbody>
              {loading && !data ? (
                <tr>
                  <td colSpan={10} className="px-4 py-12 text-center text-sm text-slate-500">
                    <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
                    Loading register...
                  </td>
                </tr>
              ) : !data || data.rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-12 text-center text-sm text-slate-500">
                    No flats found.
                  </td>
                </tr>
              ) : (
                data.rows.map((row) => (
                  <tr key={row.flat_id} className="border-t border-slate-100 hover:bg-slate-50/60">
                    <td className="sticky left-0 z-10 bg-white px-3 py-2.5 font-semibold text-slate-900 border-r border-slate-200 whitespace-nowrap">
                      {row.flat_label}
                    </td>
                    <td className="sticky left-[92px] z-10 bg-white px-3 py-2.5 text-slate-700 border-r border-slate-200 min-w-[160px]">
                      {row.resident_name}
                    </td>
                    {data.months.map((month) => {
                      const cell = row.cells[month.key];
                      return (
                        <td
                          key={month.key}
                          className="px-1.5 py-2 text-center align-middle border-r border-slate-100"
                          onMouseEnter={() =>
                            setHoveredCell({
                              flatLabel: row.flat_label,
                              residentName: row.resident_name,
                              monthLabel: month.full_label,
                              cell,
                            })
                          }
                          onMouseLeave={() => setHoveredCell(null)}
                          title={cell.hover_text}
                        >
                          <span
                            className={`inline-flex items-center justify-center min-w-[62px] rounded-md border px-1.5 py-1 text-[11px] font-semibold ${STATUS_STYLE[cell.status]}`}
                          >
                            {cell.status}
                          </span>
                          {(cell.status === 'Paid' || cell.status === 'Partial') &&
                            cell.paid_date_label && (
                              <div className="mt-1 text-[10px] text-slate-500 whitespace-nowrap">
                                {cell.paid_date_label}
                              </div>
                            )}
                        </td>
                      );
                    })}
                    <td className="px-3 py-2.5 text-right font-medium tabular-nums text-slate-800 border-l border-slate-200 whitespace-nowrap">
                      {formatMoney(row.total_billed)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium tabular-nums text-emerald-700 whitespace-nowrap">
                      {formatMoney(row.total_paid)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap ${
                        row.total_outstanding > 0 ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatMoney(row.total_outstanding)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {data && data.rows.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-slate-100 font-semibold text-slate-900">
                  <td className="sticky left-0 z-10 bg-slate-100 px-3 py-3" colSpan={2}>
                    TOTAL
                  </td>
                  {data.months.map((month) => (
                    <td key={month.key} className="px-2 py-3 text-center text-xs text-slate-500">
                      —
                    </td>
                  ))}
                  <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                    {formatMoney(data.summary.total_billed)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-emerald-700 whitespace-nowrap">
                    {formatMoney(data.summary.total_paid)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-red-700 whitespace-nowrap">
                    {formatMoney(data.summary.total_outstanding)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
