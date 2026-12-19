import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { getAdminSession } from '@/lib/admin/auth';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id: residentId } = await context.params;
    const body = await request.json().catch(() => ({}));
    const rejectionReason = String(body?.reason || '').trim() || null;

    const supabase = getSupabaseAdminClient();

    const { data: details, error: detailsError } = await supabase
      .from('resident_details')
      .select('resident_id, registration_status')
      .eq('resident_id', residentId)
      .maybeSingle();

    if (detailsError || !details) {
      return NextResponse.json({ error: 'Resident registration request not found.' }, { status: 404 });
    }

    if (details.registration_status !== 'Pending') {
      return NextResponse.json(
        { error: `Request has already been ${details.registration_status.toLowerCase()}.` },
        { status: 409 }
      );
    }

    const { error: detailsUpdateError } = await supabase
      .from('resident_details')
      .update({
        registration_status: 'Rejected',
        rejection_reason: rejectionReason,
        approved_by: null,
        approved_at: null,
      })
      .eq('resident_id', residentId)
      .eq('registration_status', 'Pending');

    if (detailsUpdateError) {
      return NextResponse.json({ error: detailsUpdateError.message }, { status: 500 });
    }

    const { error: assignmentError } = await supabase
      .from('flat_assignments')
      .update({ approval_status: 'Rejected' })
      .eq('resident_id', residentId)
      .eq('approval_status', 'Pending')
      .is('ended_at', null);

    if (assignmentError) {
      return NextResponse.json({ error: assignmentError.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Rejection failed.' },
      { status: 500 }
    );
  }
}
