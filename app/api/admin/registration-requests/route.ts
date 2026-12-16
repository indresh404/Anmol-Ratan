import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { getAdminSession } from '@/lib/admin/auth';

export async function GET() {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from('resident_registration_requests')
      .select(
        'id, full_name, email, phone, room_id, occupancy_type, status, rejection_reason, reviewed_by, reviewed_at, created_at, rooms(wing, room_number, bhk)'
      )
      .order('created_at', { ascending: false });

    if (error) {
      console.error('GET /api/admin/registration-requests error:', error.message);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      { requests: data || [] },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load registration requests.' },
      { status: 500 }
    );
  }
}
