import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerAuthClient } from '@/lib/supabase/ssr';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

const loginSchema = z.object({
  identifier: z.string().email('Please enter a valid email address.'),
  password: z.string().min(6),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please enter a valid email address and password.' },
        { status: 400 }
      );
    }

    const email = parsed.data.identifier.trim().toLowerCase();
    const password = parsed.data.password;

    // 1. Authenticate with Supabase Auth
    const supabase = await createSupabaseServerAuthClient();
    const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (authErr || !authData.user) {
      return NextResponse.json(
        { error: authErr?.message || 'Invalid email or password.' },
        { status: 401 }
      );
    }

    const adminClient = getSupabaseAdminClient();

    // 2. Verify public.users record: exists, user_type = 'Resident', active = true
    const { data: profile, error: profileErr } = await adminClient
      .from('users')
      .select('id, email, name, phone, user_type, active')
      .eq('id', authData.user.id)
      .maybeSingle();

    if (profileErr || !profile || !profile.active || profile.user_type !== 'Resident') {
      await supabase.auth.signOut();
      return NextResponse.json(
        {
          error:
            'Your Resident account is not active or not authorized. If you recently registered, please wait for Admin approval.',
        },
        { status: 403 }
      );
    }

    // 3. Verify at least one approved user_rooms association
    const { data: approvedRooms, error: roomsErr } = await adminClient
      .from('user_rooms')
      .select('id, occupancy_type, approved, rooms(id, wing, room_number, bhk)')
      .eq('user_id', profile.id)
      .eq('approved', true);

    if (roomsErr || !approvedRooms || approvedRooms.length === 0) {
      await supabase.auth.signOut();
      return NextResponse.json(
        {
          error:
            'Your flat association has not been approved by the Admin yet.',
        },
        { status: 403 }
      );
    }

    const firstRoom = Array.isArray(approvedRooms[0].rooms)
      ? approvedRooms[0].rooms[0]
      : approvedRooms[0].rooms;

    return NextResponse.json({
      user: {
        id: profile.id,
        name: profile.name,
        email: profile.email,
        phone: profile.phone,
        role: 'RESIDENT',
        wing: firstRoom?.wing || 'A',
        flatNumber: firstRoom?.room_number || '',
      },
      rooms: approvedRooms,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Authentication failed.' },
      { status: 500 }
    );
  }
}
