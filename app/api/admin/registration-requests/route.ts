import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { getAdminSession } from '@/lib/admin/auth';

interface ResidentDetailRow {
  resident_id: string;
  occupancy_type: string;
  two_wheeler_count: number;
  four_wheeler_count: number;
  registration_status: string;
  rejection_reason: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
}

interface UserRow {
  user_id: string;
  name: string | null;
  email: string;
  phone: string | null;
  type: string;
}

interface AssignmentRow {
  assignment_id: number;
  resident_id: string;
  flat_id: number;
  approval_status: string;
  ended_at: string | null;
  created_at: string;
}

interface FlatRow {
  flat_id: number;
  wing: string;
  room_no: string;
  bhk: number;
}

function assignmentPriority(row: AssignmentRow): number {
  if (row.approval_status === 'Pending' && !row.ended_at) return 4;
  if (row.approval_status === 'Approved' && !row.ended_at) return 3;
  if (row.approval_status === 'Rejected') return 2;
  return 1;
}

export async function GET() {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const supabase = getSupabaseAdminClient();
    const [detailsRes, usersRes, assignmentsRes, flatsRes] = await Promise.all([
      supabase
        .from('resident_details')
        .select(
          'resident_id, occupancy_type, two_wheeler_count, four_wheeler_count, registration_status, rejection_reason, approved_by, approved_at, created_at, updated_at'
        )
        .order('created_at', { ascending: false }),
      supabase.from('users').select('user_id, name, email, phone, type'),
      supabase
        .from('flat_assignments')
        .select('assignment_id, resident_id, flat_id, approval_status, ended_at, created_at')
        .order('created_at', { ascending: false }),
      supabase.from('flats').select('flat_id, wing, room_no, bhk'),
    ]);

    const firstError =
      detailsRes.error || usersRes.error || assignmentsRes.error || flatsRes.error;
    if (firstError) {
      console.error('GET /api/admin/registration-requests error:', firstError.message);
      return NextResponse.json({ error: firstError.message }, { status: 500 });
    }

    const users = new Map(
      ((usersRes.data ?? []) as UserRow[]).map((user) => [user.user_id, user])
    );
    const flats = new Map(
      ((flatsRes.data ?? []) as FlatRow[]).map((flat) => [Number(flat.flat_id), flat])
    );

    const assignmentsByResident = new Map<string, AssignmentRow[]>();
    for (const assignment of (assignmentsRes.data ?? []) as AssignmentRow[]) {
      const list = assignmentsByResident.get(assignment.resident_id) ?? [];
      list.push(assignment);
      assignmentsByResident.set(assignment.resident_id, list);
    }

    const requests = ((detailsRes.data ?? []) as ResidentDetailRow[]).map((detail) => {
      const user = users.get(detail.resident_id);
      const assignments = assignmentsByResident.get(detail.resident_id) ?? [];
      const primaryAssignment =
        [...assignments].sort((a, b) => {
          const priority = assignmentPriority(b) - assignmentPriority(a);
          if (priority !== 0) return priority;
          return String(b.created_at).localeCompare(String(a.created_at));
        })[0] ?? null;
      const flat = primaryAssignment ? flats.get(Number(primaryAssignment.flat_id)) : undefined;
      const approver = detail.approved_by ? users.get(detail.approved_by) : undefined;
      const userFallback = users.get(detail.resident_id);

      return {
        id: detail.resident_id,
        resident_id: detail.resident_id,
        full_name: user?.name || userFallback?.name || user?.email || 'Resident',
        email: user?.email || userFallback?.email || '',
        phone: user?.phone || userFallback?.phone || '',
        flat_id: primaryAssignment?.flat_id ?? null,
        assignment_id: primaryAssignment?.assignment_id ?? null,
        assignment_status: primaryAssignment?.approval_status ?? null,
        flats: flat
          ? {
              flat_id: flat.flat_id,
              wing: flat.wing,
              room_no: flat.room_no,
              bhk: flat.bhk,
            }
          : null,
        occupancy_type: detail.occupancy_type,
        two_wheeler_count: Number(detail.two_wheeler_count ?? 0),
        four_wheeler_count: Number(detail.four_wheeler_count ?? 0),
        status: detail.registration_status,
        rejection_reason: detail.rejection_reason,
        approved_by: detail.approved_by,
        approved_by_name: approver?.name || approver?.email || null,
        approved_at: detail.approved_at,
        reviewed_at: detail.approved_at,
        created_at: detail.created_at,
        updated_at: detail.updated_at,
      };
    });

    return NextResponse.json(
      { requests },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load registration requests.' },
      { status: 500 }
    );
  }
}
