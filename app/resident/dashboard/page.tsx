"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  CreditCard,
  Loader2,
  MessageSquare,
  Receipt,
  RefreshCw,
  Send,
  ThumbsUp,
  Wallet,
} from "lucide-react";
import ResidentShell from "@/components/resident/ResidentShell";
import { DocumentManagementClient } from "@/components/documents/DocumentManagementClient";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  useResidentPortal,
} from "@/components/resident/useResidentPortal";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

interface ComplaintItem {
  complaint_id: string;
  resident_id: string;
  resident_name: string;
  flat_label: string | null;
  subject: string;
  description: string;
  status: string;
  created_at: string;
  upvote_count: number;
  upvoted_by_me: boolean;
}

interface AnnouncementItem {
  id: string | number;
  title: string;
  message: string;
  publishedDate: string;
  scope: string;
  author: string;
}

function StatusPill({ status }: { status: string }) {
  const style =
    status === "Paid"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : status === "Partially Paid"
        ? "bg-amber-50 text-amber-700 border-amber-200"
        : status === "Pending Verification"
          ? "bg-blue-50 text-blue-700 border-blue-200"
          : "bg-red-50 text-red-700 border-red-200";
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-full border text-[11px] font-semibold ${style}`}>
      {status}
    </span>
  );
}

export default function ResidentDashboardPage() {
  const { data, loading, refreshing, error, reload, refresh } = useResidentPortal();

  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [announcementsLoading, setAnnouncementsLoading] = useState(true);

  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [complaintsLoading, setComplaintsLoading] = useState(true);
  const [complaintsError, setComplaintsError] = useState("");
  const [complaintNotice, setComplaintNotice] = useState("");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [postingComplaint, setPostingComplaint] = useState(false);
  const [upvotingId, setUpvotingId] = useState<string | null>(null);

  const loadAnnouncements = useCallback(async () => {
    setAnnouncementsLoading(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) return;
      const res = await fetch("/api/resident/announcements", {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: "no-store",
      });
      const json = await res.json();
      if (res.ok && Array.isArray(json.announcements)) {
        setAnnouncements(json.announcements as AnnouncementItem[]);
      }
    } catch {
      // Keep dashboard usable even if announcements fail.
    } finally {
      setAnnouncementsLoading(false);
    }
  }, []);

  const loadComplaints = useCallback(async () => {
    setComplaintsLoading(true);
    setComplaintsError("");
    try {
      const supabase = getSupabaseBrowserClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) return;
      const res = await fetch("/api/resident/complaints", {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to load complaints.");
      setComplaints((json.complaints ?? []) as ComplaintItem[]);
    } catch (err) {
      setComplaintsError(err instanceof Error ? err.message : "Failed to load complaints.");
    } finally {
      setComplaintsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnnouncements();
    void loadComplaints();
  }, [loadAnnouncements, loadComplaints]);

  async function handlePostComplaint(e: React.FormEvent) {
    e.preventDefault();
    if (postingComplaint) return;
    const cleanSubject = subject.trim();
    const cleanDescription = description.trim();
    if (cleanSubject.length < 3) {
      setComplaintsError("Please enter a subject for your complaint.");
      return;
    }
    if (cleanDescription.length < 5) {
      setComplaintsError("Please enter a description for your complaint.");
      return;
    }
    setPostingComplaint(true);
    setComplaintsError("");
    setComplaintNotice("");
    try {
      const supabase = getSupabaseBrowserClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) throw new Error("Please sign in again.");
      const res = await fetch("/api/resident/complaints", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          action: "create",
          subject: cleanSubject,
          description: cleanDescription,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to post complaint.");
      setComplaints((json.complaints ?? []) as ComplaintItem[]);
      setSubject("");
      setDescription("");
      setComplaintNotice("Complaint posted successfully.");
    } catch (err) {
      setComplaintsError(err instanceof Error ? err.message : "Failed to post complaint.");
    } finally {
      setPostingComplaint(false);
    }
  }

  async function handleToggleUpvote(complaintId: string) {
    if (upvotingId !== null) return;
    setUpvotingId(complaintId);
    setComplaintsError("");
    try {
      const supabase = getSupabaseBrowserClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) throw new Error("Please sign in again.");
      const res = await fetch("/api/resident/complaints", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ action: "toggle_upvote", complaint_id: complaintId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to update upvote.");
      setComplaints((json.complaints ?? []) as ComplaintItem[]);
    } catch (err) {
      setComplaintsError(err instanceof Error ? err.message : "Failed to update upvote.");
    } finally {
      setUpvotingId(null);
    }
  }

  const profile = data?.profile;
  const flat = data?.assignment?.flat;
  const latestBill = data?.bills[0] ?? null;
  const pendingBills = (data?.bills ?? []).filter((bill) => bill.outstanding_amount > 0.001);

  return (
    <ResidentShell>
      <div className="space-y-5 sm:space-y-6 text-slate-900">
        <section className="bg-white rounded-[20px] border border-slate-200 p-5 sm:p-6 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wider text-[#2563EB]">Resident Dashboard</p>
          <h1 className="mt-1 text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-slate-900">
            Hello{profile?.name ? `, ${profile.name.split(" ")[0]}` : ""}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {flat ? `Flat ${flat.wing}-${flat.room_no}` : "Your flat is waiting for approval."}
          </p>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Amount Due</p>
              <p className="mt-1 text-xl font-semibold text-slate-900">{formatCurrency(data?.summary.totalOutstanding ?? 0)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Latest Bill</p>
              <p className="mt-1 text-base font-semibold text-slate-900">{latestBill ? latestBill.period_label : "No bill yet"}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Status</p>
              <p className="mt-1 text-base font-semibold text-slate-900">{latestBill ? latestBill.payment_status : "—"}</p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/resident/current-maintenance" className="inline-flex items-center justify-center min-h-[42px] px-4 rounded-xl bg-[#2563EB] text-sm font-semibold text-white hover:bg-blue-700">
              View Current Bill
            </Link>
            <Link href="/resident/pending-maintenance" className="inline-flex items-center justify-center min-h-[42px] px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50">
              Pay / Pending Bills
            </Link>
          </div>
        </section>

        {error && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            <span className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </span>
            <button
              type="button"
              onClick={() => void reload()}
              className="self-start sm:self-auto px-3 py-1.5 rounded-lg border border-red-300 bg-white text-xs font-semibold hover:bg-red-50"
            >
              Try again
            </button>
          </div>
        )}

        <section className="rounded-[20px] border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">📢 Society Announcements</h3>
            <p className="text-xs text-slate-500 mt-0.5">Latest updates from admin/society office.</p>
          </div>
          <div className="p-4">
            {announcementsLoading ? (
              <div className="space-y-3">
                <div className="h-14 rounded-xl bg-slate-100 animate-pulse" />
                <div className="h-14 rounded-xl bg-slate-100 animate-pulse" />
              </div>
            ) : announcements.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-600">
                No announcements right now.
              </div>
            ) : (
              <div className="space-y-3">
                {announcements.slice(0, 3).map((item) => (
                  <div key={String(item.id)} className="rounded-xl border border-blue-100 bg-blue-50/40 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                      <span className="shrink-0 text-[11px] text-slate-500">{item.publishedDate || ""}</span>
                    </div>
                    <p className="mt-1 text-sm text-slate-700 whitespace-pre-line">{item.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <DocumentManagementClient canManage={false} residentAccess />

        {loading && !data ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="h-28 rounded-[20px] border border-slate-200 bg-white animate-pulse" />
              <div className="h-28 rounded-[20px] border border-slate-200 bg-white animate-pulse" />
              <div className="h-28 rounded-[20px] border border-slate-200 bg-white animate-pulse" />
            </div>
            <div className="h-64 rounded-[20px] border border-slate-200 bg-white animate-pulse" />
          </div>
        ) : data ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white rounded-[20px] border border-slate-200 p-5 shadow-xs flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">Total Outstanding</p>
                  <p className="text-xl font-semibold tracking-tight text-slate-900">
                    {formatCurrency(data.summary.totalOutstanding)}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {pendingBills.length} unpaid bill{pendingBills.length === 1 ? "" : "s"}
                  </p>
                </div>
              </div>
              <div className="bg-white rounded-[20px] border border-slate-200 p-5 shadow-xs flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">Approved Payments</p>
                  <p className="text-xl font-semibold tracking-tight text-slate-900">
                    {formatCurrency(data.summary.totalPaid)}
                  </p>
                  <p className="text-[11px] text-slate-400">Verified by the Society</p>
                </div>
              </div>
              <div className="bg-white rounded-[20px] border border-slate-200 p-5 shadow-xs flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center shrink-0">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">Total Bills</p>
                  <p className="text-xl font-semibold tracking-tight text-slate-900">
                    {data.summary.totalBills}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {data.summary.previousArrears > 0
                      ? `Previous arrears ${formatCurrency(data.summary.previousArrears)}`
                      : "No previous arrears"}
                  </p>
                </div>
              </div>
            </div>

            <section className="rounded-[20px] border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-slate-500">Latest Maintenance Bill</p>
                  <h2 className="mt-1 text-lg sm:text-xl font-semibold tracking-[-0.02em]">
                    {latestBill ? latestBill.period_label : "No bills generated yet"}
                  </h2>
                  {latestBill && (
                    <p className="mt-1 text-xs text-slate-500">
                      Bill {latestBill.bill_number} · Due {formatDate(latestBill.due_date)}
                    </p>
                  )}
                </div>
                {latestBill && <StatusPill status={latestBill.payment_status} />}
              </div>

              {latestBill ? (
                <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-3 gap-5">
                  <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-xl border border-slate-200 p-3">
                      <p className="text-[11px] text-slate-500">Current Bill</p>
                      <p className="mt-1 text-base font-semibold">{formatCurrency(latestBill.total_amount)}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-3">
                      <p className="text-[11px] text-slate-500">Previous Arrears</p>
                      <p className="mt-1 text-base font-semibold">{formatCurrency(latestBill.previous_arrears)}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-3">
                      <p className="text-[11px] text-slate-500">Amount Paid</p>
                      <p className="mt-1 text-base font-semibold text-emerald-700">
                        {formatCurrency(latestBill.paid_amount)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-3">
                      <p className="text-[11px] text-slate-500">Remaining</p>
                      <p className="mt-1 text-base font-semibold text-red-600">
                        {formatCurrency(latestBill.outstanding_amount)}
                      </p>
                    </div>
                    <div className="col-span-2 sm:col-span-4 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays className="w-3.5 h-3.5 text-slate-400" />
                        Due {formatDate(latestBill.due_date)}
                      </span>
                      {latestBill.total_due > 0 && (
                        <span className="font-semibold text-slate-900">
                          Total amount due: {formatCurrency(latestBill.total_due)}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col justify-center gap-2.5">
                    <Link
                      href="/resident/current-maintenance"
                      className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl bg-[#2563EB] text-sm font-semibold text-white hover:bg-blue-700"
                    >
                      View Current Bill <ArrowUpRight className="w-4 h-4" />
                    </Link>
                    {latestBill.outstanding_amount > 0 &&
                      latestBill.display_status !== "Pending Verification" && (
                        <Link
                          href="/resident/pending-maintenance"
                          className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <CreditCard className="w-4 h-4" /> Pay Outstanding
                        </Link>
                      )}
                    {latestBill.display_status === "Pending Verification" && (
                      <p className="text-xs text-blue-700 bg-blue-50 border border-blue-200 rounded-xl px-3 py-2 text-center">
                        Payment submitted and awaiting verification.
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-8 text-center">
                  <Receipt className="w-9 h-9 text-slate-300 mx-auto" />
                  <p className="mt-2 text-sm font-medium text-slate-700">
                    No maintenance bills generated yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Your bills will appear here once generated by the Super Admin.
                  </p>
                </div>
              )}
            </section>

            <section className="rounded-[20px] border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Pending Maintenance</h3>
                  <p className="text-xs text-slate-500 mt-0.5">All bills with an outstanding balance.</p>
                </div>
                <Link
                  href="/resident/pending-maintenance"
                  className="text-xs font-semibold text-[#2563EB] inline-flex items-center gap-1 hover:underline"
                >
                  View all <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              {pendingBills.length === 0 ? (
                <div className="p-8 text-center">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                  <p className="mt-2 text-sm font-medium text-slate-800">No pending dues</p>
                  <p className="mt-1 text-xs text-slate-500">All your bills are fully paid.</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {pendingBills.map((bill) => (
                    <div
                      key={bill.bill_id}
                      className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{bill.period_label}</p>
                        <p className="text-xs text-slate-500">
                          Bill {bill.bill_number} · Due {formatDate(bill.due_date)}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <StatusPill status={bill.payment_status} />
                        <p className="text-sm font-semibold text-red-600">
                          {formatCurrency(bill.outstanding_amount)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-[20px] border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#2563EB]" />
                  <h3 className="text-sm font-semibold text-slate-900">Post a Complaint</h3>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Share a society issue with a subject and description. Other residents can upvote it.
                </p>
              </div>

              <form onSubmit={handlePostComplaint} className="p-5 space-y-3 border-b border-slate-100 bg-slate-50/40">
                {complaintNotice && (
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                    <CheckCircle2 className="w-4 h-4 shrink-0" /> {complaintNotice}
                  </div>
                )}
                {complaintsError && (
                  <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    <AlertCircle className="w-4 h-4 shrink-0" /> {complaintsError}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Subject
                  </label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    maxLength={140}
                    placeholder="e.g. Water leakage near B-wing staircase"
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Description
                  </label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    maxLength={2000}
                    rows={3}
                    placeholder="Describe the issue in detail..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100 resize-y"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={postingComplaint}
                    className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-xl bg-[#2563EB] text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {postingComplaint ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    {postingComplaint ? "Posting..." : "Post Complaint"}
                  </button>
                </div>
              </form>

              <div className="px-5 py-4">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Resident Complaints
                  </h4>
                  <span className="text-[11px] text-slate-400">
                    {complaints.length} post{complaints.length === 1 ? "" : "s"}
                  </span>
                </div>

                {complaintsLoading ? (
                  <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading complaints...
                  </div>
                ) : complaints.length === 0 ? (
                  <div className="py-8 text-center">
                    <MessageSquare className="w-8 h-8 text-slate-300 mx-auto" />
                    <p className="mt-2 text-sm font-medium text-slate-700">No complaints posted yet</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Be the first to report a society issue.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {complaints.map((complaint) => (
                      <article
                        key={complaint.complaint_id}
                        className="rounded-xl border border-slate-200 p-4 bg-white"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h5 className="text-sm font-semibold text-slate-900">
                              {complaint.subject}
                            </h5>
                            <p className="mt-1 text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                              {complaint.description}
                            </p>
                            <p className="mt-2 text-[11px] text-slate-400">
                              {complaint.resident_name}
                              {complaint.flat_label ? ` · ${complaint.flat_label}` : ""} ·{" "}
                              {formatDateTime(complaint.created_at)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleToggleUpvote(complaint.complaint_id)}
                            disabled={upvotingId !== null}
                            aria-pressed={complaint.upvoted_by_me}
                            aria-label={complaint.upvoted_by_me ? "Remove upvote" : "Upvote complaint"}
                            className={`inline-flex items-center gap-2 min-h-[40px] px-3 py-2 rounded-xl border text-sm font-semibold shrink-0 transition-colors disabled:opacity-60 ${
                              complaint.upvoted_by_me
                                ? "bg-orange-50 border-orange-300 text-orange-700"
                                : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            {upvotingId === complaint.complaint_id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <span className="inline-flex items-center gap-1.5">
                                <ThumbsUp className={`w-4 h-4 ${complaint.upvoted_by_me ? "fill-current" : ""}`} />
                                <span className="text-[11px] uppercase tracking-wide">Upvote</span>
                              </span>
                            )}
                            <span className="min-w-[1.25rem] text-center tabular-nums">{complaint.upvote_count}</span>
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </>
        ) : !error ? (
          <div className="rounded-[20px] border border-slate-200 bg-white p-10 text-center shadow-xs">
            <Loader2 className="w-6 h-6 animate-spin text-slate-400 mx-auto" />
            <p className="mt-2 text-sm text-slate-500">Loading resident dashboard...</p>
          </div>
        ) : null}
      </div>
    </ResidentShell>
  );
}
