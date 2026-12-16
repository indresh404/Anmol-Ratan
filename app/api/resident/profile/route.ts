import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { verifySupabaseAccessToken } from '@/lib/supabase/server';
import {
  completeResidentProfile,
  getUserPendingRoomMapping,
  getUserRoomMapping,
  listWingsRooms,
  upsertResidentFromGoogleAuth,
} from '@/lib/supabase/queries';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

const completeProfileSchema = z.object({
  name: z.string().trim().min(2, 'Full name is required'),
  phone: z
    .string()
    .trim()
    .min(10, 'Valid phone number is required')
    .max(15, 'Phone number is too long'),
  wing: z.string().trim().min(1, 'Wing is required'),
  room_number: z.string().trim().min(1, 'Room number is required'),
  occupancy_type: z.enum(['Owner', 'Rent']),
});

function extractBearerToken(req: NextRequest): string | null {
  const auth = req.headers.get('authorization');
  if (!auth?.startsWith('Bearer ')) return null;
  return auth.slice(7).trim();
}

export async function GET(req: NextRequest) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const authUser = await verifySupabaseAccessToken(token);
    if (!authUser || !authUser.email) {
      return NextResponse.json({ error: 'Invalid or expired session' }, { status: 401 });
    }

    const dbUser = await upsertResidentFromGoogleAuth(
      {
        id: authUser.id,
        email: authUser.email,
        name:
          (authUser.user_metadata?.full_name as string | undefined) ||
          (authUser.user_metadata?.name as string | undefined) ||
          '',
      },
      token
    );
    if (dbUser.user_type !== 'Resident' || !dbUser.active) {
      return NextResponse.json({ error: 'This account is not an active resident.' }, { status: 403 });
    }

    const adminClient = getSupabaseAdminClient();
    const [roomMapping, pendingRoomMapping, wingsRooms, regReqRes] = await Promise.all([
      getUserRoomMapping(authUser.id, token),
      getUserPendingRoomMapping(authUser.id, token),
      listWingsRooms(token),
      adminClient
        .from('resident_registration_requests')
        .select('id, status, rejection_reason, occupancy_type, rooms(wing, room_number)')
        .ilike('email', authUser.email.trim().toLowerCase())
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    return NextResponse.json({
      user: dbUser,
      roomMapping,
      pendingRoomMapping,
      wingsRooms,
      registrationRequest: regReqRes.data || null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load resident profile';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const authUser = await verifySupabaseAccessToken(token);
    if (!authUser) {
      return NextResponse.json({ error: 'Invalid or expired session' }, { status: 401 });
    }

    const { data: profile, error: profileError } = await getSupabaseAdminClient()
      .from('users')
      .select('user_type, active')
      .eq('id', authUser.id)
      .maybeSingle();
    if (profileError) throw new Error(profileError.message);
    if (!profile || profile.user_type !== 'Resident' || !profile.active) {
      return NextResponse.json({ error: 'This account is not an active resident.' }, { status: 403 });
    }

    const body = await req.json();
    const parsed = completeProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid profile data' },
        { status: 400 }
      );
    }

    const result = await completeResidentProfile(
      {
        id: authUser.id,
        name: parsed.data.name,
        phone: parsed.data.phone,
        wing: parsed.data.wing,
        room_number: parsed.data.room_number,
        occupancy_type: parsed.data.occupancy_type,
      },
      token
    );

    // Record a Pending request in public.resident_registration_requests for Admin review
    try {
      const adminClient = getSupabaseAdminClient();
      const normalizedEmail = (authUser.email || '').trim().toLowerCase();
      const { data: roomRow } = await adminClient
        .from('rooms')
        .select('id')
        .eq('wing', parsed.data.wing)
        .eq('room_number', parsed.data.room_number)
        .maybeSingle();

      if (roomRow && normalizedEmail) {
        const { data: existingPending } = await adminClient
          .from('resident_registration_requests')
          .select('id')
          .ilike('email', normalizedEmail)
          .eq('room_id', roomRow.id)
          .eq('status', 'Pending')
          .maybeSingle();

        if (!existingPending) {
          const { error: reqInsertErr } = await adminClient
            .from('resident_registration_requests')
            .insert({
              full_name: parsed.data.name.trim(),
              email: normalizedEmail,
              phone: parsed.data.phone.trim(),
              room_id: roomRow.id,
              occupancy_type: parsed.data.occupancy_type,
              status: 'Pending',
            });
          if (reqInsertErr) {
            console.error('Failed to insert resident_registration_requests:', reqInsertErr.message);
          }
        }
      }
    } catch (syncErr) {
      console.error('Error syncing resident_registration_requests:', syncErr);
    }

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to save resident profile';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
