import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { recordSuperAdminAction } from '@/lib/super-admin/database';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { syncOverdueLateFees } from '@/lib/billing/interest';

const reviewSchema = z.object({
  payment_id: z.coerce.number().int().positive(),
  action: z.enum(['approve', 'reject']),
  rejection_reason: z.string().trim().max(500).optional().or(z.literal('')),
});

interface PaymentRow {
  payment_id: number | string;
  resident_id: string;
  bill_id: number | string;
  amount: number | string;
  payment_method: string;
  transaction_id: string | null;
  payment_proof: string | null;
  payment_date: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  verified_by: string | null;
  verified_at: string | null;
  rejection_reason: string | null;
  submitted_at: string;
}

interface BillRow {
  bill_id: number | string;
  flat_id: number | string;
  assignment_id: number | string;
  billing_month: number;
  billing_year: number;
  total_amount: number | string;
  due_date: string;
  status: string;
}

interface FlatRow {
  flat_id: number | string;
  wing: string;
  room_no: string;
}

interface AssignmentRow {
  assignment_id: number | string;
  resident_id: string;
}

interface UserRow {
  user_id: string;
  name: string | null;
  email: string;
  phone: string | null;
}

export async function GET() {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const admin = getSupabaseAdminClient();
    await syncOverdueLateFees(admin);
    const [paymentsRes, billsRes, flatsRes, assignmentsRes, usersRes] = await Promise.all([
      admin
        .from('payments')
        .select(
          'payment_id, resident_id, bill_id, amount, payment_method, transaction_id, payment_proof, payment_date, status, verified_by, verified_at, rejection_reason, submitted_at'
        )
        .order('submitted_at', { ascending: false }),
      admin
        .from('maintenance_bills')
        .select(
          'bill_id, flat_id, assignment_id, billing_month, billing_year, total_amount, due_date, status'
        ),
      admin.from('flats').select('flat_id, wing, room_no'),
      admin.from('flat_assignments').select('assignment_id, resident_id'),
      admin.from('users').select('user_id, name, email, phone'),
    ]);

    for (const res of [paymentsRes, billsRes, flatsRes, assignmentsRes, usersRes]) {
      if (res.error) throw new Error(res.error.message);
    }

    const bills = new Map(
      ((billsRes.data ?? []) as BillRow[]).map((b) => [String(b.bill_id), b])
    );
    const flats = new Map(
      ((flatsRes.data ?? []) as FlatRow[]).map((f) => [String(f.flat_id), f])
    );
    const assignments = new Map(
      ((assignmentsRes.data ?? []) as AssignmentRow[]).map((a) => [String(a.assignment_id), a])
    );
    const users = new Map(
      ((usersRes.data ?? []) as UserRow[]).map((u) => [u.user_id, u])
    );

    const payments = ((paymentsRes.data ?? []) as PaymentRow[]).map((p) => {
      const bill = bills.get(String(p.bill_id));
      const flat = bill ? flats.get(String(bill.flat_id)) : undefined;
      const assignment = bill ? assignments.get(String(bill.assignment_id)) : undefined;
      const resident = users.get(p.resident_id) ?? (assignment ? users.get(assignment.resident_id) : undefined);
      return {
        payment_id: Number(p.payment_id),
        resident_id: p.resident_id,
        resident_name: resident?.name || resident?.email || 'Resident',
        resident_email: resident?.email ?? '',
        resident_phone: resident?.phone ?? '',
        bill_id: Number(p.bill_id),
        bill_period: bill
          ? `${String(bill.billing_month).padStart(2, '0')}/${bill.billing_year}`
          : `Bill #${p.bill_id}`,
        flat_label: flat ? `${flat.wing}-${flat.room_no}` : `Flat #${bill?.flat_id ?? ''}`,
        bill_total: bill ? Number(bill.total_amount) : 0,
        bill_due_date: bill?.due_date ?? null,
        bill_status: bill?.status ?? null,
        amount: Number(p.amount),
        payment_method: p.payment_method,
        transaction_id: p.transaction_id,
        payment_proof: p.payment_proof,
        payment_date: p.payment_date,
        status: p.status,
        verified_by: p.verified_by,
        verified_by_name: p.verified_by
          ? users.get(p.verified_by)?.name || users.get(p.verified_by)?.email || 'Admin'
          : null,
        verified_at: p.verified_at,
        rejection_reason: p.rejection_reason,
        submitted_at: p.submitted_at,
      };
    });

    return NextResponse.json({ payments }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load payments.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const parsed = reviewSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid payment review.' },
        { status: 400 }
      );
    }

    const reason = parsed.data.rejection_reason?.trim() ?? '';
    if (parsed.data.action === 'reject' && !reason) {
      return NextResponse.json(
        { error: 'A rejection reason is mandatory when rejecting a payment.' },
        { status: 400 }
      );
    }

    const admin = getSupabaseAdminClient();
    await syncOverdueLateFees(admin);
    const { data, error } = await admin.rpc('review_payment', {
      p_payment_id: parsed.data.payment_id,
      p_action: parsed.data.action === 'approve' ? 'Approved' : 'Rejected',
      p_reviewer_id: session.userId,
      p_reason: parsed.data.action === 'reject' ? reason : null,
    });

    if (error) {
      const code = error.code;
      if (code === 'P0002') {
        return NextResponse.json(
          { error: 'Payment not found or already reviewed.' },
          { status: 409 }
        );
      }
      if (code === '23514' || code === '42501' || code === '22023') {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      throw new Error(error.message);
    }

    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      parsed.data.action === 'approve' ? 'PAYMENT_APPROVED' : 'PAYMENT_REJECTED',
      parsed.data.payment_id,
      reason ? { reason } : {}
    );

    return NextResponse.json({
      ok: true,
      payment: data,
      message:
        parsed.data.action === 'approve'
          ? 'Payment approved. Any fully covered bill is now marked Paid.'
          : 'Payment rejected. The resident can submit a new payment.',
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to review payment.' },
      { status: 500 }
    );
  }
}
