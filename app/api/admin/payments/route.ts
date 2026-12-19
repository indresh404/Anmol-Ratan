import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { getAdminSession } from '@/lib/admin/auth';
import { fetchAllPaginated } from '@/lib/admin/pagination';
import { syncOverdueLateFees } from '@/lib/billing/interest';

export async function GET() {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const supabase = getSupabaseAdminClient();
    await syncOverdueLateFees(supabase);
    const [
      { data: payRows, error: payErr },
      { data: billRows, error: billErr },
      { data: flatRows, error: flatErr },
      { data: userRows, error: userErr },
    ] = await Promise.all([
      fetchAllPaginated<{
        payment_id: number;
        resident_id: string;
        bill_id: number;
        amount: number;
        payment_method: string;
        transaction_id: string | null;
        payment_proof: string | null;
        payment_date: string;
        status: string;
        verified_by: string | null;
        verified_at: string | null;
        rejection_reason: string | null;
        submitted_at: string;
      }>((from, to) =>
        supabase
          .from('payments')
          .select(
            'payment_id, resident_id, bill_id, amount, payment_method, transaction_id, payment_proof, payment_date, status, verified_by, verified_at, rejection_reason, submitted_at'
          )
          .order('submitted_at', { ascending: false })
          .order('payment_id', { ascending: false })
          .range(from, to)
      ),
      fetchAllPaginated<{
        bill_id: number;
        flat_id: number;
        billing_month: number;
        billing_year: number;
        total_amount: number;
        status: string;
      }>((from, to) =>
        supabase
          .from('maintenance_bills')
          .select('bill_id, flat_id, billing_month, billing_year, total_amount, status')
          .order('bill_id', { ascending: true })
          .range(from, to)
      ),
      supabase.from('flats').select('flat_id, wing, room_no'),
      supabase.from('users').select('user_id, name'),
    ]);

    const firstErr = payErr || billErr || flatErr || userErr;
    if (firstErr) {
      return NextResponse.json({ error: firstErr.message }, { status: 500 });
    }

    const flatById = new Map<number, { wing: string; room_no: string }>();
    for (const f of flatRows || []) flatById.set(f.flat_id, f);

    const billById = new Map<
      number,
      { flat_id: number; billing_month: number; billing_year: number; total_amount: number }
    >();
    for (const b of billRows || []) billById.set(b.bill_id, b);

    const userById = new Map<string, string>();
    for (const u of userRows || []) userById.set(u.user_id, u.name || 'Resident');

    const payments = (payRows || []).map((p) => {
      const bill = billById.get(p.bill_id);
      const flat = bill ? flatById.get(bill.flat_id) : undefined;
      return {
        payment_id: p.payment_id,
        resident_id: p.resident_id,
        resident_name: userById.get(p.resident_id) || 'Resident',
        bill_id: p.bill_id,
        wing: flat?.wing || 'A',
        room_no: flat?.room_no || '—',
        billing_month: bill?.billing_month || null,
        billing_year: bill?.billing_year || null,
        amount_paise: Math.round(Number(p.amount || 0) * 100),
        payment_method: p.payment_method,
        transaction_id: p.transaction_id,
        payment_proof: p.payment_proof,
        payment_date: p.payment_date,
        status: String(p.status || 'pending').toUpperCase(),
        verified_by_name: p.verified_by ? userById.get(p.verified_by) || 'Admin' : null,
        verified_at: p.verified_at,
        rejection_reason: p.rejection_reason,
        submitted_at: p.submitted_at,
      };
    });

    return NextResponse.json({ payments }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load payments.' },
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
    const billId = Number(body?.billId);
    const amountRupees = Number(body?.amountRupees);
    const methodInput = String(body?.paymentMethod || '').trim().toUpperCase();
    const paymentMethod =
      methodInput === 'UPI'
        ? 'UPI'
        : methodInput === 'CASH'
          ? 'Cash'
          : methodInput === 'CHEQUE' || methodInput === 'BANK_TRANSFER' || methodInput === 'BANK TRANSFER'
            ? 'Bank Transfer'
            : '';
    const paymentDate = String(body?.paymentDate || new Date().toISOString().slice(0, 10));
    const transactionId = String(body?.transactionId || '').trim() || null;

    if (!billId || !Number.isFinite(amountRupees) || amountRupees <= 0 || !paymentMethod) {
      return NextResponse.json(
        { error: 'Valid bill, positive amount, and payment method are required.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdminClient();

    const { data: bill, error: billErr } = await supabase
      .from('maintenance_bills')
      .select('bill_id, flat_id, assignment_id')
      .eq('bill_id', billId)
      .maybeSingle();

    if (billErr || !bill) {
      return NextResponse.json({ error: 'Bill not found.' }, { status: 404 });
    }

    // Resolve resident_id from assignment or active flat assignment
    let residentId: string | null = null;
    if (bill.assignment_id) {
      const { data: assign } = await supabase
        .from('flat_assignments')
        .select('resident_id')
        .eq('assignment_id', bill.assignment_id)
        .maybeSingle();
      residentId = assign?.resident_id || null;
    }
    if (!residentId) {
      const { data: activeAssign } = await supabase
        .from('flat_assignments')
        .select('resident_id')
        .eq('flat_id', bill.flat_id)
        .is('ended_at', null)
        .limit(1)
        .maybeSingle();
      residentId = activeAssign?.resident_id || session.userId;
    }

    const { data: paymentId, error: rpcErr } = await supabase.rpc('admin_record_offline_payment', {
      p_bill_id: billId,
      p_resident_id: residentId,
      p_amount: amountRupees,
      p_payment_method: paymentMethod,
      p_payment_date: paymentDate,
      p_transaction_id: transactionId,
      p_admin_id: session.userId,
    });

    if (rpcErr) {
      return NextResponse.json({ error: rpcErr.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true, paymentId });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to record payment.' },
      { status: 500 }
    );
  }
}
