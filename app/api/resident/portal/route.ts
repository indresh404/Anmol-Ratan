import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { verifySupabaseAccessToken } from '@/lib/supabase/server';

interface FlatRow {
  flat_id: number | string;
  wing: string;
  room_no: string;
  bhk: number;
}

interface AssignmentRow {
  assignment_id: number | string;
  flat_id: number | string;
  approval_status: 'Pending' | 'Approved' | 'Rejected';
  created_at: string;
  flats: FlatRow | FlatRow[] | null;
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
  status: 'Pending' | 'Paid' | 'Overdue';
  generated_at: string;
}

interface ItemRow {
  item_id: number | string;
  bill_id: number | string;
  charge_name: string;
  quantity: number | string;
  rate: number | string;
  amount: number | string;
}

interface PaymentRow {
  payment_id: number | string;
  bill_id: number | string;
  amount: number | string;
  payment_method: 'UPI' | 'Bank Transfer' | 'Cash';
  transaction_id: string | null;
  payment_proof: string | null;
  payment_date: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  verified_at: string | null;
  rejection_reason: string | null;
  submitted_at: string;
}

const submitPaymentSchema = z.object({
  action: z.literal('submit_payment'),
  bill_id: z.coerce.number().int().positive('Select a valid bill.'),
  amount: z.coerce.number().positive('Enter a payment amount greater than 0.'),
  payment_method: z.enum(['UPI', 'Bank Transfer', 'Cash']),
  transaction_id: z.string().trim().max(120).optional().or(z.literal('')),
  payment_proof: z.string().trim().max(500).optional().or(z.literal('')),
  payment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid payment date.'),
});

function extractBearerToken(req: NextRequest): string | null {
  const auth = req.headers.get('authorization');
  if (!auth?.startsWith('Bearer ')) return null;
  return auth.slice(7).trim();
}

async function getResidentFromRequest(req: NextRequest) {
  const token = extractBearerToken(req);
  if (!token) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };

  const authUser = await verifySupabaseAccessToken(token);
  if (!authUser) {
    return { error: NextResponse.json({ error: 'Invalid or expired session.' }, { status: 401 }) };
  }

  const admin = getSupabaseAdminClient();
  const { data: user, error } = await admin
    .from('users')
    .select('user_id, name, email, phone, type, status')
    .eq('user_id', authUser.id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!user || user.type !== 'resident' || user.status !== 'active') {
    return {
      error: NextResponse.json({ error: 'This account is not an active resident.' }, { status: 403 }),
    };
  }

  return { admin, user };
}

function flattenFlat(row: AssignmentRow): FlatRow | null {
  return Array.isArray(row.flats) ? row.flats[0] ?? null : row.flats;
}

