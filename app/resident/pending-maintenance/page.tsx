"use client";

import { useState, useMemo } from "react";
import {
  CheckCircle2,
  CreditCard,
  Calendar,
  AlertCircle,
  Clock,
  Filter,
  Sparkles,
  Receipt,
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
  const years = [2026, 2025];
  const records: MonthRecord[] = [];

  for (const year of years) {
    for (let m = 0; m < 12; m++) {
      const meta = MONTHS_META[m];
      const fullLabel = `${meta.full} ${year}`;

      // Match any matching bill from existing PENDING_MAINTENANCE_BILLS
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
        // Realistic default pattern if not in PENDING_MAINTENANCE_BILLS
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
      } else if (year === 2025) {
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
  const [statusFilter, setStatusFilter] = useState<FilterStatus>("All");
  const [selectedMonthId, setSelectedMonthId] = useState<string>(() => {
    const initial = buildInitialLedger(PENDING_MAINTENANCE_BILLS);
    const firstActionable = initial.find(
      (r) => r.year === 2026 && (r.status === "Overdue" || r.status === "Pending")
    );
    return firstActionable?.id ?? "2026-11";
  });
  const [justPaidId, setJustPaidId] = useState<string | null>(null);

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
    const nextYearItems = records.filter((r) => r.year === year);
    const firstDue = nextYearItems.find((r) => r.status !== "Paid");
    setSelectedMonthId(firstDue?.id ?? nextYearItems[0]?.id ?? `${year}-0`);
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
    setTimeout(() => setJustPaidId(null), 1800);
  };

  const getStatusTheme = (status: MonthPaymentStatus, isSelected: boolean) => {
    switch (status) {
      case "Paid":
        return {
          card: isSelected
            ? "bg-emerald-500/12 border-emerald-500 ring-2 ring-emerald-500/30 shadow-sm"
            : "bg-emerald-50/75 border-emerald-200/90 hover:border-emerald-400 hover:bg-emerald-50",
          dot: "bg-emerald-500",
          badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
          text: "text-emerald-900",
          subtext: "text-emerald-700",
        };
      case "Overdue":
        return {
          card: isSelected
            ? "bg-red-500/12 border-red-500 ring-2 ring-red-500/30 shadow-sm"
            : "bg-red-50/80 border-red-200/90 hover:border-red-400 hover:bg-red-50",
          dot: "bg-red-500",
          badge: "bg-red-100 text-red-800 border-red-200",
          text: "text-red-950",
          subtext: "text-red-700",
        };
      case "Pending":
        return {
          card: isSelected
            ? "bg-amber-500/14 border-amber-500 ring-2 ring-amber-500/30 shadow-sm"
            : "bg-amber-50/80 border-amber-200/90 hover:border-amber-400 hover:bg-amber-50",
          dot: "bg-amber-500",
          badge: "bg-amber-100 text-amber-800 border-amber-200",
          text: "text-amber-950",
          subtext: "text-amber-700",
        };
    }
  };

  return (
    <ResidentShell>
      {/* Inline Keyframe Animation for Smooth Month Switch */}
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
      `}</style>

      <div className="space-y-5 sm:space-y-6">
        {/* Top Page Header & Filter Bar */}
        <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-4 sm:p-5 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Calendar
                  className="w-4 h-4 text-[var(--accent-primary)]"
                  strokeWidth={2}
                />
                <h2 className="text-base sm:text-lg font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                  Maintenance Ledger &amp; Calendar
                </h2>
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Select any month below to inspect charges or complete payment
              </p>
            </div>

            {/* Year Selector Pills */}
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] self-start sm:self-auto">
              {[2026, 2025].map((yr) => {
                const active = selectedYear === yr;
                return (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => handleYearChange(yr)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold tabular-nums transition-all duration-200 cursor-pointer ${
                      active
                        ? "bg-[var(--accent-primary)] text-white shadow-xs"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {yr}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Filter Pills + Status Color Legend */}
          <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Status Filter Buttons */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] mr-1 shrink-0">
                <Filter className="w-3 h-3" />
                Filter:
              </span>

              {(
                [
                  { key: "All", label: `All (${yearRecords.length})` },
                  { key: "Paid", label: `Paid (${summaryCounts.Paid})` },
                  {
                    key: "Overdue",
                    label: `Interest / Overdue (${summaryCounts.Overdue})`,
                  },
                  {
                    key: "Pending",
                    label: `Pending (${summaryCounts.Pending})`,
                  },
                ] as { key: FilterStatus; label: string }[]
              ).map((tab) => {
                const active = statusFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStatusFilter(tab.key)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all duration-150 cursor-pointer border ${
                      active
                        ? "bg-[var(--text-primary)] text-[var(--bg-surface)] border-[var(--text-primary)] shadow-2xs"
                        : "bg-[var(--bg-primary)]/60 text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Color Legend */}
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                Paid
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
                With Interest
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                Pending
              </span>
            </div>
          </div>
        </div>

        {/* 12-Month Interactive Calendar Grid */}
        <section
          aria-label={`${selectedYear} Monthly Maintenance Calendar`}
          className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-4 sm:p-5 shadow-2xs"
        >
          <div className="flex items-center justify-between mb-3.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              {selectedYear} Monthly Overview
            </span>
            {summaryCounts.dueTotal > 0 ? (
              <span className="text-xs font-semibold text-red-600 tabular-nums">
                Total Due: ₹{summaryCounts.dueTotal.toLocaleString("en-IN")}
              </span>
            ) : (
              <span className="text-xs font-semibold text-emerald-600">
                All Clear for {selectedYear}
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
                  className={`group relative flex flex-col justify-between text-left p-3 rounded-xl border transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer select-none active:scale-[0.96] ${
                    theme.card
                  } ${
                    matchesFilter
                      ? "opacity-100"
                      : "opacity-35 hover:opacity-75"
                  }`}
                >
                  {/* Top Row: Month Short Name + Status Dot */}
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-sm font-bold tracking-tight ${theme.text}`}
                    >
                      {item.shortMonth}
                    </span>
                    <span
                      className={`w-2 h-2 rounded-full ${theme.dot} ${
                        item.status === "Overdue" ? "animate-pulse" : ""
                      }`}
                    />
                  </div>

                  {/* Middle: Amount */}
                  <p
                    className={`text-xs font-semibold tabular-nums mt-2 ${theme.text}`}
                  >
                    ₹{item.amount.toLocaleString("en-IN")}
                  </p>

                  {/* Bottom: Status Micro-Label */}
                  <div className="mt-1.5 flex items-center justify-between w-full">
                    <span
                      className={`text-[10px] font-semibold leading-none ${theme.subtext}`}
                    >
                      {item.status === "Overdue" ? "+ Interest" : item.status}
                    </span>
                    {isSelected && (
                      <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[var(--text-primary)] text-[var(--bg-surface)]">
                        View
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Selected Month Bill & Action Card */}
        {activeMonth && (
          <section
            key={activeMonth.id}
            style={{ animation: "fadeSlideUp 240ms cubic-bezier(0.22, 1, 0.36, 1)" }}
            className={`rounded-2xl border p-5 sm:p-6 bg-[var(--bg-surface)] shadow-sm transition-colors ${
              activeMonth.status === "Paid"
                ? "border-emerald-200"
                : activeMonth.status === "Overdue"
                ? "border-red-200"
                : "border-amber-200"
            }`}
          >
            {/* Card Header */}
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <Receipt
                    className="w-4 h-4 text-[var(--accent-primary)]"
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
                    : `Due date: ${activeMonth.dueDate}`}
                </p>
              </div>

              {/* Highlighted Month Total */}
              <div className="text-left sm:text-right">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                  Payable Amount
                </p>
                <p className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                  ₹{activeMonth.amount.toLocaleString("en-IN")}
                </p>
              </div>
            </div>

            {/* Itemized Charges Breakdown */}
            <div className="py-4 space-y-2.5">
              {activeMonth.breakdown.map((line) => {
                const isInterestRow = line.label
                  .toLowerCase()
                  .includes("interest");
                return (
                  <div
                    key={line.label}
                    className={`flex items-center justify-between text-sm px-3 py-2 rounded-xl ${
                      isInterestRow
                        ? "bg-red-50/90 border border-red-200/80 text-red-800 font-medium"
                        : "bg-[var(--bg-primary)]/50 text-[var(--text-secondary)]"
                    }`}
                  >
                    <span>{line.label}</span>
                    <span
                      className={`font-semibold tabular-nums ${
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
                      ? "Payment recorded! Receipt updated."
                      : `Maintenance settled for ${activeMonth.fullMonth}.`}
                  </span>
                </div>
              ) : (
                <>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {activeMonth.status === "Overdue"
                      ? "Includes late payment interest. Pay now to avoid further charges."
                      : "Instant digital receipt will be generated upon payment."}
                  </p>

                  <button
                    type="button"
                    onClick={() => handlePayMonth(activeMonth.id)}
                    className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl text-white text-xs sm:text-sm font-semibold shadow-sm hover:opacity-95 active:scale-[0.97] transition-all duration-200 cursor-pointer shrink-0 ${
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
                    <Sparkles className="w-3.5 h-3.5 opacity-80" />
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