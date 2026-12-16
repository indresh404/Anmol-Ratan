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
        'id, room_id, resident_user_id, billing_year, billing_month, due_date, maintenance_amount_paise, late_penalty_paise, paid_amount_paise, status, paid_at, rooms(wing, room_number, bhk), users:resident_user_id(name)'
      )
      .order('billing_year', { ascending: false })
      .order('billing_month', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ bills: data || [] });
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
    const dueDate = String(body?.dueDate || '');
    const wing = String(body?.wing || 'ALL');

    if (!billingYear || !billingMonth || !dueDate) {
      return NextResponse.json(
        { error: 'Billing month, year, and due date are required.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdminClient();

    let roomQuery = supabase.from('rooms').select('id, wing, room_number, bhk');
    if (wing === 'A' || wing === 'B' || wing === 'C') {
      roomQuery = roomQuery.eq('wing', wing);
    }

    const [{ data: rooms, error: roomErr }, { data: userRooms }] = await Promise.all([
      roomQuery,
      supabase.from('user_rooms').select('room_id, user_id').eq('approved', true),
    ]);

    if (roomErr) {
      return NextResponse.json({ error: roomErr.message }, { status: 500 });
    }

    const residentByRoom = new Map<string, string>();
    for (const ur of userRooms || []) {
      residentByRoom.set(ur.room_id, ur.user_id);
    }

    const rows = (rooms || []).map((r) => ({
      room_id: r.id,
      resident_user_id: residentByRoom.get(r.id) || null,
      billing_year: billingYear,
      billing_month: billingMonth,
      due_date: dueDate,
      maintenance_amount_paise: r.bhk === '1 BHK' ? 180000 : 200000,
      late_penalty_paise: 0,
      paid_amount_paise: 0,
      status: 'UNPAID',
    }));

    if (rows.length === 0) {
      return NextResponse.json({ inserted: 0 });
    }

    const { error: insertErr } = await supabase
      .from('maintenance_payments')
      .upsert(rows, { onConflict: 'room_id,billing_year,billing_month', ignoreDuplicates: true });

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
