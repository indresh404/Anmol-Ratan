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

    const [{ data: rooms, error: roomsErr }, { data: userRooms }, { data: payments }] =
      await Promise.all([
        supabase
          .from('rooms')
          .select('id, wing, room_number, bhk')
          .order('wing', { ascending: true })
          .order('room_number', { ascending: true }),
        supabase
          .from('user_rooms')
          .select('room_id, occupancy_type, approved, users(id, name, phone, email)'),
        supabase
          .from('maintenance_payments')
          .select('room_id, maintenance_amount_paise, late_penalty_paise, paid_amount_paise, status'),
      ]);

    if (roomsErr) {
      return NextResponse.json({ error: roomsErr.message }, { status: 500 });
    }

    const userRoomByRoomId = new Map<string, (typeof userRooms extends (infer T)[] | null ? T : never)>();
    for (const ur of userRooms || []) {
      userRoomByRoomId.set(ur.room_id, ur);
    }

    const outstandingByRoom = new Map<string, number>();
    for (const p of payments || []) {
      if (p.status === 'UNPAID') {
        const due =
          (p.maintenance_amount_paise || 0) +
          (p.late_penalty_paise || 0) -
          (p.paid_amount_paise || 0);
        outstandingByRoom.set(
          p.room_id,
          (outstandingByRoom.get(p.room_id) || 0) + Math.max(0, due)
        );
      }
    }

    const flats = (rooms || []).map((r) => {
      const ur = userRoomByRoomId.get(r.id);
      const userObj = Array.isArray(ur?.users) ? ur?.users[0] : ur?.users;
      const outstandingPaise = outstandingByRoom.get(r.id) || 0;
      const floor = Number(r.room_number.charAt(0)) || 1;

      return {
        id: r.id,
        wing: r.wing,
        floor,
        flatNumber: `${r.wing}-${r.room_number}`,
        bhkType: r.bhk,
        occupancyStatus: !ur
          ? 'VACANT'
          : ur.occupancy_type === 'Rent'
          ? 'TENANT_OCCUPIED'
          : 'OWNER_OCCUPIED',
        residentUserId: userObj?.id || null,
        ownerName: userObj?.name || 'Unassigned',
        ownerPhone: userObj?.phone || '—',
        ownerEmail: userObj?.email || '—',
        outstandingPaise,
        maintenanceStatus: outstandingPaise > 0 ? 'OVERDUE' : 'PAID',
      };
    });

    return NextResponse.json({ flats });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load flats.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const body = await request.json();
    const userId = String(body?.userId || '').trim();
    const phone = String(body?.phone || '').trim();
    const name = body?.name !== undefined ? String(body.name).trim() : undefined;

    if (!userId || !phone) {
      return NextResponse.json({ error: 'User ID and phone are required.' }, { status: 400 });
    }

    const supabase = getSupabaseAdminClient();
    const updatePayload: { phone: string; name?: string } = { phone };
    if (name) updatePayload.name = name;

    const { error } = await supabase.from('users').update(updatePayload).eq('id', userId);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update contact.' },
      { status: 500 }
    );
  }
}
