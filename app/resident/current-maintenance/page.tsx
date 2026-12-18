"use client";

import {
  AlertCircle,
  CheckCircle2,
  Receipt,
} from "lucide-react";
import ResidentShell from "@/components/resident/ResidentShell";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  useResidentPortal,
  type PortalBill,
} from "@/components/resident/useResidentPortal";
import { BILL_CHARGE_ORDER, SOCIETY } from "@/lib/society";

function displayChargeRows(bill: PortalBill): { name: string; amount: number }[] {
  const remaining = new Map<string, { name: string; amount: number }>();
  for (const item of bill.items) {
    const key = item.charge_name.trim().toLowerCase();
    const existing = remaining.get(key);
    if (existing) {
      existing.amount += item.amount;
    } else {
      remaining.set(key, { name: item.charge_name, amount: item.amount });
    }
  }

  const rows: { name: string; amount: number }[] = [];
  const usedKeys = new Set<string>();

  for (const canonicalName of BILL_CHARGE_ORDER) {
    const key = canonicalName.toLowerCase();
    const matched = remaining.get(key);
    if (matched) {
      rows.push({ name: canonicalName, amount: matched.amount });
      usedKeys.add(key);
    } else {
      rows.push({ name: canonicalName, amount: 0 });
    }
  }

  for (const [key, item] of remaining.entries()) {
    if (!usedKeys.has(key)) rows.push(item);
  }

  return rows;
}

