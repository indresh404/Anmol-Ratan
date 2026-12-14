"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import {
  CheckCircle2,
  CreditCard,
  Calendar,
  AlertCircle,
  Clock,
  Receipt,
  ArrowUpRight,
  ShieldCheck,
  ChevronDown,
  Check,
} from "lucide-react";
import ResidentShell from "@/components/resident/ResidentShell";
import {
  PENDING_MAINTENANCE_BILLS,
  type MaintenanceBill,
} from "@/components/resident/types";

type MonthPaymentStatus = "Paid" | "Overdue" | "Pending";
type FilterStatus = "All" | MonthPaymentStatus;

interface MonthRecord {
  id: string;
  year: number;
  monthIndex: number; // 0 = Jan ... 11 = Dec
  shortMonth: string;
  fullMonth: string;
  status: MonthPaymentStatus;
  amount: number;
  interestAmount: number;
  dueDate: string;
  paidDate?: string;
  breakdown: { label: string; amount: number }[];
}

const AVAILABLE_YEARS = [2026, 2025, 2024];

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

const DEFAULT_BREAKDOWN = [
  { label: "General Maintenance & Common Area", amount: 2200 },
  { label: "Water & Sinking Fund", amount: 850 },
  { label: "Security & Housekeeping", amount: 650 },
];

function buildInitialLedger(pendingBills: MaintenanceBill[]): MonthRecord[] {
  const records: MonthRecord[] = [];

  for (const year of AVAILABLE_YEARS) {
    for (let m = 0; m < 12; m++) {
      const meta = MONTHS_META[m];
      const fullLabel = `${meta.full} ${year}`;

      const matched = pendingBills.find(
        (b) =>
          b.month.toLowerCase().includes(meta.full.toLowerCase()) ||
          b.month.toLowerCase().includes(meta.short.toLowerCase())
      );

      let status: MonthPaymentStatus = "Paid";
      let interestAmount = 0;
      let baseBreakdown = DEFAULT_BREAKDOWN;
      let dueDate = `10 ${meta.short} ${year}`;
      let paidDate: string | undefined = `07 ${meta.short} ${year}`;

      if (year === 2026 && matched) {
        status = matched.status === "Overdue" ? "Overdue" : "Pending";
        interestAmount = status === "Overdue" ? 250 : 0;
        baseBreakdown = matched.breakdown;
        dueDate = matched.dueDate;
        paidDate = undefined;
      } else if (year === 2026) {
        if (m <= 8) {
          status = "Paid";
        } else if (m === 9 || m === 10) {
          status = "Overdue";
          interestAmount = 250;
          paidDate = undefined;
        } else {
          status = "Pending";
          paidDate = undefined;
        }
      } else {
        status = "Paid";
      }

      const subtotal = baseBreakdown.reduce((acc, item) => acc + item.amount, 0);
      const totalAmount = matched ? matched.amount : subtotal + interestAmount;

      records.push({
        id: `${year}-${m}`,
        year,
        monthIndex: m,
        shortMonth: meta.short,
        fullMonth: fullLabel,
        status,
        amount: totalAmount,
        interestAmount,
        dueDate,
        paidDate,
        breakdown:
          interestAmount > 0 &&
          !baseBreakdown.some((i) =>
            i.label.toLowerCase().includes("interest")
          )
            ? [
                ...baseBreakdown,
                { label: "Late Payment Interest", amount: interestAmount },
              ]
            : baseBreakdown,
      });
    }
  }

  return records;
}

