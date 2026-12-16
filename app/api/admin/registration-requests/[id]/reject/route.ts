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

    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const rejectionReason = String(body?.reason || '').trim() || null;

    const supabase = getSupabaseAdminClient();

    const { data: reqRow, error: reqErr } = await supabase
      .from('resident_registration_requests')
      .select('id, status')
      .eq('id', id)
      .maybeSingle();

    if (reqErr || !reqRow) {
      return NextResponse.json({ error: 'Registration request not found.' }, { status: 404 });
    }

    if (reqRow.status !== 'Pending') {
      return NextResponse.json(
        { error: `Request has already been ${reqRow.status.toLowerCase()}.` },
        { status: 409 }
      );
    }

    const { error: updErr } = await supabase
      .from('resident_registration_requests')
      .update({
        status: 'Rejected',
        rejection_reason: rejectionReason,
        reviewed_by: session.userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', reqRow.id)
      .eq('status', 'Pending');

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Rejection failed.' },
      { status: 500 }
    );
  }
}