export default function CurrentMaintenancePage() {
  const { data, loading, error } = useResidentPortal();

  const latestBill = data?.bills[0] ?? null;
  const profile = data?.profile ?? null;
  const flat = data?.assignment?.flat ?? null;

  return (
    <ResidentShell>
      <div className="space-y-5 sm:space-y-6 text-slate-900">
        {error && !data && (
          <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            {error}
          </div>
        )}

        {loading && !data ? (
          <div className="h-[580px] rounded-[20px] border border-slate-200 bg-white animate-pulse" />
        ) : data && latestBill ? (
          <section className="print-area mx-auto w-full max-w-[820px] bg-white text-slate-950 border border-slate-400 shadow-xs">
            <div className="p-5 sm:p-8">
              {/* Society header */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
                <div className="flex items-start gap-3">
                  <div className="w-16 h-16 border-2 border-slate-900 flex flex-col items-center justify-center shrink-0">
                    <span className="text-lg font-black leading-none">AR</span>
                    <span className="text-[8px] font-semibold tracking-wider mt-1">LOGO</span>
                  </div>
                  <div>
                    <h2 className="text-lg sm:text-xl font-black uppercase tracking-wide leading-tight">
                      {SOCIETY.name}
                    </h2>
                    <p className="mt-1 text-[11px] font-semibold text-slate-700">
                      Registration No.: {SOCIETY.registrationNo}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-600">{SOCIETY.address}</p>
                  </div>
                </div>
                <div className="sm:text-right shrink-0">
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-600">
                    Monthly Maintenance Bill
                  </p>
                  <p className="mt-1 text-base font-black">BILL NO. {latestBill.bill_number}</p>
                  <p className="mt-0.5 text-[11px] font-semibold text-slate-700">
                    {latestBill.period_label}
                  </p>
                </div>
              </div>

              {/* Bill information */}
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 border border-slate-400 text-[11px]">
                <div className="border-b sm:border-b-0 sm:border-r border-slate-400">
                  <div className="flex border-b border-slate-300">
                    <span className="w-36 bg-slate-100 px-3 py-1.5 font-bold border-r border-slate-300">
                      Bill Number
                    </span>
                    <span className="px-3 py-1.5 font-semibold">{latestBill.bill_number}</span>
                  </div>
                  <div className="flex border-b border-slate-300">
                    <span className="w-36 bg-slate-100 px-3 py-1.5 font-bold border-r border-slate-300">
                      Bill Date
                    </span>
                    <span className="px-3 py-1.5">{formatDate(latestBill.generated_at)}</span>
                  </div>
                  <div className="flex">
                    <span className="w-36 bg-slate-100 px-3 py-1.5 font-bold border-r border-slate-300">
                      Billing Month
                    </span>
                    <span className="px-3 py-1.5 font-semibold">{latestBill.period_label}</span>
                  </div>
                </div>
                <div>
                  <div className="flex border-b border-slate-300">
                    <span className="w-36 bg-slate-100 px-3 py-1.5 font-bold border-r border-slate-300">
                      Due Date
                    </span>
                    <span className="px-3 py-1.5 font-semibold text-red-700">
                      {formatDate(latestBill.due_date)}
                    </span>
                  </div>
                  <div className="flex border-b border-slate-300">
                    <span className="w-36 bg-slate-100 px-3 py-1.5 font-bold border-r border-slate-300">
                      Member Name
                    </span>
                    <span className="px-3 py-1.5 font-semibold">
                      {profile?.name || "Resident"}
                    </span>
                  </div>
                  <div className="flex">
                    <span className="w-36 bg-slate-100 px-3 py-1.5 font-bold border-r border-slate-300">
                      Flat Number
                    </span>
                    <span className="px-3 py-1.5 font-semibold">
                      {flat
                        ? `Wing ${flat.wing} - Flat ${flat.room_no} (${flat.bhk} BHK)`
                        : "Not assigned"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Charge table */}
              <div className="mt-4">
                <table className="w-full border-collapse border border-slate-400 text-[11px]">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="w-14 border border-slate-400 px-2 py-1.5 text-center font-bold">
                        Sr. No.
                      </th>
                      <th className="border border-slate-400 px-3 py-1.5 text-left font-bold">
                        Particulars
                      </th>
                      <th className="w-32 border border-slate-400 px-3 py-1.5 text-right font-bold">
                        Amount (₹)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayChargeRows(latestBill).map((row, index) => (
                      <tr key={`${row.name}-${index}`}>
                        <td className="border border-slate-400 px-2 py-1.5 text-center">
                          {index + 1}
                        </td>
                        <td className="border border-slate-400 px-3 py-1.5">{row.name}</td>
                        <td className="border border-slate-400 px-3 py-1.5 text-right tabular-nums">
                          {row.amount.toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50 font-bold">
                      <td className="border border-slate-400 px-2 py-1.5 text-center" />
                      <td className="border border-slate-400 px-3 py-1.5 text-right">
                        Bill Amount
                      </td>
                      <td className="border border-slate-400 px-3 py-1.5 text-right tabular-nums">
                        {latestBill.base_amount.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-400 px-2 py-1.5 text-center">
                        {displayChargeRows(latestBill).length + 1}
                      </td>
                      <td className="border border-slate-400 px-3 py-1.5">
                        Interest on Default Dues (Arrears)
                      </td>
                      <td className="border border-slate-400 px-3 py-1.5 text-right tabular-nums">
                        {latestBill.interest_amount.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-400 px-2 py-1.5 text-center">
                        {displayChargeRows(latestBill).length + 2}
                      </td>
                      <td className="border border-slate-400 px-3 py-1.5">
                        Add: Previous Due Arrears
                      </td>
                      <td className="border border-slate-400 px-3 py-1.5 text-right tabular-nums">
                        {latestBill.previous_arrears.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                    </tr>
                    <tr className="bg-slate-900 text-white font-black">
                      <td className="border border-slate-900 px-2 py-2 text-center" />
                      <td className="border border-slate-900 px-3 py-2 text-right uppercase tracking-wide">
                        Total Bill Amount Due
                      </td>
                      <td className="border border-slate-900 px-3 py-2 text-right text-sm tabular-nums">
                        ₹
                        {latestBill.total_due.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Payment information */}
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-5 border border-slate-400 text-[11px]">
                <div className="sm:col-span-3 border-b sm:border-b-0 sm:border-r border-slate-400">
                  <div className="grid grid-cols-2">
                    <div className="border-r border-b border-slate-300 px-3 py-2">
                      <p className="text-slate-500 font-semibold">Total Amount Due</p>
                      <p className="mt-0.5 text-sm font-black">
                        {formatCurrency(latestBill.total_due)}
                      </p>
                    </div>
                    <div className="border-b border-slate-300 px-3 py-2">
                      <p className="text-slate-500 font-semibold">Amount Paid</p>
                      <p className="mt-0.5 text-sm font-black text-emerald-700">
                        {formatCurrency(latestBill.paid_amount)}
                      </p>
                    </div>
                    <div className="border-r border-slate-300 px-3 py-2">
                      <p className="text-slate-500 font-semibold">Remaining Balance</p>
                      <p className="mt-0.5 text-sm font-black text-red-700">
                        {formatCurrency(latestBill.outstanding_amount)}
                      </p>
                    </div>
                    <div className="px-3 py-2">
                      <p className="text-slate-500 font-semibold">Payment Due Date</p>
                      <p className="mt-0.5 text-sm font-black">
                        {formatDate(latestBill.due_date)}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="sm:col-span-2 px-3 py-2 flex flex-col justify-center">
                  <p className="text-slate-500 font-semibold">Payment Status</p>
                  <p
                    className={`mt-1 inline-flex w-fit items-center gap-1.5 border px-2.5 py-1 text-xs font-bold uppercase ${
                      latestBill.payment_status === "Paid"
                        ? "border-emerald-400 bg-emerald-50 text-emerald-700"
                        : latestBill.payment_status === "Partially Paid"
                          ? "border-amber-400 bg-amber-50 text-amber-700"
                          : "border-red-400 bg-red-50 text-red-700"
                    }`}
                  >
                    {latestBill.payment_status === "Paid" && (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    {latestBill.payment_status}
                  </p>
                  <p className="mt-1.5 text-[10px] text-slate-500">
                    Payment status is based on approved payments verified by the Society.
                  </p>
                </div>
              </div>

              {/* Payment history */}
              <div className="mt-4">
                <h3 className="text-[11px] font-bold uppercase tracking-wider mb-1.5">
                  Payment History
                </h3>
                {latestBill.payments.length === 0 ? (
                  <p className="border border-slate-300 px-3 py-2 text-[11px] text-slate-500">
                    No payment has been recorded for this bill yet.
                  </p>
                ) : (
                  <table className="w-full border-collapse border border-slate-400 text-[10px]">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="border border-slate-400 px-2 py-1 text-left font-bold">
                          Payment Date
                        </th>
                        <th className="border border-slate-400 px-2 py-1 text-left font-bold">
                          Method / Reference
                        </th>
                        <th className="border border-slate-400 px-2 py-1 text-right font-bold">
                          Amount
                        </th>
                        <th className="border border-slate-400 px-2 py-1 text-left font-bold">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {latestBill.payments.map((payment) => (
                        <tr key={payment.payment_id}>
                          <td className="border border-slate-400 px-2 py-1">
                            {formatDate(payment.payment_date)}
                          </td>
                          <td className="border border-slate-400 px-2 py-1">
                            {payment.payment_method}
                            {payment.transaction_id ? ` / ${payment.transaction_id}` : ""}
                          </td>
                          <td className="border border-slate-400 px-2 py-1 text-right tabular-nums">
                            {formatCurrency(payment.amount)}
                          </td>
                          <td className="border border-slate-400 px-2 py-1">
                            <span className="font-semibold">{payment.status}</span>
                            {payment.status === "Rejected" && payment.rejection_reason && (
                              <span className="block text-[9px] text-red-600 mt-0.5">
                                {payment.rejection_reason}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Notes and footer */}
              <div className="mt-4 border-t border-slate-400 pt-3 text-[10px] leading-relaxed text-slate-700">
                <p className="font-bold uppercase tracking-wider text-slate-900">
                  Payment Instructions
                </p>
                <p className="mt-0.5">{SOCIETY.paymentInstructions}</p>
                <p className="mt-1.5 font-bold uppercase tracking-wider text-slate-900">
                  Late Payment Interest Policy
                </p>
                <p className="mt-0.5">{SOCIETY.interestPolicy}</p>
                <p className="mt-1.5">
                  <span className="font-bold">Contact:</span> {SOCIETY.contact} ·{" "}
                  {SOCIETY.shortName}
                </p>
              </div>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-6 text-[10px]">
                <div>
                  <div className="h-10" />
                  <div className="border-t border-slate-700 pt-1 text-center font-semibold">
                    Secretary
                  </div>
                </div>
                <div className="flex items-end justify-center">
                  <div className="w-32 h-20 border border-dashed border-slate-500 flex items-center justify-center text-slate-400">
                    Society Stamp
                  </div>
                </div>
                <div>
                  <div className="h-10" />
                  <div className="border-t border-slate-700 pt-1 text-center font-semibold">
                    Treasurer
                  </div>
                </div>
              </div>

              <p className="mt-4 text-center text-[9px] text-slate-500">
                This is a computer-generated bill. E. &amp; O. E.
              </p>
              <p className="mt-0.5 text-center text-[9px] text-slate-400">
                Generated on {formatDateTime(latestBill.generated_at)}
              </p>
            </div>
          </section>
        ) : data ? (
          <section className="rounded-[20px] border border-slate-200 bg-white p-10 text-center shadow-xs">
            <Receipt className="w-10 h-10 text-slate-300 mx-auto" />
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              No maintenance bill generated yet
            </h2>
            <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
              Your current maintenance bill will appear here once it is generated by the Society
              administration.
            </p>
          </section>
        ) : null}
      </div>
    </ResidentShell>
  );
}
