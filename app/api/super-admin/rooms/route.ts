import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { recordSuperAdminAction } from '@/lib/super-admin/database';

const roomSchema = z.object({
  wing: z.enum(['A', 'B', 'C'], { message: 'Wing must be A, B or C' }),
  room_number: z
    .string()
    .trim()
    .regex(/^[0-9]{3}$/, 'Room number must be exactly 3 digits (for example 001, 104, 702)'),
  bhk: z.enum(['1 BHK', '2 BHK'], { message: 'Type must be 1 BHK or 2 BHK' }),
});

interface RoomRow {
  id: string;
  wing: string;
  room_number: string;
  bhk: string;
  monthly_fee_paise: number;
}

export async function GET() {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const admin = getSupabaseAdminClient();
    const { data, error } = await admin
      .from('rooms')
      .select('id, wing, room_number, bhk, monthly_fee_paise')
      .order('wing', { ascending: true })
      .order('room_number', { ascending: true });

    if (error) throw new Error(error.message);
    return NextResponse.json({ rooms: (data ?? []) as RoomRow[] });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load rooms' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = roomSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid room data' },
        { status: 400 }
      );
    }

    const admin = getSupabaseAdminClient();

    const { data, error } = await admin
      .from('rooms')
      .upsert(
        {
          wing: parsed.data.wing,
          room_number: parsed.data.room_number,
          bhk: parsed.data.bhk,
        },
        { onConflict: 'wing,room_number' }
      )
      .select('id, wing, room_number, bhk, monthly_fee_paise')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const room = data as RoomRow;
    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      'SAVE_ROOM',
      room.id,
      { wing: room.wing, room_number: room.room_number, bhk: room.bhk }
    );

    return NextResponse.json({ room }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to save room' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const id = new URL(req.url).searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Room id is required' }, { status: 400 });
    }

    const admin = getSupabaseAdminClient();
    const { data: room, error: roomError } = await admin
      .from('rooms')
      .select('id, wing, room_number')
      .eq('id', id)
      .maybeSingle();

    if (roomError) throw new Error(roomError.message);
    if (!room) return NextResponse.json({ error: 'Room not found.' }, { status: 404 });

    const { error } = await admin.rpc('delete_room_and_assignments', { p_room_id: id });
    if (error) {
      const status = error.code === '23503' ? 409 : error.code === 'P0002' ? 404 : 400;
      const message = error.code === '23503'
        ? 'This room has payment history and cannot be deleted. Its billing history is preserved.'
        : error.code === 'P0002'
          ? 'Room not found.'
          : error.message;
      return NextResponse.json({ error: message }, { status });
    }

    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      'DELETE_ROOM',
      id,
      { wing: room.wing, room_number: room.room_number }
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to delete room' },
      { status: 500 }
    );
  }
}
