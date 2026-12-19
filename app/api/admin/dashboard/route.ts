import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { getAdminSession } from '@/lib/admin/auth';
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
      { count: totalFlats, error: flatsErr },
      { data: recentBills, error: recentErr },
      { count: pendingRequestsCount, error: reqErr },
    ] = await Promise.all([
      supabase.from('flats').select('*', { count: 'exact', head: true }),
      supabase
        .from('maintenance_bills')
        .select(
          'bill_id, flat_id, billing_month, billing_year, base_amount, late_fee, total_amount, due_date, status, generated_at, flats(wing, room_no)'
        )
        .order('billing_year', { ascending: false })
        .order('billing_month', { ascending: false })
        .limit(6),
      supabase
        .from('resident_details')
        .select('*', { count: 'exact', head: true })
        .eq('registration_status', 'Pending'),
    ]);

    const firstError = flatsErr || recentErr || reqErr;
    if (firstError) {
      return NextResponse.json({ error: firstError.message }, { status: 500 });
    }

    // Paginate all payments in chunks of 1000 and group verified payments by bill_id
    const paidByBillPaise = new Map<number, number>();
    let totalCollectedPaise = 0;
    let paymentsToVerifyCount = 0;
    const pageSize = 1000;
    let payFrom = 0;

    while (true) {
      const { data: payPage, error: payErr } = await supabase
        .from('payments')
        .select('payment_id, bill_id, amount, status')
        .order('payment_id', { ascending: true })
        .range(payFrom, payFrom + pageSize - 1);

      if (payErr) {
        return NextResponse.json({ error: payErr.message }, { status: 500 });
      }

      const payRows = payPage || [];
      for (const p of payRows) {
        const st = String(p.status || '').trim().toLowerCase();
        if (st === 'approved' || st === 'verified' || st === 'paid') {
          const amtPaise = Math.round(Number(p.amount || 0) * 100);
          totalCollectedPaise += amtPaise;
          if (p.bill_id) {
            paidByBillPaise.set(p.bill_id, (paidByBillPaise.get(p.bill_id) || 0) + amtPaise);
          }
        } else if (st === 'pending' || st === 'submitted') {
          paymentsToVerifyCount += 1;
        }
      }

      if (payRows.length < pageSize) break;
      payFrom += pageSize;
    }

    // Paginate all maintenance_bills in chunks of 1000 to avoid PostgREST row limits
    let totalBilledPaise = 0;
    let unpaidCount = 0;
    let unpaidAmountPaise = 0;
    let from = 0;

    while (true) {
      const { data: billPage, error: pageErr } = await supabase
        .from('maintenance_bills')
        .select('bill_id, total_amount, status')
        .order('bill_id', { ascending: true })
        .range(from, from + pageSize - 1);

      if (pageErr) {
        return NextResponse.json({ error: pageErr.message }, { status: 500 });
      }

      const rows = billPage || [];
      for (const b of rows) {
        const totalPaise = Math.round(Number(b.total_amount || 0) * 100);
        const st = String(b.status || '').trim().toLowerCase();
        if (st !== 'cancelled') {
          totalBilledPaise += totalPaise;
        }
        if (st !== 'paid' && st !== 'cancelled') {
          const paidPaise = paidByBillPaise.get(b.bill_id) || 0;
          const remaining = Math.max(0, totalPaise - paidPaise);
          if (remaining > 0) {
            unpaidCount += 1;
            unpaidAmountPaise += remaining;
          }
        }
      }

      if (rows.length < pageSize) break;
      from += pageSize;
    }

    return NextResponse.json(
      {
        totalFlats: totalFlats ?? 0,
        totalCollectedPaise,
        totalBilledPaise,
        unpaidCount,
        unpaidAmountPaise,
        paymentsToVerifyCount,
        pendingRequestsCount: pendingRequestsCount ?? 0,
        recentBills: recentBills || [],
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load dashboard.' },
      { status: 500 }
    );
  }
}
