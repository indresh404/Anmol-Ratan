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
  occupancy_type: z.enum(['Owner', 'Tenant']),
  two_wheeler_count: z.coerce
    .number()
    .int('Two-wheeler count must be a whole number')
    .min(0, 'Two-wheeler count cannot be negative')
    .max(50, 'Two-wheeler count is too high')
    .optional()
    .default(0),
  four_wheeler_count: z.coerce
    .number()
    .int('Four-wheeler count must be a whole number')
    .min(0, 'Four-wheeler count cannot be negative')
    .max(50, 'Four-wheeler count is too high')
    .optional()
    .default(0),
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

    if (dbUser.type !== 'resident' || dbUser.status !== 'active') {
      return NextResponse.json(
        { error: 'This account is not an active resident.' },
        { status: 403 }
      );
    }

    const [roomMapping, pendingRoomMapping, wingsRooms] = await Promise.all([
      getUserRoomMapping(authUser.id, token),
      getUserPendingRoomMapping(authUser.id, token),
      listWingsRooms(token),
    ]);

    const admin = getSupabaseAdminClient();
    const [{ data: assignmentRows, error: assignmentErr }, { data: detailRows, error: detailErr }] =
      await Promise.all([
        admin
          .from('flat_assignments')
          .select('flat_id, resident_id, approval_status, ended_at')
          .eq('approval_status', 'Approved')
          .is('ended_at', null),
        admin.from('resident_details').select('resident_id, occupancy_type'),
      ]);
    if (assignmentErr) throw new Error(assignmentErr.message);
    if (detailErr) throw new Error(detailErr.message);

    const occupancyByResident = new Map(
      (detailRows ?? []).map((row: any) => [String(row.resident_id), String(row.occupancy_type || 'Owner')])
    );
    const occupancyByFlat = new Map<string, { owner: boolean; tenant: boolean }>();
    for (const row of (assignmentRows ?? []) as any[]) {
      const flatId = String(row.flat_id);
      const occ = occupancyByResident.get(String(row.resident_id)) === 'Tenant' ? 'tenant' : 'owner';
      const current = occupancyByFlat.get(flatId) ?? { owner: false, tenant: false };
      current[occ] = true;
      occupancyByFlat.set(flatId, current);
    }

    const enrichedWingsRooms = wingsRooms.map((room: any) => {
      const occ = occupancyByFlat.get(String(room.id)) ?? { owner: false, tenant: false };
      return {
        ...room,
        occupied_owner: occ.owner,
        occupied_tenant: occ.tenant,
      };
    });

    return NextResponse.json(
      { user: dbUser, roomMapping, pendingRoomMapping, wingsRooms: enrichedWingsRooms },
      { headers: { 'Cache-Control': 'no-store' } }
    );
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
      .select('type, status')
      .eq('user_id', authUser.id)
      .maybeSingle();

    if (profileError) throw new Error(profileError.message);
    if (!profile || profile.type !== 'resident' || profile.status !== 'active') {
      return NextResponse.json(
        { error: 'This account is not an active resident.' },
        { status: 403 }
      );
    }

    const parsed = completeProfileSchema.safeParse(await req.json());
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
        two_wheeler_count: parsed.data.two_wheeler_count,
        four_wheeler_count: parsed.data.four_wheeler_count,
      },
      token
    );

    return NextResponse.json(
      {
        user: result.user,
        roomMapping: result.roomMapping,
        pendingRoomMapping: result.pendingRoomMapping,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to save resident profile';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
