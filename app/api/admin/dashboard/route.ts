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

    const [{ count: totalFlats }, { data: payments, error: payError }] = await Promise.all([
      supabase.from('rooms').select('*', { count: 'exact', head: true }),
      supabase
        .from('maintenance_payments')
        .select(
          'id, room_id, billing_year, billing_month, due_date, maintenance_amount_paise, late_penalty_paise, paid_amount_paise, status, paid_at, rooms(wing, room_number), users:resident_user_id(name)'
        )
        .order('billing_year', { ascending: false })
        .order('billing_month', { ascending: false })
        .limit(100),
    ]);

    if (payError) {
      return NextResponse.json({ error: payError.message }, { status: 500 });
    }

    const rows = payments || [];
    let totalCollectedPaise = 0;
    let totalBilledPaise = 0;
    let unpaidCount = 0;
    let unpaidAmountPaise = 0;

    for (const p of rows) {
      const billed = (p.maintenance_amount_paise || 0) + (p.late_penalty_paise || 0);
      totalBilledPaise += billed;
      if (p.status === 'PAID') {
        totalCollectedPaise += p.paid_amount_paise || billed;
      } else {
        unpaidCount += 1;
        unpaidAmountPaise += Math.max(0, billed - (p.paid_amount_paise || 0));
      }
    }

    return NextResponse.json({
      totalFlats: totalFlats ?? 0,
      totalCollectedPaise,
      totalBilledPaise,
      unpaidCount,
      unpaidAmountPaise,
      recentBills: rows.slice(0, 6),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load dashboard.' },
      { status: 500 }
    );
  }
}
