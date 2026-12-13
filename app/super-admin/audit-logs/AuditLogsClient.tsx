'use client';

import { useEffect, useState } from 'react';
import { Search, Download, Eye } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { Pagination } from '@/components/super-admin/Pagination';
import { AuditLogEntry } from '@/lib/super-admin/types';

const PAGE_SIZE = 10;

export function AuditLogsClient() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [selectedLog, setSelectedLog] = useState<AuditLogEntry | null>(null);

  useEffect(() => {
    fetch('/api/super-admin/audit-logs')
      .then((r) => r.json())
      .then((d) => setLogs(d.logs || []));
  }, []);

  const modules = Array.from(new Set(logs.map((l) => l.module)));

  const filtered = logs.filter((l) => {
    const q = search.toLowerCase();
    const matchesSearch =
      l.actor.toLowerCase().includes(q) ||
      l.action.toLowerCase().includes(q) ||
      l.reason.toLowerCase().includes(q) ||
      l.referenceId.toLowerCase().includes(q);
    const matchesModule = moduleFilter === 'ALL' || l.module === moduleFilter;
    return matchesSearch && matchesModule;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function exportCsv() {
    const headers = ['Log ID', 'User ID', 'Actor', 'Role', 'Action', 'Module', 'Record ID', 'Reason', 'Timestamp', 'Reference ID'];
    const rows = filtered.map((l) => [
      l.id,
      l.userId,
      l.actor,
      l.role,
      l.action,
      l.module,
      l.relatedRecordId,
      `"${(l.reason || '').replace(/"/g, '""')}"`,
      l.timestamp,
      l.referenceId,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `super-admin-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit Logs"
        description="Read-only, tamper-evident log of all Super Admin actions and system changes."
        actions={
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-medium rounded-lg cursor-pointer"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
        }
      />

      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search actor, action, reason, reference ID..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
          />
        </div>
        <select
          value={moduleFilter}
          onChange={(e) => {
            setModuleFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
        >
          <option value="ALL">All Modules</option>
          {modules.map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Log / Ref ID</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action & Module</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paged.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{log.id}</p>
                    <p className="text-[11px] text-slate-500">{log.referenceId}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{log.actor}</p>
                    <p className="text-[11px] text-slate-500">{log.role}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-800">{log.action}</p>
                    <p className="text-[11px] text-[#2563EB]">{log.module}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 max-w-xs truncate">{log.reason}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {new Date(log.timestamp).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedLog(log)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> Inspect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
      </div>

      {selectedLog && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-lg w-full p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900">
              Audit Log {selectedLog.id} ({selectedLog.referenceId})
            </h3>
            <div className="text-xs space-y-2">
              <p><span className="font-semibold">Action:</span> {selectedLog.action}</p>
              <p><span className="font-semibold">Module:</span> {selectedLog.module}</p>
              <p><span className="font-semibold">Record ID:</span> {selectedLog.relatedRecordId}</p>
              <p><span className="font-semibold">Reason:</span> {selectedLog.reason}</p>
              <div>
                <p className="font-semibold mb-1">Previous Value:</p>
                <pre className="bg-slate-50 p-2 rounded border border-slate-200 overflow-x-auto text-[11px]">
                  {JSON.stringify(selectedLog.previousValue, null, 2)}
                </pre>
              </div>
              <div>
                <p className="font-semibold mb-1">New Value:</p>
                <pre className="bg-slate-50 p-2 rounded border border-slate-200 overflow-x-auto text-[11px]">
                  {JSON.stringify(selectedLog.newValue, null, 2)}
                </pre>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedLog(null)}
              className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium rounded-lg cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
