"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, HelpCircle, Loader2, X } from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { formatCurrency, formatDate, type PortalBill } from "./useResidentPortal";

interface BillRecheckButtonProps {
  bill: PortalBill;
  className?: string;
}

const ISSUE_OPTIONS = [
  "Wrong maintenance charge / item",
  "Payment made but not reflected",
  "Interest or late fee looks wrong",
  "Due date looks wrong",
  "Duplicate bill",
  "Other billing issue",
];

export function BillRecheckButton({ bill, className }: BillRecheckButtonProps) {
  const [open, setOpen] = useState(false);
  const [issueType, setIssueType] = useState(ISSUE_OPTIONS[0]);
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, submitting]);

  const resetAndClose = () => {
    if (submitting) return;
    setOpen(false);
    setError("");
    setSubmitted(false);
    setDetails("");
    setIssueType(ISSUE_OPTIONS[0]);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");

    if (!bill?.bill_number) {
      setError("This bill is not ready yet. Please refresh and try again.");
      return;
    }
    if (details.trim().length < 5) {
      setError("Please describe what the admin should check.");
      return;
    }

    setSubmitting(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error("Your session has expired. Please sign in again.");
      }

      const description = [
        `Bill: ${bill.bill_number} (${bill.period_label})`,
        `Due date: ${bill.due_date ? formatDate(bill.due_date) : "Not set"}`,
        `Total due: ${formatCurrency(bill.total_due)}`,
        `Interest shown: ${formatCurrency(bill.interest_amount)}`,
        `Outstanding: ${formatCurrency(bill.outstanding_amount)}`,
        "",
        `Issue type: ${issueType}`,
        `Resident note: ${details.trim()}`,
      ].join("\n");

      const res = await fetch("/api/resident/discrepancy-requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          category: "Bill Recheck",
          title: `Bill Recheck - ${bill.bill_number}`,
          related_ref: bill.bill_number,
          description,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(json?.error || "Failed to send recheck request.");
      }
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send recheck request.");
    } finally {
      setSubmitting(false);
    }
  };

  const defaultButtonClass =
    "inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={className || defaultButtonClass}
        title="Ask the admin to check this bill"
      >
        <HelpCircle className="h-3.5 w-3.5 shrink-0" />
        Request Recheck
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Request bill recheck"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) resetAndClose();
          }}
        >
          <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-2xl sm:max-w-lg sm:rounded-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">
                  Bill help
                </p>
                <h2 className="text-base font-bold text-slate-900">Request a bill recheck</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {bill.bill_number} · {bill.period_label}
                </p>
              </div>
              <button
                type="button"
                onClick={resetAndClose}
                disabled={submitting}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {submitted ? (
              <div className="space-y-4 px-5 py-6">
                <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  <div>
                    <p className="text-sm font-semibold text-emerald-900">Request sent to admin</p>
                    <p className="mt-1 text-xs leading-relaxed text-emerald-800">
                      The admin will review this bill and your billing history. You can track the
                      request with reference <span className="font-semibold">{bill.bill_number}</span>.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4 px-5 py-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Total due:{" "}
                      <strong className="text-slate-900">{formatCurrency(bill.total_due)}</strong>
                    </span>
                    <span>
                      Due:{" "}
                      <strong className="text-slate-900">
                        {bill.due_date ? formatDate(bill.due_date) : "Not set"}
                      </strong>
                    </span>
                    <span>
                      Interest:{" "}
                      <strong className="text-slate-900">
                        {formatCurrency(bill.interest_amount)}
                      </strong>
                    </span>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    What should the admin check?
                  </label>
                  <select
                    value={issueType}
                    onChange={(event) => setIssueType(event.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
                  >
                    {ISSUE_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Details
                  </label>
                  <textarea
                    value={details}
                    onChange={(event) => setDetails(event.target.value)}
                    rows={4}
                    maxLength={700}
                    placeholder="Example: I paid this bill on 12 Dec, but it still shows unpaid. Please check the payment and bill."
                    className="w-full resize-y rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
                  />
                  <p className="mt-1 text-right text-[11px] text-slate-400">
                    {details.length}/700
                  </p>
                </div>

                {error && (
                  <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={resetAndClose}
                    disabled={submitting}
                    className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || details.trim().length < 5}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Sending…
                      </>
                    ) : (
                      "Send recheck request"
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
