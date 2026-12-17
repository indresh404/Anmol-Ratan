"use client";

import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock3,
  CreditCard,
  Loader2,
  Printer,
  Receipt,
  RefreshCw,
} from "lucide-react";
import ResidentShell from "@/components/resident/ResidentShell";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  useResidentPortal,
  type PortalBill,
  type PortalPayment,
} from "@/components/resident/useResidentPortal";

function BillStatus({ status }: { status: PortalBill["display_status"] }) {
  const styles: Record<PortalBill["display_status"], string> = {
    Paid: "bg-emerald-50 text-emerald-700 border-emerald-300",
    Due: "bg-amber-50 text-amber-700 border-amber-300",
    Overdue: "bg-red-50 text-red-700 border-red-300",
    "Pending Verification": "bg-blue-50 text-blue-700 border-blue-300",
  };
  return (
    <span
      className={`inline-flex items-center px-3 py-1 rounded-full border text-[11px] font-bold uppercase tracking-wide ${styles[status]}`}
    >
      {status}
    </span>
  );
}

function PaymentStatus({ status }: { status: PortalPayment["status"] }) {
  const styles: Record<PortalPayment["status"], string> = {
    Approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Pending: "bg-amber-50 text-amber-700 border-amber-200",
    Rejected: "bg-red-50 text-red-700 border-red-200",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-semibold ${styles[status]}`}
    >
      {status}
    </span>
  );
}

export default function CurrentMaintenancePage() {
  const { data, loading, refreshing, error, reload, refresh } = useResidentPortal();

  const latestBill = data?.bills[0] ?? null;
  const latestPayments = latestBill
    ? (data?.payments ?? []).filter((payment) => payment.bill_id === latestBill.bill_id)
    : [];
  const flat = data?.assignment?.flat ?? null;
  const profile = data?.profile ?? null;

  function handlePrint() {
    if (typeof window !== "undefined") window.print();
  }

  return (
    <ResidentShell>
      <div className="space-y-5 sm:space-y-6 text-slate-900">
        <section className="no-print bg-white rounded-[20px] border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-[#2563EB]">Maintenance</p>
            <h1 className="mt-1 text-xl sm:text-2xl font-semibold tracking-[-0.03em]">Current Maintenance</h1>
            <p className="mt-1 text-sm text-slate-600">
              Your latest maintenance bill in a printable paper-bill format.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/resident/dashboard"
              className="inline-flex items-center justify-center gap-2 min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="w-4 h-4" /> Back
            </Link>
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={loading || refreshing}
              className="inline-flex items-center justify-center gap-2 min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>
            {latestBill && (
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-xl bg-[#2563EB] text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Printer className="w-4 h-4" /> Print / Save PDF
              </button>
            )}
          </div>
        </section>

        {error && (
          <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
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
            <div className="h-[520px] rounded-[20px] border border-slate-200 bg-white animate-pulse" />
          </div>
        ) : data && latestBill ? (
          <>
            {latestBill.display_status === "Pending Verification" && latestBill.pending_payment && (
              <div className="no-print flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-800">
                <Clock3 className="w-4 h-4 mt-0.5 shrink-0" />
                <span>
                  Payment of {formatCurrency(latestBill.pending_payment.amount)} submitted via{" "}
                  {latestBill.pending_payment.payment_method} on{" "}
                  {formatDate(latestBill.pending_payment.payment_date)}. Awaiting Super Admin verification.
                </span>
              </div>
            )}

            <section className="print-area mx-auto w-full max-w-[820px] rounded-[20px] border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="h-2 bg-[#1E3A8A]" />
              <div className="px-5 sm:px-7 py-5 sm:py-6">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b-2 border-slate-800">
                  <div className="flex items-start gap-3">
                    <div className="w-12 h-12 rounded-xl bg-[#1E3A8A] text-white flex items-center justify-center shrink-0">
                      <span className="text-xl font-black tracking-tight">AR</span>
                    </div>
                    <div>
                      <h2 className="text-xl sm:text-2xl font-black uppercase tracking-[0.08em] text-slate-900">
                        Anmol Ratan
                      </h2>
                      <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.14em] text-slate-600">
                        Society Maintenance Department
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Monthly Maintenance Bill
                      </p>
                    </div>
                  </div>
                  <div className="sm:text-right">
                    <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-500">
                      Maintenance Bill
                    </p>
                    <p className="mt-1 text-lg font-bold text-slate-900">{latestBill.period_label}</p>
                    <div className="mt-1.5 flex sm:justify-end">
                      <BillStatus status={latestBill.display_status} />
                    </div>
                  </div>
                </div>

                {/* Bill / resident / flat details */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 py-4 border-b border-slate-200 text-xs">
                  <div className="rounded-lg border border-slate-200 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Billed To</p>
                    <p className="mt-1.5 text-sm font-bold text-slate-900">{profile?.name || "Resident"}</p>
                    {profile?.email && <p className="mt-0.5 text-slate-600 break-all">{profile.email}</p>}
                    {profile?.phone && <p className="mt-0.5 text-slate-600">{profile.phone}</p>}
                    {profile?.occupancy_type && (
                      <p className="mt-1 inline-flex px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-semibold text-slate-600">
                        {profile.occupancy_type}
                      </p>
                    )}
                  </div>

                  <div className="rounded-lg border border-slate-200 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Flat Details</p>
                    <p className="mt-1.5 text-sm font-bold text-slate-900">
                      {flat ? `Wing ${flat.wing} · Flat ${flat.room_no}` : "Flat not assigned"}
                    </p>
                    {flat && (
                      <p className="mt-0.5 text-slate-600">
                        {flat.bhk} BHK · Unit #{flat.flat_id}
                      </p>
                    )}
                    {profile && (profile.two_wheeler_count > 0 || profile.four_wheeler_count > 0) && (
                      <p className="mt-0.5 text-slate-600">
                        Vehicles: {profile.two_wheeler_count} two-wheeler, {profile.four_wheeler_count} four-wheeler
                      </p>
                    )}
                  </div>

                  <div className="rounded-lg border border-slate-200 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Bill Details</p>
                    <div className="mt-1.5 space-y-1 text-slate-700">
                      <p className="flex justify-between gap-3">
                        <span className="text-slate-500">Bill No.</span>
                        <span className="font-bold text-slate-900">#{latestBill.bill_id}</span>
                      </p>
                      <p className="flex justify-between gap-3">
                        <span className="text-slate-500">Bill Month</span>
                        <span className="font-semibold text-slate-900">{latestBill.period_label}</span>
                      </p>
                      <p className="flex justify-between gap-3">
                        <span className="text-slate-500">Issue Date</span>
                        <span className="font-semibold text-slate-900">{formatDate(latestBill.generated_at)}</span>
                      </p>
                      <p className="flex justify-between gap-3">
                        <span className="text-slate-500">Due Date</span>
                        <span className="font-bold text-red-600">{formatDate(latestBill.due_date)}</span>
                      </p>
                    </div>
                  </div>
                </div>

                {/* Charge table */}
                <div className="pt-4">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      Maintenance Charge Breakdown
                    </h3>
                    <span className="text-[10px] text-slate-500">
                      {latestBill.items.length} charge{latestBill.items.length === 1 ? "" : "s"}
                    </span>
                  </div>
                  {latestBill.items.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">
                      No charge line items were recorded for this bill.
                    </p>
                  ) : (
                    <div className="overflow-hidden rounded-lg border border-slate-300">
                      <table className="w-full text-xs">
                        <thead className="bg-slate-100 text-[10px] uppercase tracking-wide text-slate-600">
                          <tr>
                            <th className="w-10 text-left font-bold px-3 py-2">S.No.</th>
                            <th className="text-left font-bold px-3 py-2">Charge Description</th>
                            <th className="text-right font-bold px-3 py-2">Qty</th>
                            <th className="text-right font-bold px-3 py-2">Rate</th>
                            <th className="text-right font-bold px-3 py-2">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {latestBill.items.map((item, index) => (
                            <tr key={item.item_id}>
                              <td className="px-3 py-2 text-slate-500">{index + 1}</td>
                              <td className="px-3 py-2 font-medium text-slate-800">{item.charge_name}</td>
                              <td className="px-3 py-2 text-right text-slate-600 tabular-nums">{item.quantity}</td>
                              <td className="px-3 py-2 text-right text-slate-600 tabular-nums">
                                {formatCurrency(item.rate)}
                              </td>
                              <td className="px-3 py-2 text-right font-semibold text-slate-900 tabular-nums">
                                {formatCurrency(item.amount)}
                              </td>
                            </tr>
                          ))}
                          <tr className="bg-slate-50">
                            <td colSpan={4} className="px-3 py-2 text-right font-semibold text-slate-600">
                              Maintenance Base Amount
                            </td>
                            <td className="px-3 py-2 text-right font-bold text-slate-900 tabular-nums">
                              {formatCurrency(latestBill.base_amount)}
                            </td>
                          </tr>
                          {latestBill.late_fee > 0 && (
                            <tr>
                              <td colSpan={4} className="px-3 py-2 text-right font-semibold text-slate-600">
                                Late Fee
                              </td>
                              <td className="px-3 py-2 text-right font-semibold text-slate-900 tabular-nums">
                                {formatCurrency(latestBill.late_fee)}
                              </td>
                            </tr>
                          )}
                          <tr className="bg-[#1E3A8A] text-white">
                            <td colSpan={4} className="px-3 py-2.5 text-right text-xs font-bold uppercase tracking-wide">
                              Total Bill Amount
                            </td>
                            <td className="px-3 py-2.5 text-right text-sm font-black tabular-nums">
                              {formatCurrency(latestBill.total_amount)}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Totals summary */}
                <div className="mt-4 flex flex-col sm:flex-row sm:items-stretch justify-between gap-3">
                  <div className="flex-1 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600">
                    <p className="font-bold uppercase tracking-wider text-slate-700">Payment Summary</p>
                    <p className="mt-1.5">
                      Total Bill: <strong className="text-slate-900">{formatCurrency(latestBill.total_amount)}</strong>
                    </p>
                    <p>
                      Approved Paid:{" "}
                      <strong className="text-emerald-700">{formatCurrency(latestBill.paid_amount)}</strong>
                    </p>
                    <p className="mt-1">
                      Outstanding:{" "}
                      <strong className={latestBill.outstanding_amount > 0 ? "text-red-600" : "text-emerald-700"}>
                        {formatCurrency(latestBill.outstanding_amount)}
                      </strong>
                    </p>
                  </div>
                  <div
                    className={`sm:w-64 rounded-lg border p-3 flex flex-col justify-center ${
                      latestBill.outstanding_amount > 0
                        ? "border-red-200 bg-red-50"
                        : "border-emerald-200 bg-emerald-50"
                    }`}
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Outstanding Amount Payable
                    </p>
                    <p
                      className={`mt-1 text-2xl font-black tracking-tight tabular-nums ${
                        latestBill.outstanding_amount > 0 ? "text-red-600" : "text-emerald-700"
                      }`}
                    >
                      {formatCurrency(latestBill.outstanding_amount)}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-500">
                      {latestBill.outstanding_amount > 0
                        ? `Please pay on or before ${formatDate(latestBill.due_date)}.`
                        : "This bill is fully paid."}
                    </p>
                  </div>
                </div>

                {/* Payments recorded for this bill */}
                <div className="mt-4 pt-4 border-t border-slate-200">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Payment Records for this Bill
                  </h3>
                  {latestPayments.length === 0 ? (
                    <p className="mt-2 text-[11px] text-slate-500">
                      No payment has been submitted for this bill yet.
                    </p>
                  ) : (
                    <div className="mt-2 overflow-hidden rounded-lg border border-slate-200">
                      <table className="w-full text-[11px]">
                        <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                          <tr>
                            <th className="text-left font-semibold px-3 py-1.5">Date</th>
                            <th className="text-left font-semibold px-3 py-1.5">Method / Ref</th>
                            <th className="text-right font-semibold px-3 py-1.5">Amount</th>
                            <th className="text-left font-semibold px-3 py-1.5">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {latestPayments.map((payment) => (
                            <tr key={payment.payment_id}>
                              <td className="px-3 py-1.5 text-slate-600">{formatDate(payment.payment_date)}</td>
                              <td className="px-3 py-1.5 text-slate-700">
                                {payment.payment_method}
                                {payment.transaction_id ? ` · ${payment.transaction_id}` : ""}
                              </td>
                              <td className="px-3 py-1.5 text-right font-semibold text-slate-900 tabular-nums">
                                {formatCurrency(payment.amount)}
                              </td>
                              <td className="px-3 py-1.5">
                                <PaymentStatus status={payment.status} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Footer */}
                <div className="mt-5 pt-3 border-t border-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[10px] text-slate-500">
                  <p>
                    Generated on {formatDateTime(latestBill.generated_at)} · This is a computer-generated maintenance bill.
                  </p>
                  <p className="font-semibold text-slate-600">Anmol Ratan Society Maintenance</p>
                </div>
              </div>
            </section>

            <section className="no-print rounded-[20px] border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">All Bills</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Complete maintenance billing history for your flat.</p>
                </div>
                {latestBill.outstanding_amount > 0 &&
                  latestBill.display_status !== "Pending Verification" && (
                    <Link
                      href="/resident/pending-maintenance"
                      className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-xl bg-[#2563EB] text-sm font-semibold text-white hover:bg-blue-700"
                    >
                      <CreditCard className="w-4 h-4" /> Pay Outstanding Bill
                    </Link>
                  )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="text-left font-medium px-5 py-3">Period</th>
                      <th className="text-left font-medium px-4 py-3">Due Date</th>
                      <th className="text-right font-medium px-4 py-3">Total</th>
                      <th className="text-right font-medium px-4 py-3">Paid</th>
                      <th className="text-left font-medium px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.bills.map((bill) => (
                      <tr key={bill.bill_id} className="hover:bg-slate-50/60">
                        <td className="px-5 py-3.5 font-medium text-slate-900">{bill.period_label}</td>
                        <td className="px-4 py-3.5 text-slate-600">{formatDate(bill.due_date)}</td>
                        <td className="px-4 py-3.5 text-right text-slate-700 tabular-nums">
                          {formatCurrency(bill.total_amount)}
                        </td>
                        <td className="px-4 py-3.5 text-right text-slate-700 tabular-nums">
                          {formatCurrency(bill.paid_amount)}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                            {bill.display_status === "Paid" && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            )}
                            {bill.display_status === "Overdue" && (
                              <AlertCircle className="w-3.5 h-3.5 text-red-600" />
                            )}
                            {bill.display_status === "Due" && (
                              <Clock3 className="w-3.5 h-3.5 text-amber-600" />
                            )}
                            {bill.display_status === "Pending Verification" && (
                              <Clock3 className="w-3.5 h-3.5 text-blue-600" />
                            )}
                            {bill.display_status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        ) : data ? (
          <section className="rounded-[20px] border border-slate-200 bg-white p-10 text-center shadow-xs">
            <Receipt className="w-10 h-10 text-slate-300 mx-auto" />
            <h2 className="mt-3 text-base font-semibold text-slate-900">No maintenance bills yet</h2>
            <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
              Once the Super Admin generates monthly bills for your approved flat, the latest bill and full breakdown
              will appear here.
            </p>
            <Link
              href="/resident/dashboard"
              className="mt-5 inline-flex items-center justify-center px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Back to Dashboard
            </Link>
          </section>
        ) : null}
      </div>
    </ResidentShell>
  );
}
