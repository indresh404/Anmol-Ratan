'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock,
  Loader2,
  RefreshCw,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { isPhoneRegistrationEmail } from '@/lib/resident/phone';

interface Assignment {
  assignment_id: number;
  resident_id: string;
  resident_name: string;
  resident_email: string;
  resident_phone: string;
  occupancy_type: 'Owner' | 'Tenant';
  two_wheeler_count: number;
  four_wheeler_count: number;
  flat_id: number;
  flat_label: string;
  bhk: number | null;
  approval_status: 'Pending' | 'Approved' | 'Rejected';
  approved_by_name: string | null;
  approved_at: string | null;
  created_at: string;
  ended_at: string | null;
}

function formatDate(value: string | null): string {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function FlatManagementClient() {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filter, setFilter] = useState<'Pending' | 'Approved' | 'Rejected' | 'All'>('Pending');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [confirming, setConfirming] = useState<{
    assignment: Assignment;
    action: 'approve' | 'reject';
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/super-admin/assignments', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to load assignments.');
      setAssignments((json.assignments ?? []) as Assignment[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load assignments.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(
    () => ({
      Pending: assignments.filter((a) => a.approval_status === 'Pending').length,
      Approved: assignments.filter((a) => a.approval_status === 'Approved').length,
      Rejected: assignments.filter((a) => a.approval_status === 'Rejected').length,
      All: assignments.length,
    }),
    [assignments]
  );

  const visible = useMemo(
    () =>
      assignments.filter((a) => filter === 'All' || a.approval_status === filter),
    [assignments, filter]
  );

  async function review(assignment: Assignment, action: 'approve' | 'reject') {
    setBusyId(assignment.assignment_id);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/super-admin/assignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignment_id: assignment.assignment_id, action }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || `Could not ${action} assignment.`);
      setConfirming(null);
      setNotice(
        action === 'approve'
          ? `Approved ${assignment.resident_name}'s assignment to ${assignment.flat_label}. Only this flat is mapped to the resident.`
          : `Rejected ${assignment.resident_name}'s request for ${assignment.flat_label}.`
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not ${action} assignment.`);
      setConfirming(null);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Flat Assignments"
        description="Approve a resident's requested flat. Approval maps only the requested flat and enables billing for it."
        actions={
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        }
      />

      {notice && (
        <div className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" /> {notice}
          </span>
          <button type="button" onClick={() => setNotice('')} aria-label="Dismiss message">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> {error}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-5">
        {(
          [
            ['Pending', 'Awaiting Review', Clock, 'amber'],
            ['Approved', 'Approved', CheckCircle2, 'emerald'],
            ['Rejected', 'Rejected', ThumbsDown, 'red'],
            ['All', 'Total Requests', ClipboardList, 'blue'],
          ] as const
        ).map(([key, label, Icon, tone]) => {
          const tones = {
            amber: 'bg-amber-50 text-amber-600',
            emerald: 'bg-emerald-50 text-emerald-600',
            red: 'bg-red-50 text-red-600',
            blue: 'bg-blue-50 text-[#2563EB]',
          };
          return (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`text-left bg-white rounded-xl border p-4 flex items-center gap-3 transition-colors ${
                filter === key ? 'border-[#2563EB] ring-2 ring-blue-100' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${tones[tone]}`}>
                <Icon className="w-4 h-4" />
              </div>
              <div>
                <p className="text-lg font-semibold text-slate-900 leading-tight">{counts[key]}</p>
                <p className="text-[11px] text-slate-500">{label}</p>
              </div>
            </button>
          );
        })}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">{filter} Requests</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Occupancy policy allows at most one active Owner and one active Tenant per flat.
          </p>
        </div>

        {loading && assignments.length === 0 ? (
          <div className="p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading assignments...
          </div>
        ) : visible.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
              <ClipboardList className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">No {filter.toLowerCase()} requests</h3>
            <p className="text-xs text-slate-500 mt-1">
              Resident flat requests will appear here after they complete their profile.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="text-left font-medium px-5 py-3">Resident</th>
                  <th className="text-left font-medium px-4 py-3">Requested Flat</th>
                  <th className="text-left font-medium px-4 py-3">Occupancy & Vehicles</th>
                  <th className="text-left font-medium px-4 py-3">Status</th>
                  <th className="text-left font-medium px-4 py-3">Requested</th>
                  <th className="text-right font-medium px-5 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((a) => (
                  <tr key={a.assignment_id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">{a.resident_name}</p>
                      <p className="text-xs text-slate-500">
                        {isPhoneRegistrationEmail(a.resident_email)
                          ? 'Phone registration'
                          : a.resident_email}
                      </p>
                      <p className="text-xs text-slate-400">{a.resident_phone || 'No phone'}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-slate-800">{a.flat_label}</p>
                      <p className="text-xs text-slate-500">{a.bhk ? `${a.bhk} BHK` : '—'}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={a.occupancy_type} />
                      <p className="text-xs font-medium text-slate-700 mt-1.5">
                        Two-Wheeler: {a.two_wheeler_count}
                      </p>
                      <p className="text-xs text-slate-500">
                        Four-Wheeler: {a.four_wheeler_count}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={a.approval_status} />
                      {a.approval_status === 'Approved' && (
                        <p className="text-[11px] text-slate-400 mt-1">
                          {a.approved_by_name || 'Admin'} · {formatDate(a.approved_at)}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500">{formatDate(a.created_at)}</td>
                    <td className="px-5 py-3.5">
                      {a.approval_status === 'Pending' ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirming({ assignment: a, action: 'approve' })}
                            disabled={busyId === a.assignment_id}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-600 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
                          >
                            {busyId === a.assignment_id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <ThumbsUp className="w-3.5 h-3.5" />
                            )}
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirming({ assignment: a, action: 'reject' })}
                            disabled={busyId === a.assignment_id}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-red-200 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-60"
                          >
                            <ThumbsDown className="w-3.5 h-3.5" /> Reject
                          </button>
                        </div>
                      ) : (
                        <p className="text-right text-xs text-slate-400">Reviewed</p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {confirming && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-sm p-5">
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                  confirming.action === 'approve'
                    ? 'bg-emerald-50 text-emerald-600'
                    : 'bg-red-50 text-red-600'
                }`}
              >
                {confirming.action === 'approve' ? (
                  <ThumbsUp className="w-5 h-5" />
                ) : (
                  <ThumbsDown className="w-5 h-5" />
                )}
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {confirming.action === 'approve' ? 'Approve assignment?' : 'Reject assignment?'}
                </h2>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  {confirming.action === 'approve' ? (
                    <>
                      Map only <span className="font-medium text-slate-700">{confirming.assignment.flat_label}</span> to{' '}
                      <span className="font-medium text-slate-700">{confirming.assignment.resident_name}</span> as{' '}
                      {confirming.assignment.occupancy_type}. This enables billing for the resident on this flat.
                    </>
                  ) : (
                    <>
                      Reject <span className="font-medium text-slate-700">{confirming.assignment.resident_name}</span>&apos;s
                      request for {confirming.assignment.flat_label}. The resident can submit a new request.
                    </>
                  )}
                </p>
                <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 space-y-0.5">
                  <p>Phone: {confirming.assignment.resident_phone || 'Not provided'}</p>
                  <p>
                    Vehicles: {confirming.assignment.two_wheeler_count} two-wheeler(s),{' '}
                    {confirming.assignment.four_wheeler_count} four-wheeler(s)
                  </p>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setConfirming(null)}
                disabled={busyId !== null}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  void review(confirming.assignment, confirming.action)
                }
                disabled={busyId !== null}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-60 ${
                  confirming.action === 'approve'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {busyId !== null && <Loader2 className="w-4 h-4 animate-spin" />}
                {confirming.action === 'approve' ? 'Approve Assignment' : 'Reject Request'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
