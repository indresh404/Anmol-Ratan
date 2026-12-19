import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { getAdminSession } from '@/lib/admin/auth';
import { fetchAllPaginated } from '@/lib/admin/pagination';
import { computeBillStatus, isVerifiedPaymentStatus } from '@/lib/admin/calculations';
import { defaultBillDueDate, syncOverdueLateFees } from '@/lib/billing/interest';

export async function GET() {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const supabase = getSupabaseAdminClient();

    await syncOverdueLateFees(supabase);

    const [
      { data: billsRows, error: billsErr },
      { data: itemsRows, error: itemsErr },
      { data: flatsRows, error: flatsErr },
      { data: assignRows, error: assignErr },
      { data: usersRows, error: usersErr },
      { data: paymentsRows, error: payErr },
      { data: chargesRows, error: chargesErr },
    ] = await Promise.all([
      fetchAllPaginated<{
        bill_id: number;
        flat_id: number;
        assignment_id: number | null;
        billing_month: number;
        billing_year: number;
        base_amount: number;
        late_fee: number;
        total_amount: number;
        due_date: string;
        status: string;
        generated_at: string;
      }>((from, to) =>
        supabase
          .from('maintenance_bills')
          .select(
            'bill_id, flat_id, assignment_id, billing_month, billing_year, base_amount, late_fee, total_amount, due_date, status, generated_at'
          )
          .order('billing_year', { ascending: false })
          .order('billing_month', { ascending: false })
          .order('bill_id', { ascending: true })
          .range(from, to)
      ),
      fetchAllPaginated<{
        item_id: number;
        bill_id: number;
        charge_id: number;
        charge_name: string;
        quantity: number;
        rate: number;
        amount: number;
      }>((from, to) =>
        supabase
          .from('bill_items')
          .select('item_id, bill_id, charge_id, charge_name, quantity, rate, amount')
          .order('item_id', { ascending: true })
          .range(from, to)
      ),
      supabase.from('flats').select('flat_id, wing, room_no, bhk'),
      supabase
        .from('flat_assignments')
        .select('assignment_id, resident_id, flat_id, approval_status, ended_at'),
      supabase.from('users').select('user_id, name'),
      fetchAllPaginated<{ payment_id: number; bill_id: number; amount: number; status: string }>(
        (from, to) =>
          supabase
            .from('payments')
            .select('payment_id, bill_id, amount, status')
            .order('payment_id', { ascending: true })
            .range(from, to)
      ),
      supabase
        .from('maintenance_charges')
        .select('charge_id, charge_name, charge_type, calculation_type, rate, is_active, effective_from, effective_until')
        .order('charge_id', { ascending: true }),
    ]);

    const firstErr =
      billsErr || itemsErr || flatsErr || assignErr || usersErr || payErr || chargesErr;
    if (firstErr) {
      return NextResponse.json({ error: firstErr.message }, { status: 500 });
    }

    const flatById = new Map<number, { wing: string; room_no: string; bhk: number }>();
    for (const f of flatsRows || []) {
      flatById.set(f.flat_id, f);
    }

    const userById = new Map<string, string>();
    for (const u of usersRows || []) {
      userById.set(u.user_id, u.name || 'Resident');
    }

    const residentByAssignment = new Map<number, string>();
    const residentByFlat = new Map<number, string>();
    for (const a of assignRows || []) {
      const name = userById.get(a.resident_id) || 'Resident';
      residentByAssignment.set(a.assignment_id, name);
      if (!a.ended_at && String(a.approval_status || '').toLowerCase() === 'approved') {
        residentByFlat.set(a.flat_id, name);
      }
    }

    const itemsByBill = new Map<number, typeof itemsRows>();
    for (const it of itemsRows || []) {
      const list = itemsByBill.get(it.bill_id) || [];
      list.push(it);
      itemsByBill.set(it.bill_id, list);
    }

    const paidByBillPaise = new Map<number, number>();
    for (const p of paymentsRows || []) {
      if (isVerifiedPaymentStatus(p.status)) {
        paidByBillPaise.set(
          p.bill_id,
          (paidByBillPaise.get(p.bill_id) || 0) + Math.round(Number(p.amount || 0) * 100)
        );
      }
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const bills = (billsRows || []).map((b) => {
      const flat = flatById.get(b.flat_id);
      const residentName =
        (b.assignment_id ? residentByAssignment.get(b.assignment_id) : undefined) ||
        residentByFlat.get(b.flat_id) ||
        'Unassigned';
      const items = (itemsByBill.get(b.bill_id) || []).map((it) => ({
        label: it.charge_name,
        amountPaise: Math.round(Number(it.amount || 0) * 100),
      }));

      const totalPaise = Math.round(Number(b.total_amount || 0) * 100);
      const paidPaise = paidByBillPaise.get(b.bill_id) || 0;
      const { status, remainingPaise } = computeBillStatus({
        dbStatus: b.status,
        totalPaise,
        paidPaise,
        dueDate: String(b.due_date || ''),
        today: todayStr,
      });

      return {
        bill_id: b.bill_id,
        flat_id: b.flat_id,
        wing: flat?.wing || 'A',
        room_no: flat?.room_no || '—',
        residentName,
        billing_month: b.billing_month,
        billing_year: b.billing_year,
        due_date: b.due_date,
        generated_at: b.generated_at,
        base_amount_paise: Math.round(Number(b.base_amount || 0) * 100),
        late_fee_paise: Math.round(Number(b.late_fee || 0) * 100),
        total_amount_paise: totalPaise,
        paid_amount_paise: paidPaise,
        remaining_amount_paise: remainingPaise,
        status,
        items,
      };
    });

    return NextResponse.json(
      { bills, charges: chargesRows || [] },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load bills.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const billingYear = Number(body?.billingYear);
    const billingMonth = Number(body?.billingMonth);
    const wing = String(body?.wing || 'ALL');

    if (
      !Number.isInteger(billingYear) ||
      billingYear < 2000 ||
      billingYear > 2200 ||
      !Number.isInteger(billingMonth) ||
      billingMonth < 1 ||
      billingMonth > 12
    ) {
      return NextResponse.json(
        { error: 'A valid billing month and year are required.' },
        { status: 400 }
      );
    }

    const requestedDueDate = String(body?.dueDate || '').trim();
    const dueDate =
      /^\d{4}-\d{2}-\d{2}$/.test(requestedDueDate)
        ? requestedDueDate
        : defaultBillDueDate(billingYear, billingMonth);

    const supabase = getSupabaseAdminClient();

    let flatQuery = supabase.from('flats').select('flat_id, wing, room_no, bhk');
    if (wing === 'A' || wing === 'B' || wing === 'C') {
      flatQuery = flatQuery.eq('wing', wing);
    }

    const [
      { data: flats, error: flatErr },
      { data: activeAssigns },
      { data: existingBills },
    ] = await Promise.all([
      flatQuery,
      supabase
        .from('flat_assignments')
        .select('assignment_id, flat_id, approval_status, ended_at')
        .is('ended_at', null),
      supabase
        .from('maintenance_bills')
        .select('flat_id')
        .eq('billing_year', billingYear)
        .eq('billing_month', billingMonth),
    ]);

    if (flatErr) {
      return NextResponse.json({ error: flatErr.message }, { status: 500 });
    }

    const existingFlatIds = new Set((existingBills || []).map((b) => b.flat_id));
    const assignByFlat = new Map<number, number>();
    for (const a of activeAssigns || []) {
      if (String(a.approval_status || '').toLowerCase() === 'approved') {
        assignByFlat.set(a.flat_id, a.assignment_id);
      }
    }

    const rows = (flats || [])
      .filter((f) => !existingFlatIds.has(f.flat_id) && assignByFlat.has(f.flat_id))
      .map((f) => {
        const baseRupees = f.bhk === 1 ? 1800 : 2000;
        return {
          flat_id: f.flat_id,
          assignment_id: assignByFlat.get(f.flat_id) as number,
          billing_month: billingMonth,
          billing_year: billingYear,
          base_amount: baseRupees,
          late_fee: 0,
          total_amount: baseRupees,
          due_date: dueDate,
          status: 'Pending',
        };
      });

    if (rows.length === 0) {
      return NextResponse.json({ inserted: 0 });
    }

    const { error: insertErr } = await supabase.from('maintenance_bills').insert(rows);
    if (insertErr) {
      return NextResponse.json({ error: insertErr.message }, { status: 500 });
    }

    return NextResponse.json({ inserted: rows.length });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to generate bills.' },
      { status: 500 }
    );
  }
}
