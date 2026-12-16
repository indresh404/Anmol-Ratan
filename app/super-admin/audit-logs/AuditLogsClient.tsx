'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  History,
  Loader2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';

interface AuditLog {
  id: string;
  eventType: string;
  actionLabel: string;
  module: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
  targetName: string;
  targetDetail: string;
  description: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

const PAGE_SIZE = 10;

const MODULE_STYLE: Record<string, string> = {
  Accounts: 'bg-blue-50 text-blue-700 border-blue-200',
  'Flats & Assignments': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Maintenance Charges': 'bg-violet-50 text-violet-700 border-violet-200',
  Billing: 'bg-amber-50 text-amber-700 border-amber-200',
  Payments: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  Authentication: 'bg-slate-100 text-slate-700 border-slate-200',
};

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AuditLogsClient() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/super-admin/audit-logs', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to load audit logs.');
      setLogs((json.logs ?? []) as AuditLog[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load audit logs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const modules = useMemo(() => Array.from(new Set(logs.map((l) => l.module))), [logs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((log) => {
      if (moduleFilter !== 'All' && log.module !== moduleFilter) return false;
      if (!q) return true;
      return [
        log.actorName,
        log.actorEmail,
        log.actionLabel,
        log.description,
        log.targetName,
        log.targetDetail,
        log.module,
        log.eventType,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [logs, moduleFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function exportCsv() {
    const headers = [
      'Log ID',
      'Performed By',
      'Actor Email',
      'Role',
      'Action',
      'Module',
      'Affected Record',
      'Description',
      'Timestamp',
    ];
    const rows = filtered.map((log) => [
      log.id,
      log.actorName,
      log.actorEmail,
      log.actorRole,
      log.actionLabel,
      log.module,
      [log.targetName, log.targetDetail].filter(Boolean).join(' - '),
      log.description,
      log.createdAt,
    ]);
    const escape = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
    const csv = [headers.join(','), ...rows.map((row) => row.map(escape).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `super-admin-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <PageHeader
        title="Audit Logs"
        description="Every Super Admin and authentication action, with the person, affected record and readable description."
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
              onClick={exportCsv}
              disabled={loading || filtered.length === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#2563EB] text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              <Download className="w-4 h-4" /> Export CSV
            </button>
          </>
        }
      />

      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> {error}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-1 self-start">
            {['All', ...modules].map((module) => (
              <button
                key={module}
                type="button"
                onClick={() => {
                  setModuleFilter(module);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  moduleFilter === module
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {module}
              </button>
            ))}
          </div>
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, action, record or details"
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>

        {loading && logs.length === 0 ? (
          <div className="p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading audit logs...
          </div>
        ) : paged.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
              <History className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">No audit logs found</h3>
            <p className="text-xs text-slate-500 mt-1">
              {logs.length === 0
                ? 'Actions will be recorded here as soon as they are performed.'
                : 'Try changing the module filter or search query.'}
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="text-left font-medium px-5 py-3">Performed By</th>
                    <th className="text-left font-medium px-4 py-3">Action</th>
                    <th className="text-left font-medium px-4 py-3">Affected Record</th>
                    <th className="text-left font-medium px-4 py-3">What Happened</th>
                    <th className="text-left font-medium px-4 py-3">Date</th>
                    <th className="text-right font-medium px-5 py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paged.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/60 align-top">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">{log.actorName}</p>
                        <p className="text-xs text-slate-500">{log.actorEmail || 'No email'}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">{log.actorRole}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-slate-800">{log.actionLabel}</p>
                        <span
                          className={`mt-1 inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                            MODULE_STYLE[log.module] || 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {log.module}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        <p className="font-medium text-slate-700">{log.targetName || '—'}</p>
                        {log.targetDetail && <p className="text-slate-400 mt-0.5">{log.targetDetail}</p>}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 max-w-sm">
                        {log.description}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                        {formatDateTime(log.createdAt)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedLog(log)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
                        >
                          <Eye className="w-3.5 h-3.5" /> Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <p>
                Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} of{' '}
                {filtered.length} logs
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Previous
                </button>
                <span className="font-medium text-slate-700">
                  Page {safePage} of {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {selectedLog && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-lg w-full">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">{selectedLog.actionLabel}</h3>
                <p className="text-xs text-slate-500 mt-0.5">Audit Log #{selectedLog.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <p className="text-slate-700 leading-relaxed">{selectedLog.description}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-slate-50 border border-slate-200 rounded-lg p-3">
                <p>
                  <span className="text-slate-500">Performed by:</span>{' '}
                  <span className="font-medium text-slate-800">{selectedLog.actorName}</span>
                </p>
                <p>
                  <span className="text-slate-500">Role:</span>{' '}
                  <span className="font-medium text-slate-800">{selectedLog.actorRole}</span>
                </p>
                <p>
                  <span className="text-slate-500">Action:</span>{' '}
                  <span className="font-medium text-slate-800">{selectedLog.actionLabel}</span>
                </p>
                <p>
                  <span className="text-slate-500">Module:</span>{' '}
                  <span className="font-medium text-slate-800">{selectedLog.module}</span>
                </p>
                <p>
                  <span className="text-slate-500">Affected:</span>{' '}
                  <span className="font-medium text-slate-800">
                    {[selectedLog.targetName, selectedLog.targetDetail].filter(Boolean).join(' · ') || '—'}
                  </span>
                </p>
                <p>
                  <span className="text-slate-500">Time:</span>{' '}
                  <span className="font-medium text-slate-800">{formatDateTime(selectedLog.createdAt)}</span>
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">
                  Raw details
                </p>
                <pre className="bg-slate-50 p-3 rounded-lg border border-slate-200 overflow-x-auto text-[11px] text-slate-700 max-h-52">
                  {JSON.stringify(selectedLog.metadata, null, 2)}
                </pre>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
