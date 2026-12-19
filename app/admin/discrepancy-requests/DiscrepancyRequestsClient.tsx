'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  History,
  Loader2,
  MessageSquare,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Wallet,
  X,
} from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import {
  DiscrepancyRequest,
  ResidentHistoryBill,
} from '@/lib/admin/types';

type RequestFilter = 'ALL' | 'UNDER_REVIEW' | 'RESOLVED' | 'BILL_RECHECK';

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value || 0);
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function billStatusStyle(status: string): string {
  if (status === 'Paid') return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (status === 'Overdue') return 'border-red-200 bg-red-50 text-red-700';
  return 'border-amber-200 bg-amber-50 text-amber-700';
}

function paymentStatusStyle(status: string): string {
  if (status === 'Approved') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (status === 'Rejected') return 'bg-red-50 text-red-700 border-red-200';
  return 'bg-amber-50 text-amber-700 border-amber-200';
}

export function DiscrepancyRequestsClient() {
  const [requests, setRequests] = useState<DiscrepancyRequest[]>([]);
  const [selected, setSelected] = useState<DiscrepancyRequest | null>(null);
  const [newStatus, setNewStatus] = useState<'UNDER_REVIEW' | 'RESOLVED'>('UNDER_REVIEW');
  const [adminResponse, setAdminResponse] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<RequestFilter>('ALL');
  const [showCreate, setShowCreate] = useState(false);
  const [postTitle, setPostTitle] = useState('');
  const [postCategory, setPostCategory] = useState('General');
  const [postDescription, setPostDescription] = useState('');
  const [creatingPost, setCreatingPost] = useState(false);
  const [createError, setCreateError] = useState('');

  const loadRequests = useCallback(async (showLoader = false) => {
    if (showLoader) setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/discrepancy-requests', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || 'Failed to load resident requests.');
      setRequests(Array.isArray(data?.requests) ? data.requests : []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load resident requests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRequests(true);
  }, [loadRequests]);

  const stats = useMemo(() => {
    return {
      total: requests.length,
      billRecheck: requests.filter((r) => r.isBillRecheck).length,
      underReview: requests.filter((r) => r.status === 'UNDER_REVIEW').length,
      resolved: requests.filter((r) => r.status === 'RESOLVED').length,
    };
  }, [requests]);

  const visibleRequests = useMemo(() => {
    const query = search.trim().toLowerCase();
    return requests.filter((req) => {
      if (filter === 'UNDER_REVIEW' && req.status !== 'UNDER_REVIEW') return false;
      if (filter === 'RESOLVED' && req.status !== 'RESOLVED') return false;
      if (filter === 'BILL_RECHECK' && !req.isBillRecheck) return false;
      if (!query) return true;
      return [
        req.requestId,
        req.flatNumber,
        req.residentName,
        req.residentEmail,
        req.category,
        req.title,
        req.relatedRef,
        req.billNumber,
        req.description,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    });
  }, [requests, search, filter]);

  const openRequest = (req: DiscrepancyRequest) => {
    setSelected(req);
    setNewStatus(req.status === 'RESOLVED' ? 'RESOLVED' : 'UNDER_REVIEW');
    setAdminResponse(req.adminResponse || '');
    setNotice('');
    setErrorMsg('');
  };

  const closeModal = () => {
    if (isSubmitting) return;
    setSelected(null);
  };

  const handleUpdate = async () => {
    if (!selected) return;
    setIsSubmitting(true);
    setErrorMsg('');
    setNotice('');
    try {
      const res = await fetch('/api/admin/discrepancy-requests', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: selected.id,
          status: newStatus,
          admin_response: adminResponse.trim(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || 'Failed to update request.');

      const updatedFields = {
        status: newStatus,
        adminResponse: data?.request?.admin_response ?? (adminResponse.trim() || undefined),
        reviewedAt: data?.request?.reviewed_at ?? new Date().toISOString(),
      };
      setRequests((prev) =>
        prev.map((req) => (req.id === selected.id ? { ...req, ...updatedFields } : req))
      );
      setSelected((prev) => (prev ? { ...prev, ...updatedFields } : prev));
      setNotice('Request updated successfully.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const filterTabs: { id: RequestFilter; label: string; count: number }[] = [
    { id: 'ALL', label: 'All Requests', count: stats.total },
    { id: 'BILL_RECHECK', label: 'Bill Recheck', count: stats.billRecheck },
    { id: 'UNDER_REVIEW', label: 'Under Review', count: stats.underReview },
    { id: 'RESOLVED', label: 'Resolved', count: stats.resolved },
  ];

  const handleCreatePost = async (event: React.FormEvent) => {
    event.preventDefault();
    setCreateError('');
    if (postTitle.trim().length < 3) {
      setCreateError('Please enter a title (at least 3 characters).');
      return;
    }
    if (postDescription.trim().length < 5) {
      setCreateError('Please enter a description (at least 5 characters).');
      return;
    }
    setCreatingPost(true);
    try {
      const res = await fetch('/api/admin/posts', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          post_type: 'PROBLEM',
          title: postTitle.trim(),
          description: postDescription.trim(),
          category: postCategory.trim() || 'General',
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || 'Failed to create post.');
      setShowCreate(false);
      setPostTitle('');
      setPostCategory('General');
      setPostDescription('');
      await loadRequests();
      setNotice('Post created successfully.');
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create post.');
    } finally {
      setCreatingPost(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Resident Posts & Requests"
        description="Create posts and review resident complaints or bill recheck requests along with each resident's billing and payment history."
        actions={
          <button
            type="button"
            onClick={() => {
              setCreateError('');
              setShowCreate(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            New Post
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">Total Requests</p>
            <MessageSquare className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{stats.total}</p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-amber-700">Bill Recheck</p>
            <Receipt className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-900">{stats.billRecheck}</p>
        </div>
        <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-sky-700">Under Review</p>
            <Clock className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-sky-900">{stats.underReview}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-emerald-700">Resolved</p>
            <Check className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-900">{stats.resolved}</p>
        </div>
      </div>

      {errorMsg && !selected && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {filterTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  filter === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                    filter === tab.id ? 'bg-white/20 text-white' : 'bg-white text-slate-500'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <div className="relative flex-1 lg:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search resident, flat, bill no…"
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>
            <button
              type="button"
              onClick={() => void loadRequests(true)}
              disabled={loading}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              aria-label="Refresh requests"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {loading && requests.length === 0 ? (
          <div className="flex items-center justify-center gap-2 px-4 py-14 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading resident requests…
          </div>
        ) : visibleRequests.length === 0 ? (
          <div className="px-4 py-14 text-center">
            <MessageSquare className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-slate-700">No requests found</p>
            <p className="mt-1 text-xs text-slate-500">
              Resident complaints and bill recheck requests will appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Request</th>
                  <th className="px-4 py-3 font-semibold">Resident</th>
                  <th className="px-4 py-3 font-semibold">Type &amp; Subject</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRequests.map((req) => (
                  <tr key={req.id} className="align-top hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <p className="font-mono text-xs font-semibold text-slate-800">
                        {req.requestId}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">{formatDate(req.submittedAt || req.submittedDate)}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-slate-900">{req.residentName}</p>
                      <p className="mt-0.5 text-xs text-slate-500">Flat {req.flatNumber}</p>
                      {req.residentPhone && (
                        <p className="mt-0.5 text-xs text-slate-400">{req.residentPhone}</p>
                      )}
                    </td>
                    <td className="max-w-[360px] px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                            req.isBillRecheck
                              ? 'border-amber-200 bg-amber-50 text-amber-800'
                              : 'border-slate-200 bg-slate-100 text-slate-700'
                          }`}
                        >
                          {req.isBillRecheck ? 'Bill Recheck' : req.category}
                        </span>
                        {req.billNumber && (
                          <span className="font-mono text-[11px] font-semibold text-amber-800">
                            {req.billNumber}
                          </span>
                        )}
                        {!req.isBillRecheck && (req.upvotes || 0) > 0 && (
                          <span className="text-[11px] text-slate-500">{req.upvotes} upvotes</span>
                        )}
                      </div>
                      <p className="mt-1.5 line-clamp-2 font-medium text-slate-800">{req.title}</p>
                      <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">{req.description}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          req.status === 'RESOLVED'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-sky-200 bg-sky-50 text-sky-700'
                        }`}
                      >
                        {req.status === 'RESOLVED' ? 'Resolved' : 'Under Review'}
                      </span>
                      {req.adminResponse && (
                        <p className="mt-1 text-[11px] text-slate-500">Response added</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => openRequest(req)}
                        className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Resident request details"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <div className="max-h-[94vh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-2xl sm:max-w-3xl sm:rounded-2xl">
            <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-500">
                    {selected.requestId}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                      selected.isBillRecheck
                        ? 'border-amber-200 bg-amber-50 text-amber-800'
                        : 'border-slate-200 bg-slate-100 text-slate-700'
                    }`}
                  >
                    {selected.isBillRecheck ? 'Bill Recheck Request' : selected.category}
                  </span>
                </div>
                <h2 className="mt-1 truncate text-base font-bold text-slate-900">
                  {selected.title || selected.category}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {selected.residentName} · Flat {selected.flatNumber} ·{' '}
                  {formatDateTime(selected.submittedAt || selected.submittedDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                disabled={isSubmitting}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
                aria-label="Close request"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-5 p-5">
              <section className="rounded-2xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">Request Details</h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    {selected.relatedRef && (
                      <span>
                        Ref: <strong className="text-slate-700">{selected.relatedRef}</strong>
                      </span>
                    )}
                    {!selected.isBillRecheck && (selected.upvotes || 0) > 0 && (
                      <span>{selected.upvotes} resident upvotes</span>
                    )}
                  </div>
                </div>
                <p className="mt-3 whitespace-pre-line rounded-xl bg-slate-50 p-3 text-sm leading-relaxed text-slate-700">
                  {selected.description}
                </p>
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">
                  {selected.residentEmail && <span>Email: {selected.residentEmail}</span>}
                  {selected.residentPhone && <span>Phone: {selected.residentPhone}</span>}
                </div>
                {selected.adminResponse && (
                  <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                      Admin response
                    </p>
                    <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-emerald-900">
                      {selected.adminResponse}
                    </p>
                    {selected.reviewedAt && (
                      <p className="mt-1.5 text-[11px] text-emerald-700/80">
                        Updated {formatDateTime(selected.reviewedAt)}
                      </p>
                    )}
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <History className="h-4 w-4 text-slate-500" />
                    <h3 className="text-sm font-bold text-slate-900">
                      Resident Billing &amp; Payment History
                    </h3>
                  </div>
                  {selected.billNumber && (
                    <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-amber-800">
                      Recheck: {selected.billNumber}
                    </span>
                  )}
                </div>

                {selected.residentHistory ? (
                  <>
                    <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
                      <div className="rounded-xl bg-slate-50 p-3">
                        <p className="text-[11px] font-medium text-slate-500">Total Bills</p>
                        <p className="mt-1 text-lg font-bold text-slate-900">
                          {selected.residentHistory.total_bills}
                        </p>
                      </div>
                      <div className="rounded-xl bg-emerald-50 p-3">
                        <p className="text-[11px] font-medium text-emerald-700">Total Paid</p>
                        <p className="mt-1 text-sm font-bold text-emerald-900">
                          {formatCurrency(selected.residentHistory.total_paid)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-amber-50 p-3">
                        <p className="text-[11px] font-medium text-amber-700">Outstanding</p>
                        <p className="mt-1 text-sm font-bold text-amber-900">
                          {formatCurrency(selected.residentHistory.total_outstanding)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-red-50 p-3">
                        <p className="text-[11px] font-medium text-red-700">Overdue Bills</p>
                        <p className="mt-1 text-lg font-bold text-red-900">
                          {selected.residentHistory.overdue_bills}
                        </p>
                      </div>
                    </div>

                    {selected.residentHistory.bills.length === 0 ? (
                      <p className="mt-4 rounded-xl border border-dashed border-slate-300 p-5 text-center text-xs text-slate-500">
                        No maintenance bills found for this resident.
                      </p>
                    ) : (
                      <div className="mt-3 max-h-80 space-y-2 overflow-y-auto pr-1">
                        {selected.residentHistory.bills.map((bill: ResidentHistoryBill) => {
                          const isTarget = selected.billNumber === bill.bill_number;
                          return (
                            <div
                              key={bill.bill_id}
                              className={`rounded-xl border p-3 ${
                                isTarget
                                  ? 'border-amber-300 bg-amber-50/50 ring-2 ring-amber-100'
                                  : 'border-slate-200 bg-white'
                              }`}
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-mono text-xs font-semibold text-slate-800">
                                      {bill.bill_number}
                                    </span>
                                    <span className="text-xs text-slate-500">{bill.period_label}</span>
                                    {isTarget && (
                                      <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                                        Requested bill
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-1 text-[11px] text-slate-500">
                                    Due {formatDate(bill.due_date)}
                                  </p>
                                </div>
                                <span
                                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${billStatusStyle(bill.status)}`}
                                >
                                  {bill.status}
                                </span>
                              </div>

                              <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-5">
                                <div>
                                  <p className="text-[10px] uppercase tracking-wide text-slate-400">Base</p>
                                  <p className="font-semibold text-slate-700">
                                    {formatCurrency(bill.base_amount)}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[10px] uppercase tracking-wide text-slate-400">Interest</p>
                                  <p className="font-semibold text-slate-700">
                                    {formatCurrency(bill.late_fee)}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[10px] uppercase tracking-wide text-slate-400">Total</p>
                                  <p className="font-semibold text-slate-700">
                                    {formatCurrency(bill.total_amount)}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[10px] uppercase tracking-wide text-slate-400">Paid</p>
                                  <p className="font-semibold text-emerald-700">
                                    {formatCurrency(bill.paid_amount)}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[10px] uppercase tracking-wide text-slate-400">Outstanding</p>
                                  <p className="font-semibold text-amber-800">
                                    {formatCurrency(bill.outstanding)}
                                  </p>
                                </div>
                              </div>

                              {bill.payments.length > 0 && (
                                <div className="mt-2.5 space-y-1.5 border-t border-slate-100 pt-2.5">
                                  {bill.payments.map((payment) => (
                                    <div
                                      key={payment.payment_id}
                                      className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px]"
                                    >
                                      <div className="flex items-center gap-1.5 text-slate-600">
                                        <Wallet className="h-3 w-3 text-slate-400" />
                                        <span className="font-semibold text-slate-800">
                                          {formatCurrency(payment.amount)}
                                        </span>
                                        <span>{payment.payment_method}</span>
                                        <span className="text-slate-400">
                                          {formatDate(payment.payment_date || payment.submitted_at)}
                                        </span>
                                      </div>
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span
                                          className={`rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${paymentStatusStyle(payment.status)}`}
                                        >
                                          {payment.status}
                                        </span>
                                        {payment.rejection_reason && (
                                          <span className="text-[10px] text-red-600">
                                            {payment.rejection_reason}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="mt-3 text-xs text-slate-500">No billing history available.</p>
                )}
              </section>

              <section className="rounded-2xl border border-slate-200 p-4">
                <h3 className="text-sm font-bold text-slate-900">Update Request</h3>
                {notice && (
                  <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
                    {notice}
                  </div>
                )}
                {errorMsg && (
                  <div className="mt-2 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}
                <div className="mt-3 grid gap-3 sm:grid-cols-[180px_1fr]">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Status
                    </label>
                    <select
                      value={newStatus}
                      onChange={(event) =>
                        setNewStatus(event.target.value as 'UNDER_REVIEW' | 'RESOLVED')
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    >
                      <option value="UNDER_REVIEW">Under Review</option>
                      <option value="RESOLVED">Resolved</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Response to resident (optional)
                    </label>
                    <textarea
                      value={adminResponse}
                      onChange={(event) => setAdminResponse(event.target.value)}
                      rows={3}
                      maxLength={1000}
                      placeholder="Example: Checked the bill and payment records. Interest has been corrected."
                      className="w-full resize-y rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                </div>
                <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={isSubmitting}
                    className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={handleUpdate}
                    disabled={isSubmitting}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    Save Update
                  </button>
                </div>
              </section>
            </div>
          </div>
        </div>
      )}

      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Create post"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !creatingPost) setShowCreate(false);
          }}
        >
          <form
            onSubmit={handleCreatePost}
            className="max-h-[94vh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-2xl sm:max-w-lg sm:rounded-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Create a new post</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  This post will be visible to residents in their community board.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !creatingPost && setShowCreate(false)}
                disabled={creatingPost}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
                aria-label="Close create post"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4 p-5">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Title
                </label>
                <input
                  type="text"
                  value={postTitle}
                  onChange={(event) => setPostTitle(event.target.value)}
                  maxLength={140}
                  placeholder="Example: Water supply maintenance on Sunday"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Category
                </label>
                <input
                  type="text"
                  value={postCategory}
                  onChange={(event) => setPostCategory(event.target.value)}
                  maxLength={80}
                  placeholder="General"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Description
                </label>
                <textarea
                  value={postDescription}
                  onChange={(event) => setPostDescription(event.target.value)}
                  rows={4}
                  maxLength={2000}
                  placeholder="Write the post details..."
                  className="w-full resize-y rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>
              {createError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{createError}</span>
                </div>
              )}
              <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  disabled={creatingPost}
                  className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingPost}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {creatingPost && <Loader2 className="h-4 w-4 animate-spin" />}
                  Publish Post
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
