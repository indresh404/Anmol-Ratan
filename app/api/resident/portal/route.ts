import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifySupabaseAccessToken } from "@/lib/supabase/server";
import { MONTH_NAMES } from "@/lib/society";
import { removePaymentProof, uploadPaymentProof } from "@/lib/storage/payment-proofs";
import { syncOverdueLateFees } from "@/lib/billing/interest";

interface UserRow {
  user_id: string;
  name: string | null;
  email: string;
  phone: string | null;
  type: string;
  status: string;
}

interface DetailsRow {
  resident_id: string;
  occupancy_type: "Owner" | "Tenant";
  two_wheeler_count: number;
  four_wheeler_count: number;
  registration_status: "Pending" | "Approved" | "Rejected";
  rejection_reason: string | null;
  approved_by: string | null;
  approved_at: string | null;
}

interface AssignmentRow {
  assignment_id: number | string;
  resident_id: string;
  flat_id: number | string;
  approval_status: string;
  approved_at: string | null;
  ended_at: string | null;
}

interface FlatRow {
  flat_id: number | string;
  wing: string;
  room_no: string;
  bhk: number;
}

interface BillRow {
  bill_id: number | string;
  flat_id: number | string;
  assignment_id: number | string;
  billing_month: number;
  billing_year: number;
  base_amount: number | string;
  late_fee: number | string;
  total_amount: number | string;
  due_date: string;
  status: string;
  generated_at: string;
}

interface ItemRow {
  item_id: number | string;
  bill_id: number | string;
  charge_id: number | string;
  charge_name: string;
  quantity: number | string;
  rate: number | string;
  amount: number | string;
}

interface PaymentRow {
  payment_id: number | string;
  bill_id: number | string;
  resident_id: string;
  amount: number | string;
  payment_method: string;
  transaction_id: string | null;
  payment_proof: string | null;
  payment_proof_uploaded_at: string | null;
  payment_date: string;
  status: string;
  rejection_reason: string | null;
  submitted_at: string;
}

const submitPaymentSchema = z.object({
  action: z.literal("submit_payment"),
  bill_id: z.coerce.number().int().positive(),
  amount: z.coerce.number().positive("Enter a valid payment amount."),
  payment_method: z.enum(["UPI", "Bank Transfer", "Cash"]),
  transaction_id: z.string().trim().max(120).optional().or(z.literal("")),
  payment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid payment date."),
});

