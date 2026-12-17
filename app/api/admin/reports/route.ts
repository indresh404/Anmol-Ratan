import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { getAdminSession } from '@/lib/admin/auth';
import { fetchAllPaginated } from '@/lib/admin/pagination';

export async function GET() {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const supabase = getSupabaseAdminClient();
    const [
      { data: bills, error: billsErr },
      { data: payments, error: payErr },
      { data: flats, error: flatsErr },
      { data: expenses },
    ] = await Promise.all([
      fetchAllPaginated<{ bill_id: number; flat_id: number; total_amount: number; status: string }>(
        (from, to) =>
          supabase
            .from('maintenance_bills')
            .select('bill_id, flat_id, total_amount, status')
            .order('bill_id', { ascending: true })
            .range(from, to)
      ),
      fetchAllPaginated<{ bill_id: number; amount: number; status: string }>((from, to) =>
        supabase
          .from('payments')
          .select('bill_id, amount, status')
          .order('payment_id', { ascending: true })
          .range(from, to)
      ),
      supabase.from('flats').select('flat_id, wing'),
      fetchAllPaginated<{ amount_paise: number }>((from, to) =>
        supabase
          .from('expenses')
          .select('amount_paise')
          .order('id', { ascending: true })
          .range(from, to)
      ),
    ]);

    const firstErr = billsErr || payErr || flatsErr;
    if (firstErr) {
      return NextResponse.json({ error: firstErr.message }, { status: 500 });
    }

    const wingByFlat = new Map<number, string>();
    const flatCountByWing = new Map<string, number>();
    for (const f of flats || []) {
      wingByFlat.set(f.flat_id, f.wing);
      flatCountByWing.set(f.wing, (flatCountByWing.get(f.wing) || 0) + 1);
    }

    const paidByBillPaise = new Map<number, number>();
    let totalCollectedPaise = 0;
    for (const p of payments) {
      const st = String(p.status || '').trim().toLowerCase();
      if (st === 'approved' || st === 'verified' || st === 'paid') {
        const amt = Math.round(Number(p.amount || 0) * 100);
        totalCollectedPaise += amt;
        paidByBillPaise.set(p.bill_id, (paidByBillPaise.get(p.bill_id) || 0) + amt);
      }
    }

    let totalBilledPaise = 0;
    const wingMap = new Map<string, { billed: number; collected: number; pending: number }>();
    for (const w of ['A', 'B', 'C']) {
      wingMap.set(w, { billed: 0, collected: 0, pending: 0 });
    }

    for (const b of bills) {
      const st = String(b.status || '').trim().toLowerCase();
      if (st === 'cancelled') continue;

      const wing = wingByFlat.get(b.flat_id) || 'A';
      const billed = Math.round(Number(b.total_amount || 0) * 100);
      const collected = paidByBillPaise.get(b.bill_id) || 0;
      const pending = Math.max(0, billed - collected);
      totalBilledPaise += billed;

      const entry = wingMap.get(wing) || { billed: 0, collected: 0, pending: 0 };
      entry.billed += billed;
      entry.collected += collected;
      entry.pending += pending;
      wingMap.set(wing, entry);
    }

    const totalExpensesPaise = expenses.reduce(
      (sum, e) => sum + Number(e.amount_paise || 0),
      0
    );

    const wingSummary = Array.from(wingMap.entries()).map(([wing, vals]) => ({
      wing: `Wing ${wing} (${flatCountByWing.get(wing) || 0} Flats)`,
      billed: vals.billed,
      collected: vals.collected,
      pending: vals.pending,
    }));

    return NextResponse.json(
      {
        totalBilledPaise,
        totalCollectedPaise,
        totalExpensesPaise,
        wingSummary,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load reports.' },
      { status: 500 }
    );
  }
}
