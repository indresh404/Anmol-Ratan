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

    const [roomMapping, pendingRoomMapping, wingsRooms] = await Promise.all([
      getUserRoomMapping(authUser.id, token),
      getUserPendingRoomMapping(authUser.id, token),
      listWingsRooms(token),
    ]);

    return NextResponse.json({ user: dbUser, roomMapping, pendingRoomMapping, wingsRooms });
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

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to save resident profile';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