export async function GET(req: NextRequest) {
  try {
    const auth = await getResidentFromRequest(req);
    if (auth.error) return auth.error;
    const { admin, user } = auth;

    const [detailsRes, assignmentRes, pendingRes] = await Promise.all([
      admin
        .from('resident_details')
        .select('occupancy_type, two_wheeler_count, four_wheeler_count')
        .eq('resident_id', user.user_id)
        .maybeSingle(),
      admin
        .from('flat_assignments')
        .select(
          'assignment_id, flat_id, approval_status, created_at, flats(flat_id, wing, room_no, bhk)'
        )
        .eq('resident_id', user.user_id)
        .eq('approval_status', 'Approved')
        .is('ended_at', null)
        .maybeSingle(),
      admin
        .from('flat_assignments')
        .select(
          'assignment_id, flat_id, approval_status, created_at, flats(flat_id, wing, room_no, bhk)'
        )
        .eq('resident_id', user.user_id)
        .eq('approval_status', 'Pending')
        .is('ended_at', null)
        .maybeSingle(),
    ]);

    for (const res of [detailsRes, assignmentRes, pendingRes]) {
      if (res.error) throw new Error(res.error.message);
    }

    const details = detailsRes.data;
    const assignment = (assignmentRes.data as AssignmentRow | null) ?? null;
    const pendingAssignment = (pendingRes.data as AssignmentRow | null) ?? null;
    const profile = {
      user_id: user.user_id,
      name: user.name || '',
      email: user.email || '',
      phone: user.phone || '',
      occupancy_type: details?.occupancy_type ?? null,
      two_wheeler_count: details?.two_wheeler_count ?? 0,
      four_wheeler_count: details?.four_wheeler_count ?? 0,
      profile_completed: Boolean(details),
    };

    if (!assignment) {
      const pendingFlat = pendingAssignment ? flattenFlat(pendingAssignment) : null;
      return NextResponse.json(
        {
          profile,
          approved: false,
          assignment: null,
          pendingAssignment: pendingAssignment
            ? {
                assignment_id: Number(pendingAssignment.assignment_id),
                status: pendingAssignment.approval_status,
                flat: pendingFlat
                  ? {
                      flat_id: Number(pendingFlat.flat_id),
                      wing: pendingFlat.wing,
                      room_no: pendingFlat.room_no,
                      bhk: pendingFlat.bhk,
                    }
                  : null,
              }
            : null,
          bills: [],
          payments: [],
          summary: {
            totalBills: 0,
            outstandingBills: 0,
            totalOutstanding: 0,
            totalPaid: 0,
            pendingVerificationCount: 0,
            pendingVerificationAmount: 0,
          },
          today: new Date().toISOString().slice(0, 10),
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const flat = flattenFlat(assignment);
    const [billsRes, paymentsRes] = await Promise.all([
      admin
        .from('maintenance_bills')
        .select(
          'bill_id, flat_id, assignment_id, billing_month, billing_year, base_amount, late_fee, total_amount, due_date, status, generated_at'
        )
        .eq('assignment_id', assignment.assignment_id)
        .order('billing_year', { ascending: false })
        .order('billing_month', { ascending: false }),
      admin
        .from('payments')
        .select(
          'payment_id, bill_id, amount, payment_method, transaction_id, payment_proof, payment_date, status, verified_at, rejection_reason, submitted_at'
        )
        .eq('resident_id', user.user_id)
        .order('submitted_at', { ascending: false }),
    ]);

    if (billsRes.error) throw new Error(billsRes.error.message);
    if (paymentsRes.error) throw new Error(paymentsRes.error.message);

    const billRows = (billsRes.data ?? []) as BillRow[];
    const paymentRows = (paymentsRes.data ?? []) as PaymentRow[];
    const billIds = billRows.map((b) => b.bill_id);
    let itemRows: ItemRow[] = [];

    if (billIds.length > 0) {
      const itemsRes = await admin
        .from('bill_items')
        .select('item_id, bill_id, charge_name, quantity, rate, amount')
        .in('bill_id', billIds)
        .order('item_id', { ascending: true });
      if (itemsRes.error) throw new Error(itemsRes.error.message);
      itemRows = (itemsRes.data ?? []) as ItemRow[];
    }

    const today = new Date().toISOString().slice(0, 10);
    const itemsByBill = new Map<string, ItemRow[]>();
    for (const item of itemRows) {
      const key = String(item.bill_id);
      itemsByBill.set(key, [...(itemsByBill.get(key) ?? []), item]);
    }

    const paymentsByBill = new Map<string, PaymentRow[]>();
    for (const payment of paymentRows) {
      const key = String(payment.bill_id);
      paymentsByBill.set(key, [...(paymentsByBill.get(key) ?? []), payment]);
    }

    const bills = billRows.map((bill) => {
      const key = String(bill.bill_id);
      const billPayments = paymentsByBill.get(key) ?? [];
      const paidAmount = billPayments
        .filter((p) => p.status === 'Approved')
        .reduce((sum, p) => sum + Number(p.amount || 0), 0);
      const pendingPayment = billPayments.find((p) => p.status === 'Pending') ?? null;
      const totalAmount = Number(bill.total_amount);
      const outstandingAmount = Math.max(0, Math.round((totalAmount - paidAmount) * 100) / 100);
      const isPaid = bill.status === 'Paid' || outstandingAmount <= 0;
      const displayStatus = isPaid
        ? 'Paid'
        : pendingPayment
          ? 'Pending Verification'
          : bill.status === 'Overdue' || bill.due_date < today
            ? 'Overdue'
            : 'Due';

      return {
        bill_id: Number(bill.bill_id),
        billing_month: bill.billing_month,
        billing_year: bill.billing_year,
        period_label: new Date(bill.billing_year, bill.billing_month - 1, 1).toLocaleString(
          'en-IN',
          { month: 'long', year: 'numeric' }
        ),
        base_amount: Number(bill.base_amount),
        late_fee: Number(bill.late_fee),
        total_amount: totalAmount,
        paid_amount: paidAmount,
        outstanding_amount: outstandingAmount,
        due_date: bill.due_date,
        db_status: bill.status,
        display_status: displayStatus,
        generated_at: bill.generated_at,
        items: (itemsByBill.get(key) ?? []).map((item) => ({
          item_id: Number(item.item_id),
          charge_name: item.charge_name,
          quantity: Number(item.quantity),
          rate: Number(item.rate),
          amount: Number(item.amount),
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

    const payments = paymentRows.map((payment) => ({
      payment_id: Number(payment.payment_id),
      bill_id: Number(payment.bill_id),
      amount: Number(payment.amount),
      payment_method: payment.payment_method,
      transaction_id: payment.transaction_id,
      payment_proof: payment.payment_proof,
      payment_date: payment.payment_date,
      status: payment.status,
      verified_at: payment.verified_at,
      rejection_reason: payment.rejection_reason,
      submitted_at: payment.submitted_at,
    }));

    const outstandingBills = bills.filter((b) => b.outstanding_amount > 0);
    const summary = {
      totalBills: bills.length,
      outstandingBills: outstandingBills.length,
      totalOutstanding: outstandingBills.reduce((sum, b) => sum + b.outstanding_amount, 0),
      totalPaid: payments
        .filter((p) => p.status === 'Approved')
        .reduce((sum, p) => sum + p.amount, 0),
      pendingVerificationCount: payments.filter((p) => p.status === 'Pending').length,
      pendingVerificationAmount: payments
        .filter((p) => p.status === 'Pending')
        .reduce((sum, p) => sum + p.amount, 0),
    };

    return NextResponse.json(
      {
        profile,
        approved: true,
        assignment: {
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
        },
        pendingAssignment: null,
        bills,
        payments,
        summary,
        today,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load resident portal.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getResidentFromRequest(req);
    if (auth.error) return auth.error;
    const { admin, user } = auth;

    const parsed = submitPaymentSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid payment details.' },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (data.payment_method !== 'Cash' && !data.transaction_id) {
      return NextResponse.json(
        { error: 'Transaction / reference ID is required for UPI and Bank Transfer payments.' },
        { status: 400 }
      );
    }
    if (data.payment_date > new Date().toISOString().slice(0, 10)) {
      return NextResponse.json({ error: 'Payment date cannot be in the future.' }, { status: 400 });
    }

    const { data: bill, error: billError } = await admin
      .from('maintenance_bills')
      .select('bill_id, assignment_id, total_amount, status')
      .eq('bill_id', data.bill_id)
      .maybeSingle();
    if (billError) throw new Error(billError.message);
    if (!bill) return NextResponse.json({ error: 'Bill not found.' }, { status: 404 });

    const { data: assignment, error: assignmentError } = await admin
      .from('flat_assignments')
      .select('assignment_id')
      .eq('assignment_id', bill.assignment_id)
      .eq('resident_id', user.user_id)
      .eq('approval_status', 'Approved')
      .maybeSingle();
    if (assignmentError) throw new Error(assignmentError.message);
    if (!assignment) {
      return NextResponse.json(
        { error: 'You can only submit payment for your own approved bill.' },
        { status: 403 }
      );
    }

    if (bill.status === 'Paid') {
      return NextResponse.json({ error: 'This bill is already fully paid.' }, { status: 409 });
    }

    const { data: billPayments, error: paymentsError } = await admin
      .from('payments')
      .select('amount, status')
      .eq('bill_id', data.bill_id);
    if (paymentsError) throw new Error(paymentsError.message);

    const paid = (billPayments ?? [])
      .filter((p) => p.status === 'Approved')
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const outstanding = Math.max(0, Number(bill.total_amount) - paid);

    if ((billPayments ?? []).some((p) => p.status === 'Pending')) {
      return NextResponse.json(
        { error: 'This bill already has a payment awaiting verification.' },
        { status: 409 }
      );
    }
    if (data.amount > outstanding + 0.001) {
      return NextResponse.json(
        { error: `Payment amount cannot exceed the outstanding amount of ₹${outstanding.toFixed(2)}.` },
        { status: 400 }
      );
    }

    const { data: inserted, error: insertError } = await admin
      .from('payments')
      .insert({
        resident_id: user.user_id,
        bill_id: data.bill_id,
        amount: data.amount,
        payment_method: data.payment_method,
        transaction_id: data.transaction_id || null,
        payment_proof: data.payment_proof || null,
        payment_date: data.payment_date,
        status: 'Pending',
      })
      .select(
        'payment_id, bill_id, amount, payment_method, transaction_id, payment_date, status, submitted_at'
      )
      .single();

    if (insertError) {
      if (insertError.code === '23505') {
        return NextResponse.json(
          { error: 'This bill already has a pending payment submission.' },
          { status: 409 }
        );
      }
      if (['23514', '23503', '42501'].includes(insertError.code ?? '')) {
        return NextResponse.json({ error: insertError.message }, { status: 400 });
      }
      throw new Error(insertError.message);
    }

    return NextResponse.json(
      {
        ok: true,
        payment: inserted,
        message: 'Payment details submitted. The Super Admin will verify them shortly.',
      },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to submit payment.' },
      { status: 500 }
    );
  }
}