export default function PendingMaintenancePage() {
  const [records, setRecords] = useState<MonthRecord[]>(() =>
    buildInitialLedger(PENDING_MAINTENANCE_BILLS)
  );
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [yearDropdownOpen, setYearDropdownOpen] = useState<boolean>(false);
  const [statusFilter, setStatusFilter] = useState<FilterStatus>("All");
  const [selectedMonthId, setSelectedMonthId] = useState<string>(() => {
    const initial = buildInitialLedger(PENDING_MAINTENANCE_BILLS);
    const firstActionable = initial.find(
      (r) => r.year === 2026 && (r.status === "Overdue" || r.status === "Pending")
    );
    return firstActionable?.id ?? "2026-11";
  });
  const [justPaidId, setJustPaidId] = useState<string | null>(null);

  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close year dropdown on outside click or Escape key
  useEffect(() => {
    if (!yearDropdownOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setYearDropdownOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setYearDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [yearDropdownOpen]);

  const yearRecords = useMemo(
    () => records.filter((r) => r.year === selectedYear),
    [records, selectedYear]
  );

  const summaryCounts = useMemo(() => {
    return yearRecords.reduce(
      (acc, r) => {
        acc[r.status] += 1;
        if (r.status !== "Paid") acc.dueTotal += r.amount;
        return acc;
      },
      { Paid: 0, Overdue: 0, Pending: 0, dueTotal: 0 }
    );
  }, [yearRecords]);

  const activeMonth = useMemo(() => {
    return (
      yearRecords.find((r) => r.id === selectedMonthId) ??
      yearRecords.find((r) => r.status !== "Paid") ??
      yearRecords[0]
    );
  }, [yearRecords, selectedMonthId]);

  const handleYearChange = (year: number) => {
    setSelectedYear(year);
    setYearDropdownOpen(false);
    const nextYearItems = records.filter((r) => r.year === year);
    const firstDue = nextYearItems.find((r) => r.status !== "Paid");
    setSelectedMonthId(firstDue?.id ?? nextYearItems[0]?.id ?? `${year}-0`);
  };

  const handleFilterChange = (nextFilter: FilterStatus) => {
    setStatusFilter(nextFilter);
    if (nextFilter !== "All") {
      const firstMatching = yearRecords.find((r) => r.status === nextFilter);
      if (firstMatching) {
        setSelectedMonthId(firstMatching.id);
      }
    }
  };

  const handlePayMonth = (id: string) => {
    const todayStr = new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

    setRecords((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status: "Paid",
              paidDate: todayStr,
            }
          : item
      )
    );
    setJustPaidId(id);
    setTimeout(() => setJustPaidId(null), 2000);
  };

  const getStatusTheme = (status: MonthPaymentStatus, isSelected: boolean) => {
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
    }
  };

  const filterOptions: {
    key: FilterStatus;
    label: string;
    count: number;
    dotColor?: string;
  }[] = [
    { key: "All", label: "All Months", count: yearRecords.length },
    {
      key: "Paid",
      label: "Paid",
      count: summaryCounts.Paid,
      dotColor: "bg-emerald-500",
    },
    {
      key: "Overdue",
      label: "Interest",
      count: summaryCounts.Overdue,
      dotColor: "bg-red-500",
    },
    {
      key: "Pending",
      label: "Pending",
      count: summaryCounts.Pending,
      dotColor: "bg-amber-500",
    },
  ];

  return (
    <ResidentShell>
      <style>{`
        @keyframes fadeSlideUp {
          from {
            opacity: 0;
            transform: translateY(8px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        @keyframes dropdownPop {
          from {
            opacity: 0;
            transform: translateY(-6px) scale(0.97);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
      `}</style>

      <div className="space-y-4 sm:space-y-6">
        {/* Header, Year Dropdown & Non-Scrollable 2x2 Mobile Filter Card */}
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
                  Tap any month to inspect charges or settle dues
                </p>
              </div>
            </div>

            {/* Custom Year Selector Dropdown */}
            <div ref={dropdownRef} className="relative shrink-0">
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
                    {selectedYear}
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
                  style={{
                    animation:
                      "dropdownPop 160ms cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                  className="absolute right-0 mt-2 w-44 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-xl p-1.5 z-30"
                >
                  <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    Select Fiscal Year
                  </div>
                  {AVAILABLE_YEARS.map((yr) => {
                    const isCurrent = selectedYear === yr;
                    const yrDueCount = records.filter(
                      (r) => r.year === yr && r.status !== "Paid"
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
                              Paid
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

          {/* Non-Scrollable Responsive Filter Grid (2x2 on Mobile, Inline on Desktop) */}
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
                        ? "bg-[var(--text-primary)] text-[var(--bg-surface)] border-[var(--text-primary)] shadow-xs"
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
                          ? "bg-white/15 text-[var(--bg-surface)]"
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

        {/* 12-Month Interactive Calendar Matrix */}
        <section
          aria-label={`${selectedYear} Monthly Maintenance Calendar`}
          className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-4 sm:p-5 shadow-2xs space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                {selectedYear} Calendar
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] hidden sm:inline">
                · Click a month tile below
              </span>
            </div>

            {summaryCounts.dueTotal > 0 ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-50 border border-red-200 text-[11px] font-semibold text-red-700 tabular-nums">
                Total Due: ₹{summaryCounts.dueTotal.toLocaleString("en-IN")}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-700">
                <ShieldCheck className="w-3.5 h-3.5" />
                All Settled for {selectedYear}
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
                  className={`group relative overflow-hidden flex flex-col justify-between text-left p-3 rounded-xl border transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer select-none active:scale-[0.96] ${
                    theme.card
                  } ${
                    matchesFilter
                      ? "opacity-100"
                      : "opacity-30 hover:opacity-75"
                  }`}
                >
                  {/* Selected Top Indicator Strip */}
                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className={`absolute inset-x-0 top-0 h-1 ${theme.topBar}`}
                    />
                  )}

                  {/* Top Row: Month Short Name + Status Dot */}
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-sm font-bold tracking-tight ${theme.text}`}
                    >
                      {item.shortMonth}
                    </span>
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${theme.dot} ${
                        item.status === "Overdue" ? "animate-pulse" : ""
                      }`}
                    />
                  </div>

                  {/* Middle: Amount */}
                  <p
                    className={`text-xs sm:text-[13px] font-bold tabular-nums mt-2.5 ${theme.text}`}
                  >
                    ₹{item.amount.toLocaleString("en-IN")}
                  </p>

                  {/* Bottom: Status Micro-Label */}
                  <div className="mt-1.5 flex items-center justify-between w-full gap-1">
                    <span
                      className={`text-[10px] font-semibold leading-none truncate ${theme.subtext}`}
                    >
                      {item.status === "Overdue" ? "+ Interest" : item.status}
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

        {/* Focused Selected Month Bill & Payment Card */}
        {activeMonth && (
          <section
            key={activeMonth.id}
            style={{
              animation: "fadeSlideUp 240ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
            className={`rounded-2xl border bg-[var(--bg-surface)] p-4 sm:p-6 shadow-sm transition-colors ${
              activeMonth.status === "Paid"
                ? "border-emerald-200"
                : activeMonth.status === "Overdue"
                ? "border-red-200"
                : "border-amber-200"
            }`}
          >
            {/* Card Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Receipt
                    className="w-4 h-4 text-[var(--accent-primary)] shrink-0"
                    strokeWidth={2}
                  />
                  <h3 className="text-base sm:text-lg font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                    {activeMonth.fullMonth}
                  </h3>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                      getStatusTheme(activeMonth.status, false).badge
                    }`}
                  >
                    {activeMonth.status === "Paid" && (
                      <CheckCircle2 className="w-3 h-3" />
                    )}
                    {activeMonth.status === "Overdue" && (
                      <AlertCircle className="w-3 h-3" />
                    )}
                    {activeMonth.status === "Pending" && (
                      <Clock className="w-3 h-3" />
                    )}
                    {activeMonth.status === "Overdue"
                      ? "Overdue · Interest Applied"
                      : activeMonth.status}
                  </span>
                </div>

                <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                  {activeMonth.status === "Paid"
                    ? `Paid on ${activeMonth.paidDate ?? activeMonth.dueDate}`
                    : `Due by ${activeMonth.dueDate}`}
                </p>
              </div>

              {/* Highlighted Month Total Box */}
              <div className="flex sm:flex-col items-baseline sm:items-end justify-between sm:justify-center bg-[var(--bg-primary)]/70 sm:bg-transparent px-3.5 py-2.5 sm:p-0 rounded-xl border sm:border-0 border-[var(--border-subtle)]">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  {activeMonth.status === "Paid" ? "Amount Paid" : "Amount Due"}
                </span>
                <span className="text-lg sm:text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                  ₹{activeMonth.amount.toLocaleString("en-IN")}
                </span>
              </div>
            </div>

            {/* Itemized Charges Breakdown */}
            <div className="py-4 space-y-2">
              {activeMonth.breakdown.map((line) => {
                const isInterestRow = line.label
                  .toLowerCase()
                  .includes("interest");
                return (
                  <div
                    key={line.label}
                    className={`flex items-center justify-between gap-3 text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border ${
                      isInterestRow
                        ? "bg-red-50/90 border-red-200 text-red-800 font-medium"
                        : "bg-[var(--bg-primary)]/45 border-[var(--border-subtle)]/70 text-[var(--text-secondary)]"
                    }`}
                  >
                    <span className="leading-snug">{line.label}</span>
                    <span
                      className={`font-semibold tabular-nums shrink-0 ${
                        isInterestRow
                          ? "text-red-700"
                          : "text-[var(--text-primary)]"
                      }`}
                    >
                      ₹{line.amount.toLocaleString("en-IN")}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Bottom Action Footer */}
            <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {activeMonth.status === "Paid" ? (
                <div className="flex items-center gap-2 text-emerald-700 text-xs sm:text-sm font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    {justPaidId === activeMonth.id
                      ? "Payment recorded! Ledger updated."
                      : `Maintenance settled for ${activeMonth.fullMonth}.`}
                  </span>
                </div>
              ) : (
                <>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {activeMonth.status === "Overdue"
                      ? "Includes late payment interest. Settle now to avoid additional charges."
                      : "Digital receipt is generated immediately upon payment."}
                  </p>

                  <button
                    type="button"
                    onClick={() => handlePayMonth(activeMonth.id)}
                    className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl text-white text-xs sm:text-sm font-semibold shadow-sm hover:opacity-95 active:scale-[0.97] transition-all duration-200 cursor-pointer shrink-0 ${
                      activeMonth.status === "Overdue"
                        ? "bg-red-600 hover:bg-red-700"
                        : "bg-[var(--accent-primary)]"
                    }`}
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>
                      Pay ₹{activeMonth.amount.toLocaleString("en-IN")} for{" "}
                      {activeMonth.shortMonth}
                    </span>
                  </button>
                </>
              )}
            </div>
          </section>
        )}
      </div>
    </ResidentShell>
  );
}