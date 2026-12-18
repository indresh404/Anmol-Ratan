"use client";

import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  CreditCard,
  Loader2,
  Receipt,
  RefreshCw,
  Wallet,
} from "lucide-react";
import ResidentShell from "@/components/resident/ResidentShell";
import {
  formatCurrency,
  formatDate,
  useResidentPortal,
} from "@/components/resident/useResidentPortal";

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

  const profile = data?.profile;
  const flat = data?.assignment?.flat;
  const latestBill = data?.bills[0] ?? null;
  const pendingBills = (data?.bills ?? []).filter((bill) => bill.outstanding_amount > 0.001);

  return (
    <ResidentShell>
      <div className="space-y-5 sm:space-y-6 text-slate-900">
        <section className="bg-white rounded-[20px] border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-[#2563EB]">Resident Portal</p>
            <h1 className="mt-1 text-xl sm:text-2xl font-semibold tracking-[-0.03em]">
              Welcome{profile?.name ? `, ${profile.name}` : ""}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {flat
                ? `Wing ${flat.wing} · Flat ${flat.room_no} · ${flat.bhk} BHK`
                : data
                  ? "Your flat assignment is pending approval."
                  : "View your maintenance bills and payment status."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading || refreshing}
            className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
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
