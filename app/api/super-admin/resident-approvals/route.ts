import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { recordSuperAdminAction } from '@/lib/super-admin/database';

const decisionSchema = z.object({
  id: z.string().uuid('Invalid approval request.'),
  action: z.enum(['approve', 'reject']),
});

interface PendingRow {
  id: string;
  user_id: string;
  room_id: string;
  occupancy_type: string;
  created_at: string;
  rooms:
    | {
        id: string;
        wing: string;
        room_number: string;
        bhk: string;
      }
    | {
        id: string;
        wing: string;
        room_number: string;
        bhk: string;
      }[]
    | null;
}

export async function GET() {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const admin = getSupabaseAdminClient();
    const { data: pendingRows, error: pendingError } = await admin
      .from('user_rooms')
      .select('id, user_id, room_id, occupancy_type, created_at, rooms(id, wing, room_number, bhk)')
      .eq('approved', false)
      .order('created_at', { ascending: true });

    if (pendingError) throw new Error(pendingError.message);

    const rows = (pendingRows ?? []) as PendingRow[];
    const userIds = Array.from(new Set(rows.map((row) => row.user_id)));

    const { data: users, error: usersError } = userIds.length
      ? await admin
          .from('users')
          .select('id, name, email, phone, user_type, active, profile_completed')
          .in('id', userIds)
      : { data: [], error: null };

    if (usersError) throw new Error(usersError.message);
    const userById = new Map((users ?? []).map((user) => [user.id, user]));

    const approvals = rows
      .map((row) => {
        const user = userById.get(row.user_id);
        const room = Array.isArray(row.rooms) ? row.rooms[0] : row.rooms;
        if (
          !user ||
          !room ||
          user.user_type !== 'Resident' ||
          user.active !== true ||
          user.profile_completed !== true
        ) {
          return null;
        }
        return {
          id: row.id,
          userId: row.user_id,
          name: user.name || '',
          email: user.email || '',
          phone: user.phone || '',
          roomId: row.room_id,
          roomLabel: `${room.wing}-${room.room_number}`,
          wing: room.wing,
          roomNumber: room.room_number,
          bhk: room.bhk,
          occupancyType: row.occupancy_type,
          requestedAt: row.created_at,
        };
      })
      .filter((approval) => approval !== null);

    return NextResponse.json(
      { approvals },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'Failed to load pending resident approvals.',
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const parsed = decisionSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid approval request.' },
        { status: 400 }
      );
    }

    const admin = getSupabaseAdminClient();
    const { data: pending, error: pendingError } = await admin
      .from('user_rooms')
      .select('id, user_id, room_id, occupancy_type, approved')
      .eq('id', parsed.data.id)
      .eq('approved', false)
      .maybeSingle();

    if (pendingError) throw new Error(pendingError.message);
    if (!pending) {
      return NextResponse.json(
        { error: 'This resident request has already been processed.' },
        { status: 404 }
      );
    }

    const [{ data: resident, error: residentError }, { data: room, error: roomError }] =
      await Promise.all([
        admin
          .from('users')
          .select('id, name, email, user_type, active, profile_completed')
          .eq('id', pending.user_id)
          .maybeSingle(),
        admin
          .from('rooms')
          .select('id, wing, room_number')
          .eq('id', pending.room_id)
          .maybeSingle(),
      ]);

    if (residentError) throw new Error(residentError.message);
    if (roomError) throw new Error(roomError.message);
    if (
      !resident ||
      resident.user_type !== 'Resident' ||
      resident.active !== true ||
      resident.profile_completed !== true
    ) {
      return NextResponse.json(
        { error: 'This resident account is not eligible for approval.' },
        { status: 400 }
      );
    }
    if (!room) {
      return NextResponse.json({ error: 'The requested room no longer exists.' }, { status: 400 });
    }

    if (parsed.data.action === 'reject') {
      const { error: deleteError } = await admin
        .from('user_rooms')
        .delete()
        .eq('id', pending.id)
        .eq('approved', false);

      if (deleteError) throw new Error(deleteError.message);

      await recordSuperAdminAction(
        { userId: session.userId, email: session.email },
        'RESIDENT_APPROVAL_REJECTED',
        pending.id,
        {
          residentId: resident.id,
          targetEmail: resident.email,
          roomId: room.id,
          roomLabel: `${room.wing}-${room.room_number}`,
        }
      );

      return NextResponse.json({ ok: true, action: 'reject' });
    }

    // Approval is the only step that turns the pending request into an actual
    // assignment. This exact room is mapped to this exact resident.
    const { data: assignment, error: approveError } = await admin
      .from('user_rooms')
      .update({ approved: true, updated_at: new Date().toISOString() })
      .eq('id', pending.id)
      .eq('user_id', resident.id)
      .eq('room_id', room.id)
      .eq('approved', false)
      .select('id, user_id, room_id, occupancy_type, approved')
      .maybeSingle();

    if (approveError) throw new Error(approveError.message);
    if (!assignment) {
      return NextResponse.json(
        { error: 'This resident request could not be approved. Reload and try again.' },
        { status: 409 }
      );
    }

    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      'RESIDENT_APPROVED',
      assignment.id,
      {
        residentId: resident.id,
        targetEmail: resident.email,
        roomId: room.id,
        roomLabel: `${room.wing}-${room.room_number}`,
      }
    );

    return NextResponse.json({ ok: true, action: 'approve', assignment });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'Failed to process the resident approval.',
      },
      { status: 500 }
    );
  }
}
