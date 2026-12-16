import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { recordSuperAdminAction } from '@/lib/super-admin/database';

const memberSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  phone: z.string().trim().min(7).max(30),
  roomId: z.string().uuid(),
  occupancyType: z.enum(['Owner', 'Rent']),
});

const feeSchema = z.object({
  roomId: z.string().uuid(),
  monthlyFeeRupees: z.number().finite().min(0).max(10000000),
});

export async function GET() {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const admin = getSupabaseAdminClient();
    const [
      { data: rooms, error: roomsError },
      { data: assignments, error: assignmentsError },
      { data: users, error: usersError },
    ] = await Promise.all([
      admin
        .from('rooms')
        .select('id, wing, room_number, bhk, monthly_fee_paise')
        .order('wing')
        .order('room_number'),
      admin
        .from('user_rooms')
        .select('id, room_id, user_id, occupancy_type, approved, created_at')
        .eq('approved', true),
      admin
        .from('users')
        .select('id, email, name, phone, user_type, active, created_at')
        .eq('user_type', 'Resident')
        .order('name'),
    ]);

    for (const error of [roomsError, assignmentsError, usersError]) {
      if (error) throw new Error(error.message);
    }

    const roomById = new Map((rooms ?? []).map((room) => [room.id, room]));
    const userById = new Map((users ?? []).map((user) => [user.id, user]));
    const members = (assignments ?? [])
      .map((assignment) => {
        const user = userById.get(assignment.user_id);
        const room = roomById.get(assignment.room_id);
        if (!user || !room) return null;
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          active: user.active,
          createdAt: user.created_at,
          roomId: room.id,
          roomLabel: `${room.wing}-${room.room_number}`,
          wing: room.wing,
          occupancyType: assignment.occupancy_type,
          monthlyFeePaise: Number(room.monthly_fee_paise),
        };
      })
      .filter((member) => member !== null);

    return NextResponse.json({ rooms: rooms ?? [], members }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load society members.' },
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
    const parsed = memberSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid member details.' }, { status: 400 });
    }

    const admin = getSupabaseAdminClient();
    const email = parsed.data.email.toLowerCase();
    const [{ data: room, error: roomError }, { data: existingUser, error: userError }] = await Promise.all([
      admin.from('rooms').select('id').eq('id', parsed.data.roomId).maybeSingle(),
      admin
        .from('users')
        .select('id, email, user_type, active')
        .eq('email', email)
        .maybeSingle(),
    ]);

    if (roomError) throw new Error(roomError.message);
    if (userError) throw new Error(userError.message);
    if (!room) return NextResponse.json({ error: 'Select a valid room.' }, { status: 400 });
    if (existingUser && existingUser.user_type !== 'Resident') {
      return NextResponse.json({ error: 'This email is already used by an administrator account.' }, { status: 409 });
    }
    if (existingUser && !existingUser.active) {
      return NextResponse.json({ error: 'This resident account is inactive and cannot be allotted.' }, { status: 409 });
    }

    let userId = existingUser?.id;
    if (!userId) {
      const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
        data: { full_name: parsed.data.name, phone: parsed.data.phone },
        redirectTo: `${new URL(request.url).origin}/resident`,
      });
      if (error || !data.user) {
        return NextResponse.json(
          { error: error?.message || 'Could not send the resident invitation.' },
          { status: 400 }
        );
      }
      userId = data.user.id;
    }

    const { data: currentAssignment, error: assignmentError } = await admin
      .from('user_rooms')
      .select('room_id')
      .eq('user_id', userId)
      .maybeSingle();
    if (assignmentError) throw new Error(assignmentError.message);
    if (currentAssignment && currentAssignment.room_id !== room.id) {
      return NextResponse.json(
        { error: 'This resident is already allotted to another room. Reassign them from Room Allotment.' },
        { status: 409 }
      );
    }

    const { error: profileError } = await admin
      .from('users')
      .update({ name: parsed.data.name, phone: parsed.data.phone })
      .eq('id', userId);
    if (profileError) throw new Error(profileError.message);

    const { data: assignment, error: saveError } = await admin
      .from('user_rooms')
      .upsert(
        {
          user_id: userId,
          room_id: room.id,
          occupancy_type: parsed.data.occupancyType,
          approved: true,
        },
        { onConflict: 'user_id' }
      )
      .select('id')
      .single();
    if (saveError) throw new Error(saveError.message);

    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      'RESIDENT_ALLOTTED',
      assignment.id,
      { targetEmail: email, roomId: room.id }
    );

    return NextResponse.json({ ok: true, userId, invitationSent: !existingUser }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to add society member.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const parsed = feeSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid fee.' }, { status: 400 });
    }

    const monthlyFeePaise = Math.round(parsed.data.monthlyFeeRupees * 100);
    const { data: room, error } = await getSupabaseAdminClient()
      .from('rooms')
      .update({ monthly_fee_paise: monthlyFeePaise })
      .eq('id', parsed.data.roomId)
      .select('id, monthly_fee_paise')
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!room) return NextResponse.json({ error: 'Room not found.' }, { status: 404 });

    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      'ROOM_MONTHLY_FEE_UPDATED',
      room.id,
      { monthlyFeePaise }
    );
    return NextResponse.json({ room });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to save monthly fee.' },
      { status: 500 }
    );
  }
}
