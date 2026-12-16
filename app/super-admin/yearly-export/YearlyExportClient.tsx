'use client';

import { useState } from 'react';
import { Download, FileSpreadsheet, Loader2 } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';

export function YearlyExportClient() {
  const now = new Date();
  const defaultStartYear = now.getMonth() + 1 >= 6 ? now.getFullYear() : now.getFullYear() - 1;
  const [startYear, setStartYear] = useState(defaultStartYear);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');

  const years = Array.from({ length: 8 }, (_, idx) => defaultStartYear - 4 + idx);

  async function handleDownload() {
    setDownloading(true);
    setError('');
    try {
      const res = await fetch(`/api/super-admin/yearly-export?startYear=${startYear}`, {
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
      a.download = `maintenance-yearly-${startYear}-${startYear + 1}.xlsx`;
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Yearly Excel Export"
        description="Export the annual maintenance register (June to May) in Excel (.xlsx) format."
      />

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 p-6 max-w-xl space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Annual Maintenance Register
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Includes Flat No., Resident Name, 12 monthly columns (June–May), latest payment amount, date, mode, and total receivable.
            </p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Maintenance Year (June – May)
          </label>
          <select
            value={startYear}
            onChange={(e) => setStartYear(Number(e.target.value))}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                June {y} – May {y + 1}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => void handleDownload()}
          disabled={downloading}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
        >
          {downloading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Generating Excel...
            </>
          ) : (
            <>
              <Download className="w-4 h-4" />
              Download Excel (.xlsx)
            </>
          )}
        </button>
      </div>
    </div>
  );
}
