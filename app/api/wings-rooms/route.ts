import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  deleteWingRoom,
  listWingsRooms,
  upsertWingRoom,
  type BhkType,
} from '@/lib/supabase/queries';

const wingRoomSchema = z.object({
  wing: z.string().trim().min(1, 'Wing is required'),
  room_number: z.string().trim().min(1, 'Room number is required'),
  floor: z.coerce.number().int().min(0).max(100),
  bhk: z.enum(['1 BHK', '2 BHK', '3 BHK', '4 BHK', 'Penthouse', 'Studio']),
});

export async function GET() {
  try {
    const rooms = await listWingsRooms();
    return NextResponse.json({ rooms });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load wings and rooms';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = wingRoomSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid wing/room data' },
        { status: 400 }
      );
    }

    const room = await upsertWingRoom({
      wing: parsed.data.wing,
      room_number: parsed.data.room_number,
      floor: parsed.data.floor,
      bhk: parsed.data.bhk as BhkType,
    });

    return NextResponse.json({ room });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to save wing/room';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Room id is required' }, { status: 400 });
    }
    await deleteWingRoom(id);
    return NextResponse.json({ success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to delete wing/room';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
