"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  CreditCard,
  Loader2,
  RefreshCw,
  X,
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

const inputClass =
  "w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:border-[#2563EB] transition";

function BillStatus({ status }: { status: PortalBill["display_status"] }) {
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

function PaymentStatus({ status }: { status: PortalPayment["status"] }) {
  const styles: Record<PortalPayment["status"], string> = {
    Approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Pending: "bg-amber-50 text-amber-700 border-amber-200",
    Rejected: "bg-red-50 text-red-700 border-red-200",
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-full border text-[11px] font-semibold ${styles[status]}`}>
      {status}
    </span>
  );
}

export default function PendingMaintenancePage() {
  const { data, loading, refreshing, error, reload, refresh, submitPayment } = useResidentPortal();
  const [selectedBillId, setSelectedBillId] = useState<number | null>(null);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"UPI" | "Bank Transfer" | "Cash">("UPI");
  const [transactionId, setTransactionId] = useState("");
  const [paymentDate, setPaymentDate] = useState("");
  const [paymentProof, setPaymentProof] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const outstandingBills = useMemo(
    () => (data?.bills ?? []).filter((bill) => bill.outstanding_amount > 0),
    [data]
  );
  const billPeriodById = useMemo(
    () => new Map((data?.bills ?? []).map((bill) => [bill.bill_id, bill.period_label])),
    [data]
  );
  const selectedBill = useMemo(
    () => data?.bills.find((bill) => bill.bill_id === selectedBillId) ?? null,
    [data, selectedBillId]
  );

  function openPayment(bill: PortalBill) {
    setSelectedBillId(bill.bill_id);
    setAmount(String(bill.outstanding_amount));
    setMethod("UPI");
    setTransactionId("");
    setPaymentDate(data?.today || "");
    setPaymentProof("");
    setModalError("");
    setSuccessMessage("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBill || submitting) return;
    setModalError("");

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setModalError("Enter a valid payment amount.");
      return;
    }
    if (numericAmount > selectedBill.outstanding_amount + 0.001) {
      setModalError(`Amount cannot exceed ${formatCurrency(selectedBill.outstanding_amount)}.`);
      return;
    }
    if (method !== "Cash" && !transactionId.trim()) {
      setModalError("Transaction / reference ID is required for UPI and Bank Transfer.");
      return;
    }

    setSubmitting(true);
    const result = await submitPayment({
      bill_id: selectedBill.bill_id,
      amount: numericAmount,
      payment_method: method,
      transaction_id: transactionId.trim(),
      payment_proof: paymentProof.trim(),
      payment_date: paymentDate,
    });
    setSubmitting(false);

    if (!result.ok) {
      setModalError(result.error || "Failed to submit payment.");
      return;
    }
    setSelectedBillId(null);
    setSuccessMessage(result.message || "Payment submitted successfully. Awaiting admin verification.");
  }

  return (
    <ResidentShell>
      <div className="space-y-5 sm:space-y-6 text-slate-900">
        <section className="bg-white rounded-[20px] border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-[#2563EB]">Maintenance</p>
            <h1 className="mt-1 text-xl sm:text-2xl font-semibold tracking-[-0.03em]">Pending Maintenance</h1>
            <p className="mt-1 text-sm text-slate-600">
              View unpaid bills and submit manual payment details for verification.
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

        {successMessage && (
          <div className="flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            {successMessage}
          </div>
        )}

        {loading && !data ? (
          <div className="space-y-4">
            <div className="h-28 rounded-[20px] border border-slate-200 bg-white animate-pulse" />
            <div className="h-44 rounded-[20px] border border-slate-200 bg-white animate-pulse" />
            <div className="h-44 rounded-[20px] border border-slate-200 bg-white animate-pulse" />
          </div>
        ) : data ? (
          <>
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-[20px] border border-slate-200 bg-white p-5 shadow-xs">
                <p className="text-xs font-medium text-slate-500">Total Outstanding</p>
                <p className="mt-2 text-2xl font-semibold text-slate-900">
                  {formatCurrency(data.summary.totalOutstanding)}
                </p>
              </div>
              <div className="rounded-[20px] border border-slate-200 bg-white p-5 shadow-xs">
                <p className="text-xs font-medium text-slate-500">Unpaid Bills</p>
                <p className="mt-2 text-2xl font-semibold text-slate-900">{data.summary.outstandingBills}</p>
              </div>
              <div className="rounded-[20px] border border-slate-200 bg-white p-5 shadow-xs">
                <p className="text-xs font-medium text-slate-500">Pending Verification</p>
                <p className="mt-2 text-2xl font-semibold text-slate-900">
                  {formatCurrency(data.summary.pendingVerificationAmount)}
                </p>
              </div>
            </section>

            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">Outstanding Bills</h2>
                <span className="text-xs text-slate-500">{outstandingBills.length} bill{outstandingBills.length === 1 ? "" : "s"}</span>
              </div>

              {outstandingBills.length === 0 ? (
                <div className="rounded-[20px] border border-slate-200 bg-white p-10 text-center shadow-xs">
                  <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto" />
                  <h3 className="mt-3 text-sm font-semibold text-slate-900">All maintenance bills are paid</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {data.bills.length === 0
                      ? "No bills have been generated for your flat yet."
                      : "There are no outstanding dues on your account right now."}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {outstandingBills.map((bill) => (
                    <article key={bill.bill_id} className="rounded-[20px] border border-slate-200 bg-white p-5 shadow-xs">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-semibold text-slate-900">{bill.period_label}</h3>
                            <BillStatus status={bill.display_status} />
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            Bill #{bill.bill_id} · Due {formatDate(bill.due_date)}
                          </p>
                        </div>
                        <div className="sm:text-right">
                          <p className="text-xs text-slate-500">Outstanding</p>
                          <p className="text-xl font-semibold text-red-600">{formatCurrency(bill.outstanding_amount)}</p>
                        </div>
                      </div>

                      <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs">
                        <div>
                          <p className="text-slate-500">Total Bill</p>
                          <p className="mt-0.5 font-semibold text-slate-800">{formatCurrency(bill.total_amount)}</p>
                        </div>
                        <div>
                          <p className="text-slate-500">Paid</p>
                          <p className="mt-0.5 font-semibold text-slate-800">{formatCurrency(bill.paid_amount)}</p>
                        </div>
                        <div>
                          <p className="text-slate-500">Late Fee</p>
                          <p className="mt-0.5 font-semibold text-slate-800">{formatCurrency(bill.late_fee)}</p>
                        </div>
                      </div>

                      {bill.pending_payment ? (
                        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-800">
                          <Clock3 className="w-4 h-4 mt-0.5 shrink-0" />
                          <div>
                            <p className="font-semibold">Payment submitted — awaiting Super Admin verification</p>
                            <p className="mt-0.5">
                              {formatCurrency(bill.pending_payment.amount)} via {bill.pending_payment.payment_method} on{" "}
                              {formatDate(bill.pending_payment.payment_date)}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-4 flex justify-end">
                          <button
                            type="button"
                            onClick={() => openPayment(bill)}
                            className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2.5 rounded-xl bg-[#2563EB] text-sm font-semibold text-white hover:bg-blue-700"
                          >
                            <CreditCard className="w-4 h-4" /> Submit Payment
                          </button>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-[20px] border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100">
                <h2 className="text-base font-semibold text-slate-900">Payment History</h2>
                <p className="text-xs text-slate-500 mt-0.5">All manual payments submitted from your account.</p>
              </div>
              {data.payments.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">No payments submitted yet.</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.payments.map((payment) => (
                    <div key={payment.payment_id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-slate-900">{formatCurrency(payment.amount)}</p>
                          <PaymentStatus status={payment.status} />
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          {billPeriodById.get(payment.bill_id) || `Bill #${payment.bill_id}`} · {payment.payment_method} ·{" "}
                          {formatDate(payment.payment_date)}
                        </p>
                        {payment.transaction_id && (
                          <p className="text-[11px] text-slate-400 mt-0.5">Ref: {payment.transaction_id}</p>
                        )}
                        {payment.status === "Rejected" && payment.rejection_reason && (
                          <p className="mt-1 text-xs text-red-600">Reason: {payment.rejection_reason}</p>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 shrink-0">Submitted {formatDateTime(payment.submitted_at)}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        ) : null}

        {selectedBill && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="payment-modal-title"
            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
            onClick={() => {
              if (!submitting) setSelectedBillId(null);
            }}
          >
            <div
              className="w-full sm:max-w-md max-h-[92dvh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl p-5 sm:p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 mb-4">
                <div>
                  <h3 id="payment-modal-title" className="text-base font-semibold text-slate-900">
                    Submit Payment Details
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {selectedBill.period_label} · Outstanding {formatCurrency(selectedBill.outstanding_amount)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedBillId(null)}
                  disabled={submitting}
                  className="w-9 h-9 inline-flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {modalError && (
                <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  {modalError}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="pay-amount" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Amount (₹) <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="pay-amount"
                    type="number"
                    min="1"
                    step="0.01"
                    max={selectedBill.outstanding_amount}
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="pay-method" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Payment Method <span className="text-red-500">*</span>
                  </label>
                  <select
                    id="pay-method"
                    value={method}
                    onChange={(e) => setMethod(e.target.value as "UPI" | "Bank Transfer" | "Cash")}
                    className={inputClass}
                  >
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cash">Cash</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="pay-date" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Payment Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="pay-date"
                    type="date"
                    required
                    max={data?.today}
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="pay-txn" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Transaction / Reference ID {method !== "Cash" && <span className="text-red-500">*</span>}
                  </label>
                  <input
                    id="pay-txn"
                    type="text"
                    required={method !== "Cash"}
                    value={transactionId}
                    onChange={(e) => setTransactionId(e.target.value)}
                    placeholder="UPI / bank reference number"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="pay-proof" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Payment Note / Proof Reference <span className="text-slate-400 font-normal">(optional)</span>
                  </label>
                  <textarea
                    id="pay-proof"
                    rows={2}
                    value={paymentProof}
                    onChange={(e) => setPaymentProof(e.target.value)}
                    placeholder="Receipt number, remarks or proof link"
                    className={`${inputClass} resize-none`}
                  />
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-3 text-xs text-slate-600">
                  Payment will stay <strong>Pending</strong> until the Super Admin verifies it. The bill is marked Paid only after approval.
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setSelectedBillId(null)}
                    disabled={submitting}
                    className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    {submitting ? "Submitting..." : "Submit Payment"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </ResidentShell>
  );
}
