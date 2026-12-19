"use client";

import { AlertCircle, Download, Printer, Receipt } from "lucide-react";
import ResidentShell from "@/components/resident/ResidentShell";
import { BillRecheckButton } from "@/components/resident/BillRecheckButton";
import { useResidentPortal } from "@/components/resident/useResidentPortal";
import { SOCIETY, formatBillDate, formatBillMonth } from "@/lib/society";

function amountCell(value: number): string {
  return value === 0
    ? "-"
    : Number(value).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
}

export default function CurrentMaintenancePage() {
  const { data, loading, error } = useResidentPortal();

  const latestBill = data?.bills[0] ?? null;
  const profile = data?.profile ?? null;
  const flat = data?.assignment?.flat ?? null;
  const chargeRows = latestBill?.items ?? [];
  const lastUpdated = latestBill?.generated_at || data?.today || "";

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
          <div className="h-[620px] rounded-[20px] border border-slate-200 bg-white animate-pulse" />
        ) : data && latestBill ? (
          <>
            <div className="no-print mx-auto w-full max-w-[820px] flex flex-wrap justify-end gap-2">
              <BillRecheckButton
                bill={latestBill}
                className="inline-flex items-center gap-2 min-h-[40px] mr-auto rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-100"
              />
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 min-h-[40px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Printer className="w-4 h-4" /> Print Bill
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 min-h-[40px] rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Download className="w-4 h-4" /> Download PDF
              </button>
            </div>
            <section className="print-area mx-auto w-full max-w-[820px] bg-white text-black border border-slate-400 shadow-xs font-[Arial,Helvetica,sans-serif]">
            <div className="p-5 sm:p-8">
              {/* Society header */}
              <header className="text-center">
                <h1 className="text-[17px] sm:text-[20px] font-bold uppercase tracking-[0.02em] leading-tight">
                  {SOCIETY.name}
                </h1>
                <p className="mt-1 text-[11px] font-semibold">
                  [ Regd. No. {SOCIETY.registrationNo} ]
                </p>
                <p className="mt-0.5 text-[10.5px] leading-snug text-black">
                  {SOCIETY.address}
                </p>
              </header>

              {/* Member and bill details */}
              <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-1.5 text-[11.5px]">
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <span className="w-[74px] shrink-0 font-semibold">Name:</span>
                    <span className="font-medium">{profile?.name || "Resident"}</span>
                  </div>
                  <div className="flex gap-2">
                    <span className="w-[74px] shrink-0 font-semibold">Flat No.:</span>
                    <span className="font-medium">
                      {flat ? `${flat.wing}-${flat.room_no}` : "—"}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <span className="w-[74px] shrink-0 font-semibold">Due Date:</span>
                    <span className="font-medium">{formatBillDate(latestBill.due_date)}</span>
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <span className="w-[74px] shrink-0 font-semibold">Bill No.:</span>
                    <span className="font-medium">{latestBill.bill_id}</span>
                  </div>
                  <div className="flex gap-2">
                    <span className="w-[74px] shrink-0 font-semibold">Bill Date:</span>
                    <span className="font-medium">{formatBillDate(latestBill.generated_at)}</span>
                  </div>
                  <div className="flex gap-2">
                    <span className="w-[74px] shrink-0 font-semibold">Bill Month:</span>
                    <span className="font-medium">
                      {formatBillMonth(latestBill.billing_month, latestBill.billing_year)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Itemized maintenance charges */}
              <table className="mt-4 w-full border-collapse border border-black table-fixed text-[11px]">
                <colgroup>
                  <col className="w-[56px]" />
                  <col />
                  <col className="w-[130px]" />
                </colgroup>
                <thead>
                  <tr>
                    <th className="border border-black px-2 py-1.5 text-center font-bold">
                      Sr. No.
                    </th>
                    <th className="border border-black px-3 py-1.5 text-left font-bold">
                      Particulars
                    </th>
                    <th className="border border-black px-3 py-1.5 text-right font-bold">
                      Amount Rs.
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {chargeRows.length === 0 && (
                    <tr>
                      <td className="border border-black px-2 py-[5px] text-center">1</td>
                      <td className="border border-black px-3 py-[5px]">Monthly Maintenance Charges</td>
                      <td className="border border-black px-3 py-[5px] text-right tabular-nums">
                        {amountCell(latestBill.base_amount)}
                      </td>
                    </tr>
                  )}
                  {chargeRows.map((row, index) => (
                    <tr key={row.item_id}>
                      <td className="border border-black px-2 py-[5px] text-center">
                        {index + 1}
                      </td>
                      <td className="border border-black px-3 py-[5px]">{row.charge_name}</td>
                      <td className="border border-black px-3 py-[5px] text-right tabular-nums">
                        {amountCell(row.amount)}
                      </td>
                    </tr>
                  ))}

                  <tr className="font-bold">
                    <td className="border border-black px-2 py-[6px] text-center" />
                    <td className="border border-black px-3 py-[6px] text-right">
                      Bill Amount
                    </td>
                    <td className="border border-black px-3 py-[6px] text-right tabular-nums">
                      {amountCell(latestBill.base_amount)}
                    </td>
                  </tr>

                  <tr>
                    <td className="border border-black px-2 py-[5px] text-center">
                      {chargeRows.length + 1}
                    </td>
                    <td className="border border-black px-3 py-[5px]">
                      Interest on Default Dues (Arrears)
                    </td>
                    <td className="border border-black px-3 py-[5px] text-right tabular-nums">
                      {amountCell(latestBill.interest_amount)}
                    </td>
                  </tr>

                  <tr>
                    <td className="border border-black px-2 py-[5px] text-center">
                      {chargeRows.length + 2}
                    </td>
                    <td className="border border-black px-3 py-[5px]">
                      Add : Dues Arrears
                    </td>
                    <td className="border border-black px-3 py-[5px] text-right tabular-nums">
                      {amountCell(latestBill.previous_arrears)}
                    </td>
                  </tr>

                  <tr className="font-bold">
                    <td className="border border-black px-2 py-[6px] text-center" />
                    <td className="border border-black px-3 py-[6px] text-right">
                      Total Bill Amount Due Rs.
                    </td>
                    <td className="border border-black px-3 py-[6px] text-right tabular-nums">
                      {amountCell(latestBill.total_due)}
                    </td>
                  </tr>

                  <tr>
                    <td className="border border-black px-2 py-[5px] text-center">
                      {chargeRows.length + 3}
                    </td>
                    <td className="border border-black px-3 py-[5px]">Amount Paid</td>
                    <td className="border border-black px-3 py-[5px] text-right tabular-nums">
                      {amountCell(latestBill.paid_amount)}
                    </td>
                  </tr>

                  <tr className="font-bold">
                    <td className="border-2 border-black px-2 py-[7px] text-center" />
                    <td className="border-2 border-black px-3 py-[7px] text-right text-[12px]">
                      Net Amount Payable Rs.
                    </td>
                    <td className="border-2 border-black px-3 py-[7px] text-right text-[13px] tabular-nums">
                      {amountCell(latestBill.outstanding_amount)}
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Notes */}
              <div className="mt-4 text-[10px] leading-[1.55] text-black">
                <p className="font-bold underline">Note:</p>
                <ol className="mt-1 list-decimal space-y-0.5 pl-5">
                  <li>
                    Bill is generated as per records received from Society till{" "}
                    {formatBillDate(lastUpdated)}.
                  </li>
                  <li>
                    If any changes in the names or Previous Due Amount, you may contact Society
                    Treasurer.
                  </li>
                  <li>
                    Payment should be allowed CHQ / IMPS / NEFT only. If payment is not paid on or
                    before the {SOCIETY.dueDay}th of every month, Interest will be charged @{" "}
                    {SOCIETY.interestRatePercent}% p.a. as per Society law.
                  </li>
                </ol>
              </div>

              {/* Signature and footer */}
              <div className="mt-10 flex flex-col sm:flex-row sm:items-end justify-between gap-6 text-[10.5px]">
                <p className="order-2 sm:order-1 font-semibold">E &amp; O.E.</p>
                <div className="order-1 sm:order-2 w-full sm:w-[230px]">
                  <p className="font-semibold">
                    For, {SOCIETY.shortName}
                  </p>
                  <div className="h-14 flex items-end justify-center">
                    <img
                      src="/treasurer.png"
                      alt="Authorized signature"
                      className="max-h-14 w-auto object-contain"
                    />
                  </div>
                  <div className="border-t border-black pt-1 text-center font-semibold">
                    Secretary / Treasurer
                  </div>
                </div>
              </div>

              <p className="mt-4 text-center text-[9px] text-slate-600">
                {SOCIETY.generatedBy}
              </p>
            </div>
          </section>
          </>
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
