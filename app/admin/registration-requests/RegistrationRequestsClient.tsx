'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, XCircle, Eye, X, Check, AlertCircle } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { ConfirmationDialog } from '@/components/super-admin/ConfirmationDialog';
import { EmptyState } from '@/components/super-admin/EmptyState';
import { isPhoneRegistrationEmail } from '@/lib/resident/phone';

interface RegRequestRow {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  occupancy_type: 'Owner' | 'Tenant';
  two_wheeler_count?: number;
  four_wheeler_count?: number;
  status: 'Pending' | 'Approved' | 'Rejected';
  rejection_reason?: string | null;
  approved_by?: string | null;
  approved_by_name?: string | null;
  approved_at?: string | null;
  reviewed_at?: string | null;
  created_at: string;
  rooms?: { wing?: string; room_number?: string; bhk?: string } | Array<{ wing?: string; room_number?: string; bhk?: string }> | null;
  flats?: { wing?: string; room_no?: string; bhk?: number } | Array<{ wing?: string; room_no?: string; bhk?: number }> | null;
  reviewer?: { name?: string } | Array<{ name?: string }> | null;
}

export function RegistrationRequestsClient() {
  const [requests, setRequests] = useState<RegRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [notice, setNotice] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Pending' | 'Approved' | 'Rejected' | 'ALL'>('Pending');
  const [selected, setSelected] = useState<RegRequestRow | null>(null);
  const [acceptTarget, setAcceptTarget] = useState<RegRequestRow | null>(null);
  const [rejectTarget, setRejectTarget] = useState<RegRequestRow | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [processing, setProcessing] = useState(false);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/registration-requests', { credentials: 'same-origin' });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(
          res.status === 401
            ? 'Please sign in with an active Admin account at /admin/login to view registration requests.'
            : data.error || 'Unable to load registration requests.'
        );
        setRequests([]);
      } else {
        setRequests(data.requests || []);
      }
    } catch {
      setErrorMsg('Unable to load registration requests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/registration-requests', { credentials: 'same-origin' })
      .then(async (res) => ({ ok: res.ok, status: res.status, data: await res.json() }))
      .then(({ ok, status, data }) => {
        if (!active) return;
        if (!ok) {
          setErrorMsg(
            status === 401
              ? 'Please sign in with an active Admin account at /admin/login to view registration requests.'
              : data.error || 'Unable to load registration requests.'
          );
          setRequests([]);
        } else {
          setRequests(data.requests || []);
        }
      })
      .catch(() => {
        if (active) setErrorMsg('Unable to load registration requests.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (statusFilter !== 'Pending') return;
    let inFlight = false;
    const interval = setInterval(() => {
      if (document.visibilityState !== 'visible' || inFlight) return;
      inFlight = true;
      fetch('/api/admin/registration-requests', {
        credentials: 'same-origin',
        cache: 'no-store',
      })
        .then(async (res) => ({ ok: res.ok, data: await res.json() }))
        .then(({ ok, data }) => {
          if (ok && data?.requests) setRequests(data.requests);
        })
        .catch(() => {})
        .finally(() => {
          inFlight = false;
        });
    }, 5000);
    return () => clearInterval(interval);
  }, [statusFilter]);

  const pendingCount = useMemo(
    () => requests.filter((r) => r.status === 'Pending').length,
    [requests]
  );

  const filtered = useMemo(() => {
    if (statusFilter === 'ALL') return requests;
    return requests.filter((r) => r.status === statusFilter);
  }, [requests, statusFilter]);

  function getFlatLabel(row: RegRequestRow) {
    const flat = Array.isArray(row.flats) ? row.flats[0] : row.flats;
    if (flat?.wing && flat?.room_no) return `${flat.wing}-${flat.room_no}`;
    const room = Array.isArray(row.rooms) ? row.rooms[0] : row.rooms;
    return room ? `${room.wing}-${room.room_number}` : '—';
  }

  async function handleAccept(row: RegRequestRow) {
    if (processing) return;
    setProcessing(true);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/admin/registration-requests/${row.id}/approve`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to approve request.');
      } else {
        setNotice(
          data.passwordAlreadySet
            ? `Approved ${row.full_name} (${getFlatLabel(row)}). Their phone-password login is active.`
            : data.emailSent
              ? `Approved ${row.full_name} (${getFlatLabel(row)}) and sent password-setup email.`
              : `Approved ${row.full_name} (${getFlatLabel(row)}). Note: password-setup email could not be sent (${data.emailWarning || 'check SMTP config'}).`
        );
        await loadRequests();
      }
    } catch {
      setErrorMsg('Failed to approve request.');
    } finally {
      setProcessing(false);
      setAcceptTarget(null);
      setSelected(null);
    }
  }

  async function handleRejectSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!rejectTarget || processing) return;
    setProcessing(true);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/admin/registration-requests/${rejectTarget.id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: rejectReason }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to reject request.');
      } else {
        setNotice(`Rejected registration request for ${rejectTarget.full_name}.`);
        await loadRequests();
      }
    } catch {
      setErrorMsg('Failed to reject request.');
    } finally {
      setProcessing(false);
      setRejectTarget(null);
      setRejectReason('');
      setSelected(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Resident Registration Requests"
        description="Review and approve new Resident access requests"
        actions={
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 text-xs font-semibold border border-amber-200">
            {pendingCount} Pending
          </span>
        }
      />

      {notice && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
          <Check className="w-4 h-4 shrink-0" />
          {notice}
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {errorMsg}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(['Pending', 'Approved', 'Rejected', 'ALL'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
              statusFilter === tab
                ? 'bg-[#2563EB] text-white border-[#2563EB]'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab === 'ALL' ? 'All Requests' : tab}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <p className="p-6 text-sm text-slate-500">Loading registration requests...</p>
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No registration requests"
            description="There are no requests in this status category."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500 uppercase">
                  <th className="py-3 px-4">Applicant</th>
                  <th className="py-3 px-4">Email & Phone</th>
                  <th className="py-3 px-4">Flat</th>
                  <th className="py-3 px-4">Occupancy</th>
                  <th className="py-3 px-4">Vehicles</th>
                  <th className="py-3 px-4">Submitted</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-medium text-slate-900">{row.full_name}</td>
                    <td className="py-3 px-4 text-xs">
                      <p className="text-slate-800">
                        {isPhoneRegistrationEmail(row.email)
                          ? 'Phone registration'
                          : row.email || '—'}
                      </p>
                      <p className="text-slate-500">{row.phone || 'No phone'}</p>
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {getFlatLabel(row)}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">{row.occupancy_type}</td>
                    <td className="py-3 px-4 text-xs text-slate-700">
                      <p className="font-medium text-slate-800">
                        2 Wheeler: {Number(row.two_wheeler_count ?? 0)}
                      </p>
                      <p className="text-slate-500">
                        4 Wheeler: {Number(row.four_wheeler_count ?? 0)}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500">
                      {new Date(row.created_at).toLocaleDateString('en-IN')}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={row.status.toUpperCase()} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelected(row)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View
                        </button>
                        {row.status === 'Pending' && (
                          <>
                            <button
                              type="button"
                              disabled={processing}
                              onClick={() => setAcceptTarget(row)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Accept
                            </button>
                            <button
                              type="button"
                              disabled={processing}
                              onClick={() => {
                                setRejectTarget(row);
                                setRejectReason('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-red-600 text-xs font-medium hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Request Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">{selected.full_name}</h3>
                <p className="text-xs text-slate-500">
                  Flat {getFlatLabel(selected)} · {selected.occupancy_type}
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
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Email</span>
                <span className="font-medium text-slate-900">
                  {isPhoneRegistrationEmail(selected.email)
                    ? 'Phone registration'
                    : selected.email || '—'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Phone</span>
                <span className="font-medium text-slate-900">{selected.phone}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Two-Wheelers</span>
                <span className="font-medium text-slate-900">
                  {Number(selected.two_wheeler_count ?? 0)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Four-Wheelers</span>
                <span className="font-medium text-slate-900">
                  {Number(selected.four_wheeler_count ?? 0)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Status</span>
                <StatusBadge status={selected.status.toUpperCase()} />
              </div>
              {selected.status === 'Approved' && (
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">Approved By</span>
                  <span className="text-right font-medium text-slate-900">
                    {selected.approved_by_name || 'Admin'}
                    {selected.approved_at ? ` · ${new Date(selected.approved_at).toLocaleDateString('en-IN')}` : ''}
                  </span>
                </div>
              )}
              {selected.status === 'Rejected' && selected.rejection_reason && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 mt-2">
                  Rejection Reason: {selected.rejection_reason}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(acceptTarget)}
        title="Accept Registration Request"
        message={`Approve ${acceptTarget?.full_name} for Flat ${acceptTarget ? getFlatLabel(acceptTarget) : ''}? This will create their active Resident account and enable portal access.`}
        confirmLabel={processing ? 'Approving...' : 'Accept'}
        onConfirm={() => acceptTarget && handleAccept(acceptTarget)}
        onCancel={() => setAcceptTarget(null)}
      />

      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <form
            onSubmit={handleRejectSubmit}
            className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Reject Request · {rejectTarget.full_name}
            </h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Rejection Reason (Optional)
              </label>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Enter reason for rejection..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={processing}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700 disabled:opacity-50 cursor-pointer"
              >
                {processing ? 'Rejecting...' : 'Reject'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
