"use client";

import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  Building2,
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
  type PortalBill,
} from "@/components/resident/useResidentPortal";

function StatusPill({ status }: { status: PortalBill["display_status"] }) {
  const styles: Record<PortalBill["display_status"], string> = {
    Paid: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Due: "bg-amber-50 text-amber-700 border-amber-200",
    Overdue: "bg-red-50 text-red-700 border-red-200",
    "Pending Verification": "bg-blue-50 text-blue-700 border-blue-200",
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-full border text-[11px] font-semibold ${styles[status]}`}>
      {status}
    </span>
  );
}

export default function ResidentDashboardPage() {
  const { data, loading, refreshing, error, reload, refresh } = useResidentPortal();

  const latestBill = data?.bills[0] ?? null;
  const nextDueBill =
    data?.bills.find((b) => b.display_status === "Overdue") ??
    data?.bills.find((b) => b.outstanding_amount > 0) ??
    latestBill;
  const recentPayments = data?.payments.slice(0, 4) ?? [];
  const flatLabel = data?.assignment?.flat
    ? `Wing ${data.assignment.flat.wing} · Flat ${data.assignment.flat.room_no} (${data.assignment.flat.bhk} BHK)`
    : "Flat not assigned";

  return (
    <ResidentShell>
      <div className="space-y-5 sm:space-y-6 text-slate-900">
        <section className="bg-white rounded-[20px] border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wider text-[#2563EB]">Resident Dashboard</p>
            <h1 className="mt-1 text-xl sm:text-2xl font-semibold tracking-[-0.03em] text-slate-900 truncate">
              Welcome, {data?.profile.name || "Resident"}
            </h1>
            <p className="mt-1 text-sm text-slate-600 flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
              {flatLabel}
              {data?.profile.occupancy_type ? ` · ${data.profile.occupancy_type}` : ""}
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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-28 rounded-[20px] border border-slate-200 bg-white animate-pulse" />
            ))}
            <div className="sm:col-span-3 h-64 rounded-[20px] border border-slate-200 bg-white animate-pulse" />
          </div>
        ) : data ? (
          <>
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-[20px] border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-500">Total Outstanding</p>
                  <span className="w-8 h-8 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
                    <Wallet className="w-4 h-4" />
                  </span>
                </div>
                <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">
                  {formatCurrency(data.summary.totalOutstanding)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {data.summary.outstandingBills} unpaid {data.summary.outstandingBills === 1 ? "bill" : "bills"}
                </p>
              </div>

              <div className="rounded-[20px] border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-500">Total Paid</p>
                  <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                </div>
                <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">
                  {formatCurrency(data.summary.totalPaid)}
                </p>
                <p className="mt-1 text-xs text-slate-500">Approved maintenance payments</p>
              </div>

              <div className="rounded-[20px] border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-500">Awaiting Verification</p>
                  <span className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Clock3 className="w-4 h-4" />
                  </span>
                </div>
                <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">
                  {formatCurrency(data.summary.pendingVerificationAmount)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {data.summary.pendingVerificationCount} payment{data.summary.pendingVerificationCount === 1 ? "" : "s"} submitted
                </p>
              </div>
            </section>

            <section className="grid grid-cols-1 lg:grid-cols-5 gap-5">
              <div className="lg:col-span-3 rounded-[20px] border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
                <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <p className="text-xs font-medium text-slate-500">Latest Maintenance Bill</p>
                    <h2 className="mt-0.5 text-lg font-semibold tracking-[-0.02em] text-slate-900">
                      {latestBill ? latestBill.period_label : "No bills yet"}
                    </h2>
                  </div>
                  {latestBill && <StatusPill status={latestBill.display_status} />}
                </div>

                {latestBill ? (
                  <>
                    <div className="py-4 grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-xs text-slate-500">Bill Amount</p>
                        <p className="mt-1 text-xl font-semibold text-slate-900">
                          {formatCurrency(latestBill.total_amount)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Outstanding</p>
                        <p className={`mt-1 text-xl font-semibold ${latestBill.outstanding_amount > 0 ? "text-red-600" : "text-emerald-600"}`}>
                          {formatCurrency(latestBill.outstanding_amount)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Due Date</p>
                        <p className="mt-1 text-sm font-medium text-slate-800">{formatDate(latestBill.due_date)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Paid</p>
                        <p className="mt-1 text-sm font-medium text-slate-800">
                          {formatCurrency(latestBill.paid_amount)}
                        </p>
                      </div>
                    </div>

                    {latestBill.items.length > 0 && (
                      <div className="rounded-xl bg-slate-50 border border-slate-200 divide-y divide-slate-200">
                        {latestBill.items.slice(0, 4).map((item) => (
                          <div key={item.item_id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                            <span className="text-slate-600">
                              {item.charge_name}
                              {item.quantity > 1 ? ` × ${item.quantity}` : ""}
                            </span>
                            <span className="font-medium text-slate-800">{formatCurrency(item.amount)}</span>
                          </div>
                        ))}
                        {latestBill.items.length > 4 && (
                          <p className="px-3.5 py-2 text-[11px] text-slate-500">
                            + {latestBill.items.length - 4} more charge line{latestBill.items.length - 4 === 1 ? "" : "s"}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="mt-4 flex flex-wrap gap-2">
                      <Link
                        href="/resident/current-maintenance"
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Receipt className="w-4 h-4" /> View Bill Details
                      </Link>
                      {latestBill.outstanding_amount > 0 && latestBill.display_status !== "Pending Verification" && (
                        <Link
                          href="/resident/pending-maintenance"
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2563EB] text-sm font-semibold text-white hover:bg-blue-700"
                        >
                          <CreditCard className="w-4 h-4" /> Pay Now
                        </Link>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="py-10 text-center">
                    <Receipt className="w-8 h-8 text-slate-300 mx-auto" />
                    <p className="mt-3 text-sm font-medium text-slate-700">No maintenance bills generated yet</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Your bills will appear here once the Super Admin generates them for your approved flat.
                    </p>
                  </div>
                )}
              </div>

              <div className="lg:col-span-2 rounded-[20px] border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
                <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                  <div>
                    <p className="text-xs font-medium text-slate-500">Recent Payments</p>
                    <h2 className="mt-0.5 text-base font-semibold text-slate-900">Submission History</h2>
                  </div>
                  <Link href="/resident/pending-maintenance" className="text-xs font-semibold text-[#2563EB] inline-flex items-center gap-1 hover:underline">
                    View all <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                {recentPayments.length === 0 ? (
                  <div className="py-10 text-center">
                    <CreditCard className="w-7 h-7 text-slate-300 mx-auto" />
                    <p className="mt-2 text-sm font-medium text-slate-700">No payments submitted yet</p>
                    <p className="mt-1 text-xs text-slate-500">Submit a manual payment from the Pending page.</p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {recentPayments.map((payment) => (
                      <div key={payment.payment_id} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900">
                            {formatCurrency(payment.amount)}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {payment.payment_method} · {formatDate(payment.payment_date)}
                          </p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                            payment.status === "Approved"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : payment.status === "Rejected"
                                ? "bg-red-50 text-red-700 border-red-200"
                                : "bg-amber-50 text-amber-700 border-amber-200"
                          }`}
                        >
                          {payment.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {nextDueBill && nextDueBill.outstanding_amount > 0 && nextDueBill.display_status !== "Pending Verification" && (
              <section className="rounded-[20px] border border-blue-200 bg-blue-50/70 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {nextDueBill.display_status === "Overdue" ? "Overdue bill needs attention" : "Payment due"}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {nextDueBill.period_label} · {formatCurrency(nextDueBill.outstanding_amount)} outstanding · due {formatDate(nextDueBill.due_date)}
                  </p>
                </div>
                <Link
                  href="/resident/pending-maintenance"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2563EB] text-sm font-semibold text-white hover:bg-blue-700 shrink-0"
                >
                  Submit Payment <ArrowUpRight className="w-4 h-4" />
                </Link>
              </section>
            )}
          </>
        ) : null}
      </div>
    </ResidentShell>
  );
}
