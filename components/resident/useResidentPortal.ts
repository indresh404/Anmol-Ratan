"use client";

import { useCallback, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { formatIndianDate, formatRupees } from "@/lib/society";

export interface PortalFlat {
  flat_id: number;
  wing: string;
  room_no: string;
  bhk: number;
}

export interface PortalProfile {
  user_id: string;
  name: string;
  email: string;
  phone: string;
  occupancy_type: "Owner" | "Tenant" | null;
  two_wheeler_count: number;
  four_wheeler_count: number;
  profile_completed: boolean;
}

export interface PortalBillItem {
  item_id: number;
  charge_id: number;
  charge_name: string;
  quantity: number;
  rate: number;
  amount: number;
}

export interface PortalPayment {
  payment_id: number;
  bill_id: number;
  amount: number;
  payment_method: "UPI" | "Bank Transfer" | "Cash";
  transaction_id: string | null;
  payment_proof: string | null;
  payment_proof_uploaded_at?: string | null;
  payment_date: string;
  status: "Pending" | "Approved" | "Rejected";
  rejection_reason: string | null;
  submitted_at: string;
}

export interface PortalBill {
  bill_id: number;
  bill_number: string;
  billing_month: number;
  billing_year: number;
  period_label: string;
  base_amount: number;
  late_fee: number;
  interest_amount: number;
  previous_arrears: number;
  total_amount: number;
  total_due: number;
  paid_amount: number;
  bill_outstanding: number;
  outstanding_amount: number;
  due_date: string;
  db_status: string;
  payment_status: "Paid" | "Partially Paid" | "Unpaid";
  display_status: "Paid" | "Due" | "Overdue" | "Pending Verification";
  generated_at: string;
  items: PortalBillItem[];
  payments: PortalPayment[];
  pending_payment: {
    payment_id: number;
    amount: number;
    payment_method: string;
    payment_date: string;
    submitted_at: string;
  } | null;
}

export interface PortalSummary {
  totalBills: number;
  outstandingBills: number;
  totalOutstanding: number;
  totalPaid: number;
  currentMonthDue: number;
  previousArrears: number;
}

export interface PortalData {
  profile: PortalProfile;
  approved: boolean;
  assignment: {
    assignment_id: number;
    status: string;
    flat: PortalFlat | null;
  } | null;
  bills: PortalBill[];
  payments: PortalPayment[];
  summary: PortalSummary;
  today: string;
}

export interface SubmitPaymentInput {
  bill_id: number;
  amount: number;
  payment_method: "UPI" | "Bank Transfer" | "Cash";
  transaction_id?: string;
  payment_proof: File;
  payment_date: string;
}

export const formatCurrency = formatRupees;
export const formatDate = formatIndianDate;

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function useResidentPortal() {
  const [data, setData] = useState<PortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    setError("");

    try {
      const supabase = getSupabaseBrowserClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        setData(null);
        setError("Your session has expired. Please sign in again from the resident portal.");
        return;
      }

      const res = await fetch("/api/resident/portal", {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to load maintenance details.");
      setData(json as PortalData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load maintenance details.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submitPayment = useCallback(
    async (input: SubmitPaymentInput): Promise<{ ok: boolean; error?: string; message?: string }> => {
      try {
        const supabase = getSupabaseBrowserClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session) return { ok: false, error: "Please sign in again." };

        const formData = new FormData();
        formData.append("action", "submit_payment");
        formData.append("bill_id", String(input.bill_id));
        formData.append("amount", String(input.amount));
        formData.append("payment_method", input.payment_method);
        formData.append("transaction_id", input.transaction_id || "");
        formData.append("payment_date", input.payment_date);
        formData.append("payment_proof", input.payment_proof, input.payment_proof.name);

        const res = await fetch("/api/resident/portal", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
          body: formData,
        });
        const json = await res.json();
        if (!res.ok) return { ok: false, error: json?.error || "Failed to submit payment." };
        await load(true);
        return { ok: true, message: json?.message };
      } catch {
        return { ok: false, error: "Network error. Please try again." };
      }
    },
    [load]
  );

  return {
    data,
    loading,
    refreshing,
    error,
    reload: () => load(false),
    refresh: () => load(true),
    submitPayment,
  };
}
