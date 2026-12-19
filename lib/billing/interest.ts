import type { SupabaseClient } from "@supabase/supabase-js";
import { SOCIETY } from "@/lib/society";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface BillPaymentForInterest {
  amount: number;
  effectiveDate?: string | null;
}

export interface BillInterestInput {
  baseAmount: number;
  payments?: BillPaymentForInterest[];
  dueDate?: string | null;
  billingYear: number;
  billingMonth: number;
  today?: string;
  ratePercent?: number;
}

export interface BillInterestResult {
  lateFee: number;
  daysOverdue: number;
  effectiveDueDate: string;
  principalOutstanding: number;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function isValidDateString(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const clean = value.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return false;
  const time = Date.parse(`${clean}T00:00:00Z`);
  return Number.isFinite(time);
}

function normalizeDate(value: string): string {
  return value.trim().slice(0, 10);
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function diffDays(fromDate: string, toDate: string): number {
  const from = Date.parse(`${fromDate}T00:00:00Z`);
  const to = Date.parse(`${toDate}T00:00:00Z`);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 0;
  return Math.max(0, Math.round((to - from) / DAY_MS));
}

/**
 * Default due date for a billing period when a bill has no explicit due date.
 * Uses the configured society due day, clamped to the last day of the month.
 */
export function defaultBillDueDate(billingYear: number, billingMonth: number): string {
  const year = Number.isFinite(billingYear) && billingYear >= 2000 ? Math.trunc(billingYear) : new Date().getUTCFullYear();
  const month = Number.isFinite(billingMonth) && billingMonth >= 1 && billingMonth <= 12
    ? Math.trunc(billingMonth)
    : new Date().getUTCMonth() + 1;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const dueDay = Math.min(Math.max(SOCIETY.dueDay, 1), lastDay);
  return `${year}-${pad2(month)}-${pad2(dueDay)}`;
}

export function resolveBillDueDate(
  dueDate: string | null | undefined,
  billingYear: number,
  billingMonth: number
): string {
  if (typeof dueDate === "string" && isValidDateString(dueDate)) return normalizeDate(dueDate);
  return defaultBillDueDate(billingYear, billingMonth);
}

/**
 * Simple annual interest on overdue maintenance, calculated from the due date.
 * Approved payments reduce the principal from their effective date, and interest
 * accrued before a later payment is preserved.
 */
export function calculateBillInterest(input: BillInterestInput): BillInterestResult {
  const today =
    typeof input.today === "string" && isValidDateString(input.today)
      ? normalizeDate(input.today)
      : todayUtc();
  const effectiveDueDate = resolveBillDueDate(
    input.dueDate,
    input.billingYear,
    input.billingMonth
  );
  const rate =
    typeof input.ratePercent === "number" && Number.isFinite(input.ratePercent) && input.ratePercent > 0
      ? input.ratePercent
      : SOCIETY.interestRatePercent;
  const baseAmount = Number.isFinite(input.baseAmount) ? Math.max(0, roundMoney(input.baseAmount)) : 0;

  if (baseAmount <= 0 || rate <= 0 || today <= effectiveDueDate) {
    return {
      lateFee: 0,
      daysOverdue: 0,
      effectiveDueDate,
      principalOutstanding: baseAmount,
    };
  }

  let principal = baseAmount;
  let cursor = effectiveDueDate;
  let interest = 0;

  const payments = (input.payments ?? [])
    .map((payment) => {
      const rawDate = payment.effectiveDate;
      let date = effectiveDueDate;
      if (typeof rawDate === "string") {
        if (isValidDateString(rawDate)) {
          date = normalizeDate(rawDate);
        } else if (rawDate.length >= 10 && isValidDateString(rawDate.slice(0, 10))) {
          date = normalizeDate(rawDate.slice(0, 10));
        }
      }
      return { amount: Math.max(0, Number(payment.amount) || 0), date };
    })
    .filter((payment) => payment.amount > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  for (const payment of payments) {
    if (payment.date <= effectiveDueDate) {
      principal = roundMoney(Math.max(0, principal - payment.amount));
      continue;
    }

    const cappedDate = payment.date > today ? today : payment.date;
    const days = diffDays(cursor, cappedDate);
    if (days > 0 && principal > 0) {
      interest += (principal * rate * days) / (100 * 365);
      cursor = cappedDate;
    }
    principal = roundMoney(Math.max(0, principal - payment.amount));
  }

  if (principal > 0) {
    const remainingDays = diffDays(cursor, today);
    if (remainingDays > 0) {
      interest += (principal * rate * remainingDays) / (100 * 365);
    }
  }

  return {
    lateFee: roundMoney(interest),
    daysOverdue: diffDays(effectiveDueDate, today),
    effectiveDueDate,
    principalOutstanding: principal,
  };
}

interface BillRowForSync {
  bill_id: number | string;
  billing_month: number;
  billing_year: number;
  base_amount: number | string;
  late_fee: number | string;
  total_amount: number | string;
  due_date: string | null;
  status: string;
}

interface PaymentRowForSync {
  bill_id: number | string;
  amount: number | string;
  verified_at: string | null;
  payment_date: string | null;
}

/**
 * Recalculates and persists overdue interest/status for all non-Paid bills.
 * Safe to call before reading bills; errors are logged and never block page reads.
 */
export async function syncOverdueLateFees(
  admin: SupabaseClient,
  options?: { today?: string }
): Promise<{ updated: number; failed: number }> {
  const today =
    typeof options?.today === "string" && isValidDateString(options.today)
      ? normalizeDate(options.today)
      : todayUtc();
  try {
    const { data: billsData, error: billsError } = await admin
      .from("maintenance_bills")
      .select("bill_id, billing_month, billing_year, base_amount, late_fee, total_amount, due_date, status")
      .neq("status", "Paid");

    if (billsError) {
      console.error("syncOverdueLateFees bills query error:", billsError.message);
      return { updated: 0, failed: 0 };
    }

    const bills = (billsData ?? []) as BillRowForSync[];
    if (bills.length === 0) return { updated: 0, failed: 0 };

    const { data: paymentsData, error: paymentsError } = await admin
      .from("payments")
      .select("bill_id, amount, verified_at, payment_date")
      .eq("status", "Approved");

    if (paymentsError) {
      console.error("syncOverdueLateFees payments query error:", paymentsError.message);
      return { updated: 0, failed: 0 };
    }

    const paymentsByBill = new Map<string, { amount: number; effectiveDate: string | null }[]>();
    for (const payment of (paymentsData ?? []) as PaymentRowForSync[]) {
      const key = String(payment.bill_id);
      const list = paymentsByBill.get(key) ?? [];
      list.push({
        amount: Number(payment.amount || 0),
        effectiveDate: payment.verified_at || payment.payment_date || null,
      });
      paymentsByBill.set(key, list);
    }

    let updated = 0;
    let failed = 0;

    for (const bill of bills) {
      const key = String(bill.bill_id);
      const payments = paymentsByBill.get(key) ?? [];
      const effectiveDueDate = resolveBillDueDate(
        bill.due_date,
        bill.billing_year,
        bill.billing_month
      );
      const calculation = calculateBillInterest({
        baseAmount: Number(bill.base_amount || 0),
        payments,
        dueDate: effectiveDueDate,
        billingYear: bill.billing_year,
        billingMonth: bill.billing_month,
        today,
      });

      const totalAmount = roundMoney(Number(bill.base_amount || 0) + calculation.lateFee);
      const paidAmount = roundMoney(
        payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0)
      );
      const nextStatus =
        paidAmount >= totalAmount - 0.009
          ? "Paid"
          : effectiveDueDate < today
            ? "Overdue"
            : "Pending";

      const currentLateFee = roundMoney(Number(bill.late_fee || 0));
      const currentTotal = roundMoney(Number(bill.total_amount || 0));
      const dueDateMissing =
        typeof bill.due_date !== "string" || !isValidDateString(bill.due_date);

      const changed =
        Math.abs(currentLateFee - calculation.lateFee) > 0.004 ||
        Math.abs(currentTotal - totalAmount) > 0.004 ||
        bill.status !== nextStatus ||
        dueDateMissing;

      if (!changed) continue;

      const updates: Record<string, unknown> = {
        late_fee: calculation.lateFee,
        total_amount: totalAmount,
        status: nextStatus,
      };
      if (dueDateMissing) updates.due_date = effectiveDueDate;

      const { error: updateError } = await admin
        .from("maintenance_bills")
        .update(updates)
        .eq("bill_id", bill.bill_id);

      if (updateError) {
        failed += 1;
        console.error(`syncOverdueLateFees update error for bill ${bill.bill_id}:`, updateError.message);
      } else {
        updated += 1;
      }
    }

    return { updated, failed };
  } catch (err) {
    console.error("syncOverdueLateFees unexpected error:", err);
    return { updated: 0, failed: 0 };
  }
}
