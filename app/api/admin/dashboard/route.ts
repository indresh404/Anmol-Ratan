import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { getAdminSession } from '@/lib/admin/auth';

export async function GET() {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const supabase = getSupabaseAdminClient();

    const [
      { count: totalFlats, error: flatsErr },
      { data: bills, error: billsErr },
      { data: payments, error: payErr },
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
        .limit(100),
      supabase.from('payments').select('payment_id, amount, status'),
      supabase
        .from('resident_registration_requests')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'Pending'),
    ]);

    const firstError = flatsErr || billsErr || payErr || reqErr;
    if (firstError) {
      return NextResponse.json({ error: firstError.message }, { status: 500 });
    }

    const billRows = bills || [];
    let totalBilledPaise = 0;
    let unpaidCount = 0;
    let unpaidAmountPaise = 0;

    for (const b of billRows) {
      const totalPaise = Math.round(Number(b.total_amount || 0) * 100);
      totalBilledPaise += totalPaise;
      const st = String(b.status || '').trim().toLowerCase();
      if (st !== 'paid' && st !== 'cancelled') {
        unpaidCount += 1;
        unpaidAmountPaise += totalPaise;
      }
    }

    const paymentRows = payments || [];
    let totalCollectedPaise = 0;
    let paymentsToVerifyCount = 0;

    for (const p of paymentRows) {
      const st = String(p.status || '').trim().toLowerCase();
      if (st === 'approved' || st === 'verified' || st === 'paid') {
        totalCollectedPaise += Math.round(Number(p.amount || 0) * 100);
      } else if (st === 'pending' || st === 'submitted') {
        paymentsToVerifyCount += 1;
      }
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
        recentBills: billRows.slice(0, 6),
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
