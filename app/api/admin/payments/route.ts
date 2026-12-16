import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { getAdminSession } from '@/lib/admin/auth';

export async function GET() {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from('maintenance_payments')
      .select(
        'id, room_id, billing_year, billing_month, due_date, maintenance_amount_paise, late_penalty_paise, paid_amount_paise, status, paid_at, rooms(wing, room_number), users:resident_user_id(name)'
      )
      .order('updated_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ payments: data || [] });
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
    const roomId = String(body?.roomId || '').trim();
    const billingYear = Number(body?.billingYear);
    const billingMonth = Number(body?.billingMonth);
    const amountPaise = Number(body?.amountPaise);
    const paidAt = String(body?.paymentDate || new Date().toISOString());

    if (!roomId || !billingYear || !billingMonth || !Number.isFinite(amountPaise) || amountPaise <= 0) {
      return NextResponse.json(
        { error: 'Flat, billing month/year, and a valid positive amount are required.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdminClient();

    const { data: existing } = await supabase
      .from('maintenance_payments')
      .select('id')
      .eq('room_id', roomId)
      .eq('billing_year', billingYear)
      .eq('billing_month', billingMonth)
      .maybeSingle();

    if (existing) {
      const { error: updErr } = await supabase
        .from('maintenance_payments')
        .update({
          paid_amount_paise: amountPaise,
          status: 'PAID',
          paid_at: paidAt,
        })
        .eq('id', existing.id);

      if (updErr) {
        return NextResponse.json({ error: updErr.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true, id: existing.id });
    }

    const { data: inserted, error: insErr } = await supabase
      .from('maintenance_payments')
      .insert({
        room_id: roomId,
        billing_year: billingYear,
        billing_month: billingMonth,
        due_date: paidAt.slice(0, 10),
        maintenance_amount_paise: amountPaise,
        late_penalty_paise: 0,
        paid_amount_paise: amountPaise,
        status: 'PAID',
        paid_at: paidAt,
      })
      .select('id')
      .single();

    if (insErr) {
      return NextResponse.json({ error: insErr.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, id: inserted.id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to record payment.' },
      { status: 500 }
    );
  }
}