function extractBearerToken(req: NextRequest): string | null {
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  return auth.slice(7).trim();
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function periodLabel(month: number, year: number): string {
  return `${MONTH_NAMES[month - 1] ?? `Month ${month}`} ${year}`;
}

export async function GET(req: NextRequest) {
  const token = extractBearerToken(req);
  if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const authUser = await verifySupabaseAccessToken(token);
  if (!authUser) {
    return NextResponse.json({ error: "Invalid or expired session" }, { status: 401 });
  }

  try {
    const admin = getSupabaseAdminClient();

    const { data: userData, error: userError } = await admin
      .from("users")
      .select("user_id, name, email, phone, type, status")
      .eq("user_id", authUser.id)
      .maybeSingle();
    if (userError) throw new Error(userError.message);
    const user = userData as UserRow | null;
    if (!user || user.type !== "resident" || user.status !== "active") {
      return NextResponse.json({ error: "This account is not an active resident." }, { status: 403 });
    }

    await syncOverdueLateFees(admin);

    const [detailsRes, assignmentRes, paymentsRes] = await Promise.all([
      admin
        .from("resident_details")
        .select("resident_id, occupancy_type, two_wheeler_count, four_wheeler_count, registration_status, rejection_reason, approved_by, approved_at")
        .eq("resident_id", authUser.id)
        .maybeSingle(),
      admin
        .from("flat_assignments")
        .select("assignment_id, resident_id, flat_id, approval_status, approved_at, ended_at")
        .eq("resident_id", authUser.id)
        .eq("approval_status", "Approved")
        .is("ended_at", null)
        .maybeSingle(),
      admin
        .from("payments")
        .select(
          "payment_id, bill_id, resident_id, amount, payment_method, transaction_id, payment_proof, payment_proof_uploaded_at, payment_date, status, rejection_reason, submitted_at"
        )
        .eq("resident_id", authUser.id)
        .order("submitted_at", { ascending: false }),
    ]);
    if (detailsRes.error) throw new Error(detailsRes.error.message);
    if (assignmentRes.error) throw new Error(assignmentRes.error.message);
    if (paymentsRes.error) throw new Error(paymentsRes.error.message);

    const details = (detailsRes.data as DetailsRow | null) ?? null;
    const assignment = (assignmentRes.data as AssignmentRow | null) ?? null;
    const allPayments = (paymentsRes.data ?? []) as PaymentRow[];

    let flat: FlatRow | null = null;
    if (assignment) {
      const { data: flatData, error: flatError } = await admin
        .from("flats")
        .select("flat_id, wing, room_no, bhk")
        .eq("flat_id", assignment.flat_id)
        .maybeSingle();
      if (flatError) throw new Error(flatError.message);
      flat = (flatData as FlatRow | null) ?? null;
    }

    let billRows: BillRow[] = [];
    if (assignment) {
      const { data: billsData, error: billsError } = await admin
        .from("maintenance_bills")
        .select(
          "bill_id, flat_id, assignment_id, billing_month, billing_year, base_amount, late_fee, total_amount, due_date, status, generated_at"
        )
        .eq("assignment_id", assignment.assignment_id)
        .order("billing_year", { ascending: false })
        .order("billing_month", { ascending: false });
      if (billsError) throw new Error(billsError.message);
      billRows = (billsData ?? []) as BillRow[];
    }

    let itemRows: ItemRow[] = [];
    if (billRows.length > 0) {
      const { data: itemsData, error: itemsError } = await admin
        .from("bill_items")
        .select("item_id, bill_id, charge_id, charge_name, quantity, rate, amount")
        .in(
          "bill_id",
          billRows.map((bill) => bill.bill_id)
        )
        .order("item_id", { ascending: true });
      if (itemsError) throw new Error(itemsError.message);
      itemRows = (itemsData ?? []) as ItemRow[];
    }

    const itemsByBill = new Map<string, ItemRow[]>();
    for (const item of itemRows) {
      const key = String(item.bill_id);
      itemsByBill.set(key, [...(itemsByBill.get(key) ?? []), item]);
    }

    const paymentsByBill = new Map<string, PaymentRow[]>();
    for (const payment of allPayments) {
      const key = String(payment.bill_id);
      paymentsByBill.set(key, [...(paymentsByBill.get(key) ?? []), payment]);
    }

    const mapped = billRows.map((bill, index) => {
      const billPayments = paymentsByBill.get(String(bill.bill_id)) ?? [];
      const approvedPaid = roundMoney(
        billPayments
          .filter((payment) => payment.status === "Approved")
          .reduce((sum, payment) => sum + Number(payment.amount || 0), 0)
      );
      const totalAmount = roundMoney(Number(bill.total_amount || 0));
      const billOutstanding = roundMoney(Math.max(0, totalAmount - approvedPaid));
      const previousOutstanding = roundMoney(
        billRows
          .slice(index + 1)
          .reduce((sum, olderBill) => {
            const olderPayments = paymentsByBill.get(String(olderBill.bill_id)) ?? [];
            const olderPaid = olderPayments
              .filter((payment) => payment.status === "Approved")
              .reduce((acc, payment) => acc + Number(payment.amount || 0), 0);
            return sum + Math.max(0, Number(olderBill.total_amount || 0) - olderPaid);
          }, 0)
      );
      const totalDue = roundMoney(totalAmount + previousOutstanding);
      const remaining = roundMoney(Math.max(0, totalDue - approvedPaid));
      const pendingPayment = billPayments.find((payment) => payment.status === "Pending") ?? null;
      const baseStatus =
        remaining <= 0.001 ? "Paid" : approvedPaid > 0.001 ? "Partially Paid" : "Unpaid";
      return {
        bill_id: Number(bill.bill_id),
        bill_number: `AR-${bill.billing_year}-${String(bill.billing_month).padStart(2, "0")}-${String(bill.bill_id).padStart(4, "0")}`,
        billing_month: bill.billing_month,
        billing_year: bill.billing_year,
        period_label: periodLabel(bill.billing_month, bill.billing_year),
        base_amount: roundMoney(Number(bill.base_amount || 0)),
        late_fee: roundMoney(Number(bill.late_fee || 0)),
        interest_amount: roundMoney(Number(bill.late_fee || 0)),
        previous_arrears: previousOutstanding,
        total_amount: totalAmount,
        total_due: totalDue,
        paid_amount: approvedPaid,
        bill_outstanding: billOutstanding,
        outstanding_amount: remaining,
        due_date: bill.due_date,
        db_status: bill.status,
        payment_status: baseStatus,
        display_status:
          pendingPayment && remaining > 0.001
            ? "Pending Verification"
            : remaining <= 0.001
              ? "Paid"
              : new Date(bill.due_date) < new Date(new Date().toISOString().slice(0, 10))
                ? "Overdue"
                : "Due",
        generated_at: bill.generated_at,
        items: (itemsByBill.get(String(bill.bill_id)) ?? []).map((item) => ({
          item_id: Number(item.item_id),
          charge_id: Number(item.charge_id),
          charge_name: item.charge_name,
          quantity: Number(item.quantity),
          rate: Number(item.rate),
          amount: Number(item.amount),
        })),
        payments: billPayments.map((payment) => ({
          payment_id: Number(payment.payment_id),
          bill_id: Number(payment.bill_id),
          amount: Number(payment.amount),
          payment_method: payment.payment_method,
          transaction_id: payment.transaction_id,
          payment_proof: payment.payment_proof,
          payment_proof_uploaded_at: payment.payment_proof_uploaded_at,
          payment_date: payment.payment_date,
          status: payment.status,
          rejection_reason: payment.rejection_reason,
          submitted_at: payment.submitted_at,
        })),
        pending_payment: pendingPayment
          ? {
              payment_id: Number(pendingPayment.payment_id),
              amount: Number(pendingPayment.amount),
              payment_method: pendingPayment.payment_method,
              payment_date: pendingPayment.payment_date,
              submitted_at: pendingPayment.submitted_at,
            }
          : null,
      };
    });

    const latest = mapped[0] ?? null;
    const summary = {
      totalBills: mapped.length,
      outstandingBills: mapped.filter((bill) => bill.outstanding_amount > 0.001).length,
      totalOutstanding: roundMoney(
        mapped.reduce((sum, bill) => sum + bill.outstanding_amount, 0)
      ),
      totalPaid: roundMoney(mapped.reduce((sum, bill) => sum + bill.paid_amount, 0)),
      currentMonthDue: latest?.outstanding_amount ?? 0,
      previousArrears: latest?.previous_arrears ?? 0,
    };

    return NextResponse.json(
      {
        profile: {
          user_id: user.user_id,
          name: user.name ?? "",
          email: user.email,
          phone: user.phone ?? "",
          occupancy_type: details?.occupancy_type ?? null,
          two_wheeler_count: details?.two_wheeler_count ?? 0,
          four_wheeler_count: details?.four_wheeler_count ?? 0,
          profile_completed: Boolean(details),
        },
        approved: details
          ? details.registration_status === "Approved" || Boolean(assignment)
          : Boolean(assignment),
        assignment: assignment
          ? {
              assignment_id: Number(assignment.assignment_id),
              status: assignment.approval_status,
              flat: flat
                ? {
                    flat_id: Number(flat.flat_id),
                    wing: flat.wing,
                    room_no: flat.room_no,
                    bhk: flat.bhk,
                  }
                : null,
            }
          : null,
        bills: mapped,
        payments: allPayments.map((payment) => ({
          payment_id: Number(payment.payment_id),
          bill_id: Number(payment.bill_id),
          amount: Number(payment.amount),
          payment_method: payment.payment_method,
          transaction_id: payment.transaction_id,
          payment_proof: payment.payment_proof,
          payment_proof_uploaded_at: payment.payment_proof_uploaded_at,
          payment_date: payment.payment_date,
          status: payment.status,
          rejection_reason: payment.rejection_reason,
          submitted_at: payment.submitted_at,
        })),
        summary,
        today: new Date().toISOString().slice(0, 10),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load resident portal." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const token = extractBearerToken(req);
  if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const authUser = await verifySupabaseAccessToken(token);
  if (!authUser) {
    return NextResponse.json({ error: "Invalid or expired session" }, { status: 401 });
  }

  try {
    const contentType = req.headers.get("content-type")?.toLowerCase() ?? "";
    if (!contentType.includes("multipart/form-data")) {
      return NextResponse.json(
        { error: "A payment screenshot is required. Submit the form as multipart/form-data." },
        { status: 400 }
      );
    }

    const form = await req.formData();
    const parsed = submitPaymentSchema.safeParse({
      action: form.get("action"),
      bill_id: form.get("bill_id"),
      amount: form.get("amount"),
      payment_method: form.get("payment_method"),
      transaction_id: form.get("transaction_id") || "",
      payment_date: form.get("payment_date"),
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid payment details." },
        { status: 400 }
      );
    }

    const proofEntry = form.get("payment_proof");
    const proofFile = proofEntry instanceof File ? proofEntry : null;
    if (!proofFile || proofFile.size <= 0) {
      return NextResponse.json(
        { error: "Payment screenshot is required." },
        { status: 400 }
      );
    }

    const admin = getSupabaseAdminClient();
    const { data: userData, error: userError } = await admin
      .from("users")
      .select("user_id, type, status")
      .eq("user_id", authUser.id)
      .maybeSingle();
    if (userError) throw new Error(userError.message);
    if (!userData || userData.type !== "resident" || userData.status !== "active") {
      return NextResponse.json({ error: "This account is not an active resident." }, { status: 403 });
    }

    await syncOverdueLateFees(admin);

    const { data: billData, error: billError } = await admin
      .from("maintenance_bills")
      .select(
        "bill_id, assignment_id, total_amount, status, flat_assignments!inner(resident_id, approval_status, ended_at)"
      )
      .eq("bill_id", parsed.data.bill_id)
      .maybeSingle();
    if (billError) throw new Error(billError.message);
    if (!billData) return NextResponse.json({ error: "Bill not found." }, { status: 404 });

    const rawBill = billData as unknown as {
      flat_assignments?:
        | { resident_id: string; approval_status: string; ended_at: string | null }
        | { resident_id: string; approval_status: string; ended_at: string | null }[];
    };
    const assignment = Array.isArray(rawBill.flat_assignments)
      ? rawBill.flat_assignments[0] ?? null
      : rawBill.flat_assignments ?? null;
    if (
      !assignment ||
      assignment.resident_id !== authUser.id ||
      assignment.approval_status !== "Approved" ||
      assignment.ended_at !== null
    ) {
      return NextResponse.json(
        { error: "You can only submit payment for your own approved bill." },
        { status: 403 }
      );
    }

    if (billData.status === "Paid") {
      return NextResponse.json({ error: "This bill is already fully paid." }, { status: 409 });
    }

    const { data: paymentsData, error: paymentsError } = await admin
      .from("payments")
      .select("payment_id, amount, status")
      .eq("bill_id", parsed.data.bill_id);
    if (paymentsError) throw new Error(paymentsError.message);

    const approvedPaid = (paymentsData ?? [])
      .filter((payment) => payment.status === "Approved")
      .reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
    const pendingExists = (paymentsData ?? []).some((payment) => payment.status === "Pending");
    if (pendingExists) {
      return NextResponse.json(
        { error: "A payment is already pending verification for this bill." },
        { status: 409 }
      );
    }
    const remaining = roundMoney(Math.max(0, Number(billData.total_amount) - approvedPaid));
    if (parsed.data.amount > remaining + 0.001) {
      return NextResponse.json(
        { error: "Payment amount exceeds the outstanding bill amount." },
        { status: 400 }
      );
    }
    if (parsed.data.payment_date > new Date().toISOString().slice(0, 10)) {
      return NextResponse.json({ error: "Payment date cannot be in the future." }, { status: 400 });
    }

    const upload = await uploadPaymentProof(admin, authUser.id, parsed.data.bill_id, proofFile);
    if (!upload.ok) {
      const status = /not configured/i.test(upload.error)
        ? 503
        : /Could not upload/i.test(upload.error)
          ? 500
          : 400;
      return NextResponse.json({ error: upload.error }, { status });
    }

    const { data: inserted, error: insertError } = await admin
      .from("payments")
      .insert({
        resident_id: authUser.id,
        bill_id: parsed.data.bill_id,
        amount: parsed.data.amount,
        payment_method: parsed.data.payment_method,
        transaction_id: parsed.data.transaction_id || null,
        payment_proof: upload.path,
        payment_proof_uploaded_at: new Date().toISOString(),
        payment_date: parsed.data.payment_date,
        status: "Pending",
      })
      .select("payment_id")
      .single();

    if (insertError) {
      // Never keep an orphaned upload when the payment row could not be saved.
      await removePaymentProof(admin, upload.path);
      const friendly =
        insertError.code === "23505"
          ? "A payment is already pending verification for this bill."
          : insertError.message || "Failed to submit payment.";
      return NextResponse.json({ error: friendly }, { status: insertError.code === "23505" ? 409 : 400 });
    }

    return NextResponse.json({
      ok: true,
      message: "Payment details and screenshot submitted for verification.",
      payment_id: Number(inserted.payment_id),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to submit payment." },
      { status: 500 }
    );
  }
}
