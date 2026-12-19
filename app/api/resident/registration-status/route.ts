import { NextRequest, NextResponse } from 'next/server';
import { verifySupabaseAccessToken } from '@/lib/supabase/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

export async function GET(req: NextRequest) {
  try {
    const auth = req.headers.get('authorization');
    const token = auth?.startsWith('Bearer ') ? auth.slice(7).trim() : null;
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const authUser = await verifySupabaseAccessToken(token);
    if (!authUser || !authUser.email) {
      return NextResponse.json({ error: 'Invalid or expired session' }, { status: 401 });
    }

    const admin = getSupabaseAdminClient();
    const [detailsRes, assignmentRes] = await Promise.all([
      admin
        .from('resident_details')
        .select('registration_status, rejection_reason, approved_by, approved_at')
        .eq('resident_id', authUser.id)
        .maybeSingle(),
      admin
        .from('flat_assignments')
        .select('approval_status')
        .eq('resident_id', authUser.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (detailsRes.error) throw new Error(detailsRes.error.message);
    if (assignmentRes.error) throw new Error(assignmentRes.error.message);

    const detail = detailsRes.data;
    const assignmentStatus = assignmentRes.data?.approval_status ?? null;
    let status: string | null = null;

    if (detail?.registration_status === 'Rejected') {
      status = 'Rejected';
    } else if (detail?.registration_status === 'Approved' || assignmentStatus === 'Approved') {
      status = 'Approved';
    } else if (detail?.registration_status) {
      status = detail.registration_status;
    } else if (assignmentStatus) {
      status = assignmentStatus;
    }

    return NextResponse.json(
      {
        status,
        rejection_reason: detail?.rejection_reason ?? null,
        approved_at: detail?.approved_at ?? null,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to check status' },
      { status: 500 }
    );
  }
}
