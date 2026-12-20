"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  ArrowUpRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  CreditCard,
  Loader2,
  Printer,
  Receipt,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import ResidentShell from "@/components/resident/ResidentShell";
import { BillRecheckButton } from "@/components/resident/BillRecheckButton";
import {
  formatCurrency,
  formatDate,
  useResidentPortal,
  type PortalBill,
  type PortalPayment,
} from "@/components/resident/useResidentPortal";
import { SOCIETY } from "@/lib/society";
import {
  PAYMENT_PROOF_ACCEPT,
  PAYMENT_PROOF_MAX_BYTES,
  PAYMENT_PROOF_MIME_TYPES,
  formatFileSize,
} from "@/lib/storage/constants";

type MonthStatus = "Paid" | "Overdue" | "Pending" | "Verification" | "NoBill";
type FilterStatus = "All" | MonthStatus;

interface MonthRecord {
  id: string;
  year: number;
  monthIndex: number;
  shortMonth: string;
  fullMonth: string;
  status: MonthStatus;
  bill: PortalBill | null;
  amount: number | null;
  outstanding: number;
  paidAmount: number;
}

const MONTHS_META = [
  { short: "Jan", full: "January" },
  { short: "Feb", full: "February" },
  { short: "Mar", full: "March" },
  { short: "Apr", full: "April" },
  { short: "May", full: "May" },
  { short: "Jun", full: "June" },
  { short: "Jul", full: "July" },
  { short: "Aug", full: "August" },
  { short: "Sep", full: "September" },
  { short: "Oct", full: "October" },
  { short: "Nov", full: "November" },
  { short: "Dec", full: "December" },
];
const MIN_FILTER_YEAR = 2027;
const MAX_FILTER_YEAR = 2035;
const YEAR_FILTER_OPTIONS = Array.from(
  { length: MAX_FILTER_YEAR - MIN_FILTER_YEAR + 1 },
  (_, index) => MIN_FILTER_YEAR + index
);

function buildYearRecords(year: number, bills: PortalBill[], today: string): MonthRecord[] {
  return MONTHS_META.map((meta, monthIndex) => {
    const bill =
      bills.find(
        (item) => item.billing_year === year && item.billing_month === monthIndex + 1
      ) ?? null;
    const fullMonth = `${meta.full} ${year}`;

    if (!bill) {
      return {
        id: `${year}-${monthIndex}`,
        year,
        monthIndex,
        shortMonth: meta.short,
        fullMonth,
        status: "NoBill",
        bill: null,
        amount: null,
        outstanding: 0,
        paidAmount: 0,
      };
    }

    const outstanding = Math.max(0, bill.bill_outstanding);
    let status: MonthStatus;
    if (bill.payment_status === "Paid") {
      status = "Paid";
    } else if (bill.display_status === "Pending Verification") {
      status = "Verification";
    } else if (
      bill.db_status === "Overdue" ||
      bill.display_status === "Overdue" ||
      (bill.due_date && today && bill.due_date < today)
    ) {
      status = "Overdue";
    } else {
      status = "Pending";
    }

    return {
      id: `${year}-${monthIndex}`,
      year,
      monthIndex,
      shortMonth: meta.short,
      fullMonth,
      status,
      bill,
      amount: bill.total_amount,
      outstanding,
      paidAmount: bill.paid_amount,
    };
  });
}

function getStatusTheme(status: MonthStatus, isSelected: boolean) {
  switch (status) {
    case "Paid":
      return {
        card: isSelected
          ? "bg-emerald-500/[0.13] border-emerald-600 ring-2 ring-emerald-500/25 shadow-sm"
          : "bg-emerald-50/70 border-emerald-200 hover:border-emerald-400 hover:bg-emerald-50",
        dot: "bg-emerald-500",
        topBar: "bg-emerald-600",
        badge: "bg-emerald-100/90 text-emerald-800 border-emerald-200",
        text: "text-emerald-950",
        subtext: "text-emerald-700",
      };
    case "Overdue":
      return {
        card: isSelected
          ? "bg-red-500/[0.13] border-red-600 ring-2 ring-red-500/25 shadow-sm"
          : "bg-red-50/75 border-red-200 hover:border-red-400 hover:bg-red-50",
        dot: "bg-red-500",
        topBar: "bg-red-600",
        badge: "bg-red-100/90 text-red-800 border-red-200",
        text: "text-red-950",
        subtext: "text-red-700",
      };
    case "Pending":
      return {
        card: isSelected
          ? "bg-amber-500/[0.15] border-amber-600 ring-2 ring-amber-500/25 shadow-sm"
          : "bg-amber-50/75 border-amber-200 hover:border-amber-400 hover:bg-amber-50",
        dot: "bg-amber-500",
        topBar: "bg-amber-600",
        badge: "bg-amber-100/90 text-amber-800 border-amber-200",
        text: "text-amber-950",
        subtext: "text-amber-700",
      };
    case "Verification":
      return {
        card: isSelected
          ? "bg-blue-500/[0.13] border-blue-600 ring-2 ring-blue-500/25 shadow-sm"
          : "bg-blue-50/75 border-blue-200 hover:border-blue-400 hover:bg-blue-50",
        dot: "bg-blue-500",
        topBar: "bg-blue-600",
        badge: "bg-blue-100/90 text-blue-800 border-blue-200",
        text: "text-blue-950",
        subtext: "text-blue-700",
      };
    default:
      return {
        card: isSelected
          ? "bg-slate-200/70 border-slate-500 ring-2 ring-slate-400/25 shadow-sm"
          : "bg-slate-100/80 border-slate-200 hover:border-slate-300 hover:bg-slate-100",
        dot: "bg-slate-400",
        topBar: "bg-slate-500",
        badge: "bg-slate-100 text-slate-600 border-slate-200",
        text: "text-slate-600",
        subtext: "text-slate-500",
      };
  }
}

