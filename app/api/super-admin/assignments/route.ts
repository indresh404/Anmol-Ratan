import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { recordSuperAdminAction } from '@/lib/super-admin/database';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

const actionSchema = z.object({
  assignment_id: z.coerce.number().int().positive(),
  action: z.enum(['approve', 'reject']),
});

interface AssignmentRow {
  assignment_id: number | string;
  resident_id: string;
  flat_id: number | string;
  approval_status: 'Pending' | 'Approved' | 'Rejected';
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  ended_at: string | null;
}

interface UserRow {
  user_id: string;
  name: string | null;
  email: string;
  phone: string | null;
}

interface FlatRow {
  flat_id: number | string;
  wing: string;
  room_no: string;
  bhk: number;
}

interface DetailsRow {
  resident_id: string;
  occupancy_type: 'Owner' | 'Tenant';
  two_wheeler_count: number;
  four_wheeler_count: number;
}

export async function GET() {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const admin = getSupabaseAdminClient();
    const [assignmentsRes, usersRes, flatsRes, detailsRes] = await Promise.all([
      admin
        .from('flat_assignments')
        .select(
          'assignment_id, resident_id, flat_id, approval_status, approved_by, approved_at, created_at, ended_at'
        )
        .order('created_at', { ascending: false }),
      admin.from('users').select('user_id, name, email, phone'),
      admin.from('flats').select('flat_id, wing, room_no, bhk'),
      admin
        .from('resident_details')
        .select('resident_id, occupancy_type, two_wheeler_count, four_wheeler_count'),
    ]);

    for (const res of [assignmentsRes, usersRes, flatsRes, detailsRes]) {
      if (res.error) throw new Error(res.error.message);
    }

    const users = new Map(((usersRes.data ?? []) as UserRow[]).map((u) => [u.user_id, u]));
    const flats = new Map(
      ((flatsRes.data ?? []) as FlatRow[]).map((f) => [String(f.flat_id), f])
    );
    const details = new Map(
      ((detailsRes.data ?? []) as DetailsRow[]).map((d) => [d.resident_id, d])
    );

    const assignments = ((assignmentsRes.data ?? []) as AssignmentRow[]).map((a) => {
      const user = users.get(a.resident_id);
      const flat = flats.get(String(a.flat_id));
      const detail = details.get(a.resident_id);
      return {
        assignment_id: Number(a.assignment_id),
        resident_id: a.resident_id,
        resident_name: user?.name || user?.email || 'Resident',
        resident_email: user?.email ?? '',
        resident_phone: user?.phone ?? '',
        occupancy_type: detail?.occupancy_type ?? 'Owner',
        two_wheeler_count: detail?.two_wheeler_count ?? 0,
        four_wheeler_count: detail?.four_wheeler_count ?? 0,
        flat_id: Number(a.flat_id),
        flat_label: flat ? `${flat.wing}-${flat.room_no}` : `Flat #${a.flat_id}`,
        bhk: flat?.bhk ?? null,
        approval_status: a.approval_status,
        approved_by_name: a.approved_by ? users.get(a.approved_by)?.name || 'Admin' : null,
        approved_at: a.approved_at,
        created_at: a.created_at,
        ended_at: a.ended_at,
      };
    });

    return NextResponse.json({ assignments }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load assignments.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const parsed = actionSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid assignment action.' },
        { status: 400 }
      );
    }

    const admin = getSupabaseAdminClient();
    const { data: existingData, error: existingError } = await admin
      .from('flat_assignments')
      .select('assignment_id, resident_id, flat_id, approval_status, ended_at')
      .eq('assignment_id', parsed.data.assignment_id)
      .maybeSingle();

    if (existingError) throw new Error(existingError.message);
    if (!existingData) {
      return NextResponse.json({ error: 'Assignment request not found.' }, { status: 404 });
    }
    if (existingData.approval_status !== 'Pending') {
      return NextResponse.json(
        { error: `This request is already ${existingData.approval_status.toLowerCase()}.` },
        { status: 409 }
      );
    }

    const { data: residentDetails, error: residentDetailsError } = await admin
      .from('resident_details')
      .select('resident_id, registration_status, rejection_reason')
      .eq('resident_id', existingData.resident_id)
      .maybeSingle();
    if (residentDetailsError) throw new Error(residentDetailsError.message);

    const now = new Date().toISOString();
    const previousStatus = residentDetails?.registration_status ?? null;
    const previousReason = residentDetails?.rejection_reason ?? null;
    let syncedResidentDetails = false;

    if (residentDetails && previousStatus === 'Pending') {
      const detailUpdate =
        parsed.data.action === 'approve'
          ? {
              registration_status: 'Approved',
              rejection_reason: null,
              approved_by: session.userId,
              approved_at: now,
            }
          : {
              registration_status: 'Rejected',
              rejection_reason: 'Flat assignment rejected by Super Admin',
              approved_by: null,
              approved_at: null,
            };

      const { error: detailUpdateError } = await admin
        .from('resident_details')
        .update(detailUpdate)
        .eq('resident_id', existingData.resident_id)
        .eq('registration_status', 'Pending');
      if (detailUpdateError) {
        return NextResponse.json({ error: detailUpdateError.message }, { status: 500 });
      }
      syncedResidentDetails = true;
    }

    const update =
      parsed.data.action === 'approve'
        ? {
            approval_status: 'Approved',
            approved_by: session.userId,
            approved_at: now,
          }
        : {
            approval_status: 'Rejected',
            approved_by: null,
            approved_at: null,
          };

    const { data, error } = await admin
      .from('flat_assignments')
      .update(update)
      .eq('assignment_id', parsed.data.assignment_id)
      .eq('approval_status', 'Pending')
      .select('assignment_id, resident_id, flat_id, approval_status, approved_at')
      .maybeSingle();

    if (error || !data) {
      if (syncedResidentDetails) {
        await admin
          .from('resident_details')
          .update({
            registration_status: previousStatus || 'Pending',
            rejection_reason: previousReason,
            approved_by: null,
            approved_at: null,
          })
          .eq('resident_id', existingData.resident_id);
      }
      if (error) {
        if (error.code === '23505') {
          return NextResponse.json(
            {
              error:
                'Approval conflict: this flat already has an active assignment with the same occupancy type, or the resident already has an active assignment.',
            },
            { status: 409 }
          );
        }
        if (error.code === '23514' || error.code === '42501' || error.code === '23502') {
          return NextResponse.json({ error: error.message }, { status: 400 });
        }
        throw new Error(error.message);
      }
      return NextResponse.json(
        { error: 'The request changed before it could be reviewed. Refresh and try again.' },
        { status: 409 }
      );
    }

    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      parsed.data.action === 'approve' ? 'ASSIGNMENT_APPROVED' : 'ASSIGNMENT_REJECTED',
      parsed.data.assignment_id,
      {
        targetEmail: null,
        residentId: data.resident_id,
        flatId: data.flat_id,
      }
    );

    return NextResponse.json({ ok: true, assignment: data });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to review assignment.' },
      { status: 500 }
    );
  }
}
