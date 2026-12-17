'use client';

import { useEffect, useState } from 'react';
import { MessageSquare, X, Check } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { DiscrepancyRequest, DiscrepancyStatus } from '@/lib/admin/types';

export function DiscrepancyRequestsClient() {
  const [requests, setRequests] = useState<DiscrepancyRequest[]>([]);
  const [selected, setSelected] = useState<DiscrepancyRequest | null>(null);
  const [responseText, setResponseText] = useState('');
  const [newStatus, setNewStatus] = useState<DiscrepancyStatus>('UNDER_REVIEW');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/admin/discrepancy-requests', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.requests) setRequests(data.requests);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  function openDetail(req: DiscrepancyRequest) {
    setSelected(req);
    setResponseText(req.adminResponse || '');
    setNewStatus(req.status);
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    const res = await fetch('/api/admin/discrepancy-requests', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        id: selected.id,
        status: newStatus,
        adminResponse: responseText.trim() || undefined,
      }),
    });
    if (res.ok) {
      setRequests((prev) =>
        prev.map((r) =>
          r.id === selected.id
            ? { ...r, status: newStatus, adminResponse: responseText.trim() || undefined }
            : r
        )
      );
      setNotice(`Updated request ${selected.requestId} to ${newStatus.replace('_', ' ')}.`);
    } else {
      setNotice('Failed to update request.');
    }
    setSelected(null);
    setTimeout(() => setNotice(''), 3500);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Resident Requests & Complaints"
        description="Review questions from residents about their bills or payments and send a reply"
      />

      {notice && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
          <Check className="w-4 h-4 shrink-0" />
          {notice}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500 uppercase">
                <th className="py-3 px-4">Request ID</th>
                <th className="py-3 px-4">Flat & Resident</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Related Ref</th>
                <th className="py-3 px-4">Submitted</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {requests.map((req) => (
                <tr key={req.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-semibold text-slate-900">{req.requestId}</td>
                  <td className="py-3 px-4 text-xs">
                    <p className="font-medium text-slate-900">
                      {req.flatNumber} · {req.residentName}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700">{req.category}</td>
                  <td className="py-3 px-4 text-xs text-slate-500">{req.relatedRef}</td>
                  <td className="py-3 px-4 text-xs text-slate-500">{req.submittedDate}</td>
                  <td className="py-3 px-4">
                    <StatusBadge status={req.status} />
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => openDetail(req)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:border-[#2563EB] hover:text-[#2563EB] cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Review
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <form
            onSubmit={handleUpdate}
            className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-lg w-full p-6 space-y-4"
          >
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {selected.requestId} · {selected.flatNumber}
                </h3>
                <p className="text-xs text-slate-500">
                  {selected.residentName} · {selected.category}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
              <p className="font-semibold text-slate-900 mb-1">Resident Description:</p>
              {selected.description}
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as DiscrepancyStatus)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                >
                  <option value="OPEN">Open</option>
                  <option value="UNDER_REVIEW">Under Review</option>
                  <option value="INFO_REQUIRED">Additional Info Required</option>
                  <option value="RESOLVED">Resolved</option>
                  <option value="REJECTED">Rejected</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Admin Response
                </label>
                <textarea
                  rows={3}
                  value={responseText}
                  onChange={(e) => setResponseText(e.target.value)}
                  placeholder="Write a clear response for the resident..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-medium hover:bg-blue-700 cursor-pointer"
              >
                Update Request
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
