import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { recordSuperAdminAction } from '@/lib/super-admin/database';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

const generateSchema = z.object({
  billing_year: z.coerce.number().int().min(2000).max(2200),
  billing_month: z.coerce.number().int().min(1).max(12),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid due date.'),
});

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
  charge_id: number | string;
  charge_name: string;
  quantity: number | string;
  rate: number | string;
  amount: number | string;
}

interface FlatRow {
  flat_id: number | string;
  wing: string;
  room_no: string;
  bhk: number;
}

interface AssignmentRow {
  assignment_id: number | string;
  resident_id: string;
  flat_id: number | string;
  approval_status: string;
}

interface UserRow {
  user_id: string;
  name: string | null;
  email: string;
}

interface PaymentRow {
  payment_id: number | string;
  bill_id: number | string;
  amount: number | string;
  status: string;
}

export async function GET() {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const admin = getSupabaseAdminClient();
    const today = new Date().toISOString().slice(0, 10);

    const overdueRes = await admin
      .from('maintenance_bills')
      .update({ status: 'Overdue' })
      .eq('status', 'Pending')
      .lt('due_date', today);
    if (overdueRes.error) throw new Error(overdueRes.error.message);

    const [billsRes, itemsRes, flatsRes, assignmentsRes, usersRes, paymentsRes] =
      await Promise.all([
        admin
          .from('maintenance_bills')
          .select(
            'bill_id, flat_id, assignment_id, billing_month, billing_year, base_amount, late_fee, total_amount, due_date, status, generated_at'
          )
          .order('billing_year', { ascending: false })
          .order('billing_month', { ascending: false })
          .order('flat_id', { ascending: true }),
        admin
          .from('bill_items')
          .select('item_id, bill_id, charge_id, charge_name, quantity, rate, amount')
          .order('item_id', { ascending: true }),
        admin.from('flats').select('flat_id, wing, room_no, bhk'),
        admin
          .from('flat_assignments')
          .select('assignment_id, resident_id, flat_id, approval_status'),
        admin.from('users').select('user_id, name, email'),
        admin.from('payments').select('payment_id, bill_id, amount, status'),
      ]);

    for (const res of [billsRes, itemsRes, flatsRes, assignmentsRes, usersRes, paymentsRes]) {
      if (res.error) throw new Error(res.error.message);
    }

    const flats = new Map(
      ((flatsRes.data ?? []) as FlatRow[]).map((f) => [String(f.flat_id), f])
    );
    const assignments = new Map(
      ((assignmentsRes.data ?? []) as AssignmentRow[]).map((a) => [String(a.assignment_id), a])
    );
    const users = new Map(
      ((usersRes.data ?? []) as UserRow[]).map((u) => [u.user_id, u.name || u.email])
    );
    const itemsByBill = new Map<string, ItemRow[]>();
    for (const item of (itemsRes.data ?? []) as ItemRow[]) {
      const key = String(item.bill_id);
      const list = itemsByBill.get(key) ?? [];
      list.push(item);
      itemsByBill.set(key, list);
    }
    const paidByBill = new Map<string, number>();
    for (const p of (paymentsRes.data ?? []) as PaymentRow[]) {
      if (p.status !== 'Approved') continue;
      const key = String(p.bill_id);
      paidByBill.set(key, (paidByBill.get(key) ?? 0) + Number(p.amount || 0));
    }

    const bills = ((billsRes.data ?? []) as BillRow[]).map((b) => {
      const flat = flats.get(String(b.flat_id));
      const assignment = assignments.get(String(b.assignment_id));
      return {
        bill_id: Number(b.bill_id),
        flat_id: Number(b.flat_id),
        flat_label: flat ? `${flat.wing}-${flat.room_no}` : `Flat #${b.flat_id}`,
        bhk: flat?.bhk ?? null,
        resident_id: assignment?.resident_id ?? null,
        resident_name: assignment ? users.get(assignment.resident_id) ?? 'Resident' : 'Resident',
        assignment_id: Number(b.assignment_id),
        billing_month: b.billing_month,
        billing_year: b.billing_year,
        base_amount: Number(b.base_amount),
        late_fee: Number(b.late_fee),
        total_amount: Number(b.total_amount),
        paid_amount: paidByBill.get(String(b.bill_id)) ?? 0,
        due_date: b.due_date,
        status: b.status,
        generated_at: b.generated_at,
        items: (itemsByBill.get(String(b.bill_id)) ?? []).map((i) => ({
          item_id: Number(i.item_id),
          charge_id: Number(i.charge_id),
          charge_name: i.charge_name,
          quantity: Number(i.quantity),
          rate: Number(i.rate),
          amount: Number(i.amount),
        })),
      };
    });

    return NextResponse.json({ bills }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load bills.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const parsed = generateSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Enter a valid billing period.' },
        { status: 400 }
      );
    }

    const admin = getSupabaseAdminClient();
    const { data, error } = await admin.rpc('generate_monthly_bills', {
      p_billing_year: parsed.data.billing_year,
      p_billing_month: parsed.data.billing_month,
      p_due_date: parsed.data.due_date,
    });
    if (error) throw new Error(error.message);

    const generated = Number(data ?? 0);
    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      'BILLS_GENERATED',
      `${parsed.data.billing_year}-${String(parsed.data.billing_month).padStart(2, '0')}`,
      {
        billingYear: parsed.data.billing_year,
        billingMonth: parsed.data.billing_month,
        dueDate: parsed.data.due_date,
        generated,
      }
    );

    return NextResponse.json({
      ok: true,
      generated,
      message:
        generated > 0
          ? `${generated} bill${generated === 1 ? '' : 's'} generated.`
          : 'No new bills were generated. Eligible flats may already be billed for this month.',
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to generate bills.' },
      { status: 500 }
    );
  }
}