function statusLabel(status: MonthStatus): string {
  if (status === "NoBill") return "No Bill";
  if (status === "Verification") return "Pending Verification";
  return status;
}

export default function PendingMaintenancePage() {
  const { data, loading, refreshing, error, reload, refresh, submitPayment } =
    useResidentPortal();
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [yearDropdownOpen, setYearDropdownOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<FilterStatus>("All");
  const [selectedMonthId, setSelectedMonthId] = useState("");
  const [success, setSuccess] = useState("");
  const [receiptPayment, setReceiptPayment] = useState<PortalPayment | null>(null);

  const [payBill, setPayBill] = useState<PortalBill | null>(null);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"UPI" | "Bank Transfer" | "Cash">("UPI");
  const [transactionId, setTransactionId] = useState("");
  const [paymentDate, setPaymentDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState("");

  const dropdownRef = useRef<HTMLDivElement>(null);
  const proofInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (proofPreview) URL.revokeObjectURL(proofPreview);
    };
  }, [proofPreview]);

  useEffect(() => {
    if (!yearDropdownOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setYearDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setYearDropdownOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [yearDropdownOpen]);

  const bills = data?.bills ?? [];
  const today = data?.today ?? "";
  const currentYear = today ? Number(today.slice(0, 4)) : null;

  const activeYear =
    selectedYear ??
    (currentYear !== null
      ? Math.min(MAX_FILTER_YEAR, Math.max(MIN_FILTER_YEAR, currentYear))
      : MIN_FILTER_YEAR);

  const yearRecords = useMemo(
    () => buildYearRecords(activeYear, bills, today),
    [activeYear, bills, today]
  );

  const summaryCounts = useMemo(() => {
    return yearRecords.reduce(
      (acc, record) => {
        acc.counts[record.status] += 1;
        if (
          record.status === "Overdue" ||
          record.status === "Pending" ||
          record.status === "Verification"
        ) {
          acc.dueTotal += record.outstanding;
        }
        return acc;
      },
      {
        counts: { Paid: 0, Overdue: 0, Pending: 0, Verification: 0, NoBill: 0 } as Record<
          MonthStatus,
          number
        >,
        dueTotal: 0,
      }
    );
  }, [yearRecords]);

  const activeMonth = useMemo(() => {
    return (
      yearRecords.find((record) => record.id === selectedMonthId) ??
      yearRecords.find(
        (record) =>
          record.status === "Overdue" ||
          record.status === "Pending" ||
          record.status === "Verification"
      ) ??
      yearRecords[0] ??
      null
    );
  }, [yearRecords, selectedMonthId]);

  const filterOptions: {
    key: FilterStatus;
    label: string;
    count: number;
    dotColor?: string;
  }[] = [
    { key: "All", label: "All Months", count: yearRecords.length },
    { key: "Paid", label: "Paid", count: summaryCounts.counts.Paid, dotColor: "bg-emerald-500" },
    { key: "Overdue", label: "Overdue", count: summaryCounts.counts.Overdue, dotColor: "bg-red-500" },
    { key: "Pending", label: "Pending", count: summaryCounts.counts.Pending, dotColor: "bg-amber-500" },
    { key: "Verification", label: "Verification", count: summaryCounts.counts.Verification, dotColor: "bg-blue-500" },
    { key: "NoBill", label: "No Bill", count: summaryCounts.counts.NoBill, dotColor: "bg-slate-400" },
  ];

  function handleYearChange(year: number) {
    setSelectedYear(year);
    setYearDropdownOpen(false);
    setSelectedMonthId("");
    setStatusFilter("All");
  }

  function handleFilterChange(nextFilter: FilterStatus) {
    setStatusFilter(nextFilter);
    if (nextFilter !== "All") {
      const firstMatching = yearRecords.find((record) => record.status === nextFilter);
      if (firstMatching) setSelectedMonthId(firstMatching.id);
    }
  }

  function clearProof() {
    setProofFile(null);
    setProofPreview("");
    if (proofInputRef.current) proofInputRef.current.value = "";
  }

  function handleProofSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const extOk = /\.(jpe?g|png|webp)$/i.test(file.name);
    if (!extOk || (file.type && !(PAYMENT_PROOF_MIME_TYPES as readonly string[]).includes(file.type.toLowerCase()))) {
      setModalError("Payment screenshot must be a JPG, JPEG, PNG or WEBP image.");
      e.target.value = "";
      return;
    }
    if (file.size > PAYMENT_PROOF_MAX_BYTES) {
      setModalError("Payment screenshot must be 5 MB or smaller.");
      e.target.value = "";
      return;
    }
    setModalError("");
    setProofFile(file);
    setProofPreview(URL.createObjectURL(file));
  }

  function openPayModal(record: MonthRecord) {
    if (!record.bill) return;
    setPayBill(record.bill);
    setAmount(String(record.bill.bill_outstanding > 0 ? record.bill.bill_outstanding : ""));
    setMethod("UPI");
    setTransactionId("");
    setPaymentDate(today);
    setModalError("");
    setProofFile(null);
    setProofPreview("");
    if (proofInputRef.current) proofInputRef.current.value = "";
  }

  async function handleSubmitPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payBill || submitting) return;
    const numericAmount = Number(amount);
    if (!numericAmount || numericAmount <= 0) {
      setModalError("Enter a valid payment amount.");
      return;
    }
    if (numericAmount > payBill.bill_outstanding + 0.001) {
      setModalError(`Maximum payable for this bill is ${formatCurrency(payBill.bill_outstanding)}.`);
      return;
    }
    if (!proofFile) {
      setModalError("Upload a payment screenshot (JPG, PNG or WEBP, max 5 MB).");
      return;
    }
    setSubmitting(true);
    setModalError("");
    const result = await submitPayment({
      bill_id: payBill.bill_id,
      amount: numericAmount,
      payment_method: method,
      transaction_id: transactionId.trim() || undefined,
      payment_proof: proofFile,
      payment_date: paymentDate,
    });
    setSubmitting(false);
    if (!result.ok) {
      setModalError(result.error || "Failed to submit payment.");
      return;
    }
    setPayBill(null);
    clearProof();
    setSuccess(result.message || "Payment submitted for verification.");
  }

  const activeBill = activeMonth?.bill ?? null;
  const activeTheme = activeMonth ? getStatusTheme(activeMonth.status, false) : null;
  const receiptBill = receiptPayment
    ? bills.find((bill) => bill.bill_id === receiptPayment.bill_id) ?? null
    : null;
  const profile = data?.profile ?? null;
  const flat = data?.assignment?.flat ?? null;

  useEffect(() => {
    if (!receiptPayment || !receiptBill) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setReceiptPayment(null);
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [receiptPayment, receiptBill]);

  return (
    <ResidentShell>
      <style>{`
        @keyframes fadeSlideUp {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes dropdownPop {
          from { opacity: 0; transform: translateY(-6px) scale(0.97); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
      `}</style>

      <div
        className={`space-y-4 sm:space-y-6 ${
          receiptPayment ? "receipt-mode" : ""
        }`}
      >
        {success && (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <span className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" /> {success}
            </span>
            <button
              type="button"
              onClick={() => setSuccess("")}
              aria-label="Dismiss message"
              className="text-emerald-600 hover:text-emerald-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {error && !data && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            <span className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> {error}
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
            <div className="h-36 rounded-2xl border border-slate-200 bg-white animate-pulse" />
            <div className="h-72 rounded-2xl border border-slate-200 bg-white animate-pulse" />
          </div>
        ) : data ? (
          <>
            {/* Header, Year Dropdown & Filters */}
            <section className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-4 sm:p-5 shadow-2xs space-y-4">
              <div className="flex items-start sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[var(--accent-primary)]/10 border border-[var(--accent-primary)]/20 text-[var(--accent-primary)] flex items-center justify-center shrink-0 mt-0.5">
                    <Calendar className="w-4 h-4" strokeWidth={2} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-semibold tracking-[-0.02em] text-[var(--text-primary)] leading-tight truncate">
                      Maintenance Ledger
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      Tap any month to inspect charges or submit payment
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void refresh()}
                    disabled={loading || refreshing}
                    aria-label="Refresh maintenance ledger"
                    className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)]/70 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
                  >
                    <Loader2 className={`w-4 h-4 ${refreshing ? "animate-spin" : "hidden"}`} />
                    {!refreshing && <Clock className="w-4 h-4" />}
                  </button>

                  <div ref={dropdownRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setYearDropdownOpen((prev) => !prev)}
                      aria-haspopup="listbox"
                      aria-expanded={yearDropdownOpen}
                      aria-label="Select maintenance year"
                      className={`inline-flex items-center justify-between gap-2.5 min-h-[40px] min-w-[116px] px-3.5 py-2 rounded-xl border text-xs font-semibold tabular-nums transition-all duration-150 cursor-pointer select-none active:scale-[0.97] ${
                        yearDropdownOpen
                          ? "bg-[var(--bg-surface)] border-[var(--accent-primary)] ring-2 ring-[var(--accent-primary)]/15 text-[var(--text-primary)] shadow-xs"
                          : "bg-[var(--bg-primary)]/70 border-[var(--border-subtle)] hover:border-[var(--text-secondary)]/40 text-[var(--text-primary)]"
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                          Year
                        </span>
                        <span className="text-sm font-bold text-[var(--text-primary)]">
                          {activeYear}
                        </span>
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[var(--text-secondary)] transition-transform duration-200 ${
                          yearDropdownOpen ? "rotate-180 text-[var(--accent-primary)]" : ""
                        }`}
                        strokeWidth={2}
                      />
                    </button>

                    {yearDropdownOpen && (
                      <div
                        role="listbox"
                        aria-label="Available years"
                        style={{ animation: "dropdownPop 160ms cubic-bezier(0.22, 1, 0.36, 1)" }}
                        className="absolute right-0 mt-2 w-48 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-xl p-1.5 z-30"
                      >
                        <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                          Select Year
                        </div>
                        {YEAR_FILTER_OPTIONS.map((yr) => {
                          const isCurrent = activeYear === yr;
                          const yrRecords = buildYearRecords(yr, bills, today);
                          const yrDueCount = yrRecords.filter(
                            (record) =>
                              record.status === "Overdue" ||
                              record.status === "Pending" ||
                              record.status === "Verification"
                          ).length;

                          return (
                            <button
                              key={yr}
                              type="button"
                              role="option"
                              aria-selected={isCurrent}
                              onClick={() => handleYearChange(yr)}
                              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                                isCurrent
                                  ? "bg-[var(--accent-primary)]/10 text-[var(--accent-primary)]"
                                  : "text-[var(--text-primary)] hover:bg-[var(--bg-primary)]"
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <span>{yr}</span>
                                {yrDueCount > 0 ? (
                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-red-50 text-red-600 border border-red-200">
                                    {yrDueCount} due
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    All clear
                                  </span>
                                )}
                              </div>
                              {isCurrent && (
                                <Check
                                  className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0"
                                  strokeWidth={2.5}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-3.5 border-t border-[var(--border-subtle)]">
                <div
                  role="group"
                  aria-label="Filter by payment status"
                  className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2"
                >
                  {filterOptions.map((tab) => {
                    const active = statusFilter === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => handleFilterChange(tab.key)}
                        aria-pressed={active}
                        className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium flex items-center justify-between sm:justify-start gap-2 transition-all duration-150 cursor-pointer border active:scale-[0.98] ${
                          active
                            ? "bg-[var(--text-primary)] text-white border-[var(--text-primary)] shadow-xs"
                            : "bg-[var(--bg-primary)]/60 text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)] hover:border-[var(--text-secondary)]/30"
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 truncate">
                          {tab.dotColor && (
                            <span
                              aria-hidden="true"
                              className={`w-2 h-2 rounded-full shrink-0 ${tab.dotColor}`}
                            />
                          )}
                          <span className="truncate">{tab.label}</span>
                        </span>
                        <span
                          className={`text-[11px] font-semibold tabular-nums px-1.5 py-0.5 rounded-md ${
                            active
                              ? "bg-white/15 text-white"
                              : "bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)]"
                          }`}
                        >
                          {tab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 12-Month Matrix */}
            <section
              aria-label={`${activeYear} Monthly Maintenance Calendar`}
              className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-4 sm:p-5 shadow-2xs space-y-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    {activeYear} Calendar
                  </span>
                  <span className="text-[11px] text-[var(--text-secondary)] hidden sm:inline">
                    · Click a month tile below
                  </span>
                </div>

                {summaryCounts.dueTotal > 0 ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-50 border border-red-200 text-[11px] font-semibold text-red-700 tabular-nums">
                    Total Due: {formatCurrency(summaryCounts.dueTotal)}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-700">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    All Settled for {activeYear}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 sm:gap-3">
                {yearRecords.map((item) => {
                  const isSelected = activeMonth?.id === item.id;
                  const matchesFilter =
                    statusFilter === "All" || item.status === statusFilter;
                  const theme = getStatusTheme(item.status, isSelected);

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedMonthId(item.id)}
                      aria-pressed={isSelected}
                      className={`group relative overflow-hidden flex flex-col justify-between text-left p-3 rounded-xl border transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer select-none active:scale-[0.96] ${theme.card} ${
                        matchesFilter ? "opacity-100" : "opacity-30 hover:opacity-75"
                      }`}
                    >
                      {isSelected && (
                        <span
                          aria-hidden="true"
                          className={`absolute inset-x-0 top-0 h-1 ${theme.topBar}`}
                        />
                      )}

                      <div className="flex items-center justify-between w-full">
                        <span className={`text-sm font-bold tracking-tight ${theme.text}`}>
                          {item.shortMonth}
                        </span>
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${theme.dot} ${
                            item.status === "Overdue" ? "animate-pulse" : ""
                          }`}
                        />
                      </div>

                      <p className={`text-xs sm:text-[13px] font-bold tabular-nums mt-2.5 ${theme.text}`}>
                        {item.amount === null ? "—" : formatCurrency(item.amount)}
                      </p>

                      <div className="mt-1.5 flex items-center justify-between w-full gap-1">
                        <span
                          className={`text-[10px] font-semibold leading-none truncate ${theme.subtext}`}
                        >
                          {item.status === "NoBill" ? "No Bill" : statusLabel(item.status)}
                        </span>
                        {isSelected && (
                          <ArrowUpRight
                            className={`w-3 h-3 shrink-0 ${theme.text}`}
                            strokeWidth={2.25}
                          />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Selected Month Detail */}
            {activeMonth && activeTheme && (
              <section
                key={activeMonth.id}
                style={{ animation: "fadeSlideUp 240ms cubic-bezier(0.22, 1, 0.36, 1)" }}
                className={`rounded-2xl border bg-[var(--bg-surface)] p-4 sm:p-6 shadow-sm transition-colors ${
                  activeMonth.status === "Paid"
                    ? "border-emerald-200"
                    : activeMonth.status === "Overdue"
                      ? "border-red-200"
                      : activeMonth.status === "NoBill"
                        ? "border-slate-200"
                        : activeMonth.status === "Verification"
                          ? "border-blue-200"
                          : "border-amber-200"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Receipt className="w-4 h-4 text-[var(--accent-primary)] shrink-0" strokeWidth={2} />
                      <h3 className="text-base sm:text-lg font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                        {activeMonth.fullMonth}
                      </h3>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${activeTheme.badge}`}
                      >
                        {activeMonth.status === "Paid" && <CheckCircle2 className="w-3 h-3" />}
                        {activeMonth.status === "Overdue" && <AlertCircle className="w-3 h-3" />}
                        {activeMonth.status === "Pending" && <Clock className="w-3 h-3" />}
                        {activeMonth.status === "Verification" && <Clock className="w-3 h-3" />}
                        {statusLabel(activeMonth.status)}
                      </span>
                    </div>

                    <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                      {activeBill
                        ? activeMonth.status === "Paid"
                          ? `Paid${activeBill.payments[0] ? ` on ${formatDate(activeBill.payments[0].payment_date)}` : ""}`
                          : activeMonth.status === "Verification" && activeBill.pending_payment
                            ? `Payment of ${formatCurrency(activeBill.pending_payment.amount)} submitted on ${formatDate(activeBill.pending_payment.payment_date)} — awaiting verification`
                            : `Due by ${formatDate(activeBill.due_date)}`
                        : "No bill has been generated for this month."}
                    </p>
                  </div>

                  {activeBill && (
                    <div className="flex sm:flex-col items-baseline sm:items-end justify-between sm:justify-center bg-[var(--bg-primary)]/70 sm:bg-transparent px-3.5 py-2.5 sm:p-0 rounded-xl border sm:border-0 border-[var(--border-subtle)]">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                        {activeMonth.status === "Paid" ? "Amount Paid" : "Amount Due"}
                      </span>
                      <span className="text-lg sm:text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                        {formatCurrency(
                          activeMonth.status === "Paid"
                            ? activeBill.paid_amount
                            : activeBill.bill_outstanding
                        )}
                      </span>
                    </div>
                  )}
                </div>

                {activeBill ? (
                  <>
                    <div className="py-4 space-y-2">
                      {activeBill.items.map((item) => (
                        <div
                          key={item.item_id}
                          className="flex items-center justify-between gap-3 text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border bg-[var(--bg-primary)]/45 border-[var(--border-subtle)]/70 text-[var(--text-secondary)]"
                        >
                          <span className="leading-snug">{item.charge_name}</span>
                          <span className="font-semibold tabular-nums text-[var(--text-primary)] shrink-0">
                            {formatCurrency(item.amount)}
                          </span>
                        </div>
                      ))}
                      {activeBill.interest_amount > 0 && (
                        <div className="flex items-center justify-between gap-3 text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border bg-red-50/90 border-red-200 text-red-800 font-medium">
                          <span className="leading-snug">Interest on Default Dues</span>
                          <span className="font-semibold tabular-nums text-red-700 shrink-0">
                            {formatCurrency(activeBill.interest_amount)}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-3 text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border bg-slate-50 border-slate-200 text-slate-700">
                        <span className="font-semibold">Bill Amount</span>
                        <span className="font-bold tabular-nums">{formatCurrency(activeBill.total_amount)}</span>
                      </div>
                      {activeBill.previous_arrears > 0 && (
                        <div className="flex items-center justify-between gap-3 text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border bg-red-50/70 border-red-200 text-red-800">
                          <span>Previous Due Arrears</span>
                          <span className="font-semibold tabular-nums">
                            {formatCurrency(activeBill.previous_arrears)}
                          </span>
                        </div>
                      )}
                      {activeBill.paid_amount > 0 && (
                        <div className="flex items-center justify-between gap-3 text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border bg-emerald-50/70 border-emerald-200 text-emerald-800">
                          <span>Approved Paid</span>
                          <span className="font-semibold tabular-nums">
                            {formatCurrency(activeBill.paid_amount)}
                          </span>
                        </div>
                      )}
                    </div>

                    {activeBill.payments.length > 0 && (
                      <div className="pb-4 border-t border-[var(--border-subtle)] pt-4">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
                          Payment History
                        </p>
                        <div className="space-y-1.5">
                          {activeBill.payments.map((payment) => (
                            <div
                              key={payment.payment_id}
                              className="flex flex-wrap items-center justify-between gap-2 text-xs px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-white"
                            >
                              <div className="min-w-0 flex-1 basis-full sm:basis-auto">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-[var(--text-secondary)]">
                                    {formatDate(payment.payment_date)} · {payment.payment_method}
                                    {payment.transaction_id ? ` · ${payment.transaction_id}` : ""}
                                  </span>
                                  {payment.payment_proof && (
                                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                                      Screenshot attached
                                    </span>
                                  )}
                                </div>
                                {payment.status === "Rejected" && payment.rejection_reason && (
                                  <p className="mt-1 text-[11px] text-red-600">
                                    Rejection reason: {payment.rejection_reason}
                                  </p>
                                )}
                              </div>
                              <span className="flex items-center gap-2 shrink-0">
                                <span className="font-semibold tabular-nums">
                                  {formatCurrency(payment.amount)}
                                </span>
                                <span
                                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                                    payment.status === "Approved"
                                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                      : payment.status === "Rejected"
                                        ? "bg-red-50 text-red-700 border-red-200"
                                        : "bg-amber-50 text-amber-700 border-amber-200"
                                  }`}
                                >
                                  {payment.status}
                                </span>
                                {payment.status === "Approved" && (
                                  <button
                                    type="button"
                                    onClick={() => setReceiptPayment(payment)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 bg-white text-[10px] font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    <Receipt className="w-3 h-3" /> Receipt
                                  </button>
                                )}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      {activeMonth.status === "Paid" ? (
                        <div className="flex items-center gap-2 text-emerald-700 text-xs sm:text-sm font-semibold">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>Maintenance settled for {activeMonth.fullMonth}.</span>
                        </div>
                      ) : activeMonth.status === "Verification" ? (
                        <div className="flex items-center gap-2 text-blue-700 text-xs sm:text-sm font-semibold">
                          <Clock className="w-4 h-4 text-blue-600 shrink-0" />
                          <span>Payment submitted. Super Admin verification is pending.</span>
                        </div>
                      ) : activeMonth.status === "NoBill" ? null : (
                        <>
                          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                            {activeMonth.status === "Overdue"
                              ? "This bill is overdue. Submit payment details for verification."
                              : "Submit your manual payment details for Society verification."}
                          </p>
                          <button
                            type="button"
                            onClick={() => openPayModal(activeMonth)}
                            className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl text-white text-xs sm:text-sm font-semibold shadow-sm hover:opacity-95 active:scale-[0.97] transition-all duration-200 cursor-pointer shrink-0 ${
                              activeMonth.status === "Overdue"
                                ? "bg-red-600 hover:bg-red-700"
                                : "bg-[var(--accent-primary)]"
                            }`}
                          >
                            <CreditCard className="w-4 h-4" />
                            <span>
                              Pay {formatCurrency(activeBill.bill_outstanding)} for{" "}
                              {activeMonth.shortMonth}
                            </span>
                          </button>
                        </>
                      )}
                      <BillRecheckButton
                        bill={activeBill}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[46px] px-4 py-2 rounded-xl border border-amber-300 bg-amber-50 text-xs sm:text-sm font-semibold text-amber-800 hover:bg-amber-100 shrink-0"
                      />
                    </div>
                  </>
                ) : (
                  <div className="py-8 text-center">
                    <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400">
                      <Receipt className="w-5 h-5" />
                    </div>
                    <p className="mt-3 text-sm font-semibold text-slate-700">
                      No maintenance bill for {activeMonth.fullMonth}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      This month is shown as grey because no bill has been generated.
                    </p>
                  </div>
                )}
              </section>
            )}
          </>
        ) : data ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
            <Receipt className="w-10 h-10 text-slate-300 mx-auto" />
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              No maintenance ledger available
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Monthly bills will appear here once generated by the Society.
            </p>
          </section>
        ) : null}

        {/* Payment Modal */}
        {payBill && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md max-h-[92vh] overflow-y-auto">
              <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Submit Payment</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {payBill.period_label} · Bill {payBill.bill_number}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPayBill(null);
                    clearProof();
                  }}
                  disabled={submitting}
                  className="text-slate-400 hover:text-slate-700 disabled:opacity-50"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleSubmitPayment} className="p-5 space-y-4">
                {modalError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {modalError}
                  </div>
                )}
                <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-600">
                  Outstanding for this bill:{" "}
                  <strong className="text-slate-900">{formatCurrency(payBill.bill_outstanding)}</strong>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Amount (₹)</label>
                  <input
                    required
                    type="number"
                    min="0.01"
                    step="0.01"
                    max={payBill.bill_outstanding}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Payment method</label>
                  <select
                    value={method}
                    onChange={(e) => setMethod(e.target.value as "UPI" | "Bank Transfer" | "Cash")}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                  >
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cash">Cash</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Transaction / Reference ID
                  </label>
                  <input
                    type="text"
                    value={transactionId}
                    onChange={(e) => setTransactionId(e.target.value)}
                    placeholder="Optional for cash"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Payment date</label>
                  <input
                    required
                    type="date"
                    max={today}
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Payment screenshot <span className="text-red-500">*</span>
                  </label>
                  <input
                    ref={proofInputRef}
                    type="file"
                    accept={PAYMENT_PROOF_ACCEPT}
                    onChange={handleProofSelect}
                    disabled={submitting}
                    className="sr-only"
                  />
                  {!proofFile ? (
                    <button
                      type="button"
                      onClick={() => proofInputRef.current?.click()}
                      disabled={submitting}
                      className="w-full rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center hover:border-[#2563EB] hover:bg-blue-50/40 disabled:opacity-60 transition-colors"
                    >
                      <Upload className="w-5 h-5 mx-auto text-slate-500" />
                      <span className="mt-1.5 block text-xs font-semibold text-slate-700">
                        Choose payment screenshot
                      </span>
                      <span className="mt-0.5 block text-[11px] text-slate-500">
                        JPG, JPEG, PNG or WEBP · Maximum 5 MB
                      </span>
                    </button>
                  ) : (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-800 truncate">
                            {proofFile.name}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {formatFileSize(proofFile.size)} · Ready to upload
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => proofInputRef.current?.click()}
                            disabled={submitting}
                            className="px-2 py-1 rounded-md border border-slate-300 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          >
                            Replace
                          </button>
                          <button
                            type="button"
                            onClick={clearProof}
                            disabled={submitting}
                            aria-label="Remove selected screenshot"
                            className="p-1.5 rounded-md border border-red-200 bg-white text-red-600 hover:bg-red-50 disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      {proofPreview && (
                        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={proofPreview}
                            alt="Payment screenshot preview"
                            className="w-full max-h-48 object-contain"
                          />
                        </div>
                      )}
                    </div>
                  )}
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    Uploading a screenshot does not confirm payment. An admin must verify it.
                  </p>
                </div>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPayBill(null);
                      clearProof();
                    }}
                    disabled={submitting}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    {submitting ? "Uploading & submitting..." : "Submit Payment"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {receiptPayment &&
          receiptBill &&
          typeof document !== "undefined" &&
          createPortal(
          <div className="receipt-modal fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto overscroll-contain p-4 bg-slate-900/55">
            <div className="print-area receipt-doc my-auto w-full max-w-[720px] bg-white text-black border border-slate-400 shadow-xl font-[Arial,Helvetica,sans-serif]">
              <div className="no-print flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
                <p className="text-sm font-semibold text-slate-900">Payment Receipt</p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print / Download PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setReceiptPayment(null)}
                    aria-label="Close receipt"
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="p-5 sm:p-8">
                <header className="text-center">
                  <h2 className="text-[17px] sm:text-[19px] font-bold uppercase leading-tight">
                    {SOCIETY.name}
                  </h2>
                  <p className="mt-1 text-[11px] font-semibold">
                    [ Regd. No. {SOCIETY.registrationNo} ]
                  </p>
                  <p className="mt-0.5 text-[10px] leading-snug">{SOCIETY.address}</p>
                  <p className="mt-3 inline-block border border-black px-4 py-1 text-[12px] font-bold uppercase tracking-[0.14em]">
                    Payment Receipt
                  </p>
                </header>

                <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-2 text-[11.5px]">
                  <div className="flex gap-2">
                    <span className="w-[96px] shrink-0 font-semibold">Receipt No.:</span>
                    <span className="font-medium">
                      RCPT-{receiptBill.bill_id}-{receiptPayment.payment_id}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <span className="w-[96px] shrink-0 font-semibold">Receipt Date:</span>
                    <span className="font-medium">{formatDate(receiptPayment.payment_date)}</span>
                  </div>
                  <div className="flex gap-2">
                    <span className="w-[96px] shrink-0 font-semibold">Received From:</span>
                    <span className="font-medium">{profile?.name || "Resident"}</span>
                  </div>
                  <div className="flex gap-2">
                    <span className="w-[96px] shrink-0 font-semibold">Flat No.:</span>
                    <span className="font-medium">
                      {flat ? `${flat.wing}-${flat.room_no}` : "—"}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <span className="w-[96px] shrink-0 font-semibold">Bill No.:</span>
                    <span className="font-medium">{receiptBill.bill_id}</span>
                  </div>
                  <div className="flex gap-2">
                    <span className="w-[96px] shrink-0 font-semibold">Bill Month:</span>
                    <span className="font-medium">{receiptBill.period_label}</span>
                  </div>
                  <div className="flex gap-2">
                    <span className="w-[96px] shrink-0 font-semibold">Payment Mode:</span>
                    <span className="font-medium">{receiptPayment.payment_method}</span>
                  </div>
                  <div className="flex gap-2">
                    <span className="w-[96px] shrink-0 font-semibold">Transaction ID:</span>
                    <span className="font-medium">{receiptPayment.transaction_id || "—"}</span>
                  </div>
                </div>

                <table className="mt-5 w-full border-collapse border border-black text-[11.5px]">
                  <thead>
                    <tr>
                      <th className="border border-black px-3 py-1.5 text-left font-bold">
                        Particulars
                      </th>
                      <th className="w-[150px] border border-black px-3 py-1.5 text-right font-bold">
                        Amount Rs.
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-black px-3 py-2">
                        Maintenance payment received for {receiptBill.period_label}
                      </td>
                      <td className="border border-black px-3 py-2 text-right font-semibold tabular-nums">
                        {Number(receiptPayment.amount).toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                    </tr>
                    <tr className="font-bold">
                      <td className="border-2 border-black px-3 py-2 text-right">
                        Total Amount Received
                      </td>
                      <td className="border-2 border-black px-3 py-2 text-right text-[13px] tabular-nums">
                        {Number(receiptPayment.amount).toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <p className="mt-3 text-[10.5px] leading-relaxed">
                  This receipt confirms that the above maintenance payment has been approved and
                  verified by the Society administration.
                </p>

                <div className="mt-10 flex flex-col sm:flex-row sm:items-end justify-between gap-6 text-[10.5px]">
                  <p className="order-2 sm:order-1 font-semibold">E &amp; O.E.</p>
                  <div className="order-1 sm:order-2 w-full sm:w-[230px]">
                    <p className="font-semibold">For, {SOCIETY.shortName}</p>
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
            </div>
          </div>,
          document.body
        )}
      </div>
    </ResidentShell>
  );
}
