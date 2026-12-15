import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { appendAuditLog, readDatabase, writeDatabase } from '@/lib/super-admin/store';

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
      .select('id, wing, room_number, bhk')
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
      .select('id, wing, room_number, bhk')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const room = data as RoomRow;
    const db = readDatabase();
    appendAuditLog(db, {
      userId: session.userId,
      actor: session.name,
      role: 'SUPER_ADMIN',
      action: 'SAVE_ROOM',
      module: 'ROOM_MANAGEMENT',
      relatedRecordId: room.id,
      previousValue: null,
      newValue: { wing: room.wing, room_number: room.room_number, bhk: room.bhk },
      reason: `Room ${room.wing}-${room.room_number} saved`,
    });
    writeDatabase(db);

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
    const { error } = await admin.from('rooms').delete().eq('id', id);

    if (error) {
      // 23503 = foreign key violation (a resident is mapped to this room).
      const status = error.code === '23503' ? 409 : 400;
      const message =
        error.code === '23503'
          ? 'This room is assigned to a resident and cannot be deleted.'
          : error.message;
      return NextResponse.json({ error: message }, { status });
    }

    const db = readDatabase();
    appendAuditLog(db, {
      userId: session.userId,
      actor: session.name,
      role: 'SUPER_ADMIN',
      action: 'DELETE_ROOM',
      module: 'ROOM_MANAGEMENT',
      relatedRecordId: id,
      previousValue: { id },
      newValue: null,
      reason: 'Room removed',
    });
    writeDatabase(db);

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to delete room' },
      { status: 500 }
    );
  }
}
