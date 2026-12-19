import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { getAdminSession } from '@/lib/admin/auth';
import { isPhoneRegistrationEmail } from '@/lib/resident/phone';

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const startedAt = Date.now();
    const { id: residentId } = await context.params;
    const supabase = getSupabaseAdminClient();

    const [detailsRes, userRes, pendingRes, activeRes] = await Promise.all([
      supabase
        .from('resident_details')
        .select('resident_id, occupancy_type, registration_status, rejection_reason')
        .eq('resident_id', residentId)
        .maybeSingle(),
      supabase
        .from('users')
        .select('user_id, name, email, phone, type, status')
        .eq('user_id', residentId)
        .maybeSingle(),
      supabase
        .from('flat_assignments')
        .select('assignment_id, resident_id, flat_id, approval_status, ended_at')
        .eq('resident_id', residentId)
        .eq('approval_status', 'Pending')
        .is('ended_at', null)
        .maybeSingle(),
      supabase
        .from('flat_assignments')
        .select('assignment_id, resident_id, flat_id, approval_status, ended_at')
        .eq('resident_id', residentId)
        .eq('approval_status', 'Approved')
        .is('ended_at', null)
        .maybeSingle(),
    ]);

    if (detailsRes.error) throw new Error(detailsRes.error.message);
    if (userRes.error) throw new Error(userRes.error.message);
    if (pendingRes.error) throw new Error(pendingRes.error.message);
    if (activeRes.error) throw new Error(activeRes.error.message);

    const details = detailsRes.data;
    const user = userRes.data;
    const pendingAssignment = pendingRes.data;
    const activeAssignment = activeRes.data;

    if (!details || !user) {
      return NextResponse.json({ error: 'Resident registration request not found.' }, { status: 404 });
    }
    if (details.registration_status !== 'Pending') {
      return NextResponse.json(
        { error: `Request has already been ${details.registration_status.toLowerCase()}.` },
        { status: 409 }
      );
    }
    if (!pendingAssignment && !activeAssignment) {
      return NextResponse.json(
        { error: 'No flat assignment is attached to this registration. Ask the resident to complete their profile first.' },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();

    const { error: detailsUpdateError } = await supabase
      .from('resident_details')
      .update({
        registration_status: 'Approved',
        rejection_reason: null,
        approved_by: session.userId,
        approved_at: now,
      })
      .eq('resident_id', residentId)
      .eq('registration_status', 'Pending');
    if (detailsUpdateError) {
      return NextResponse.json({ error: detailsUpdateError.message }, { status: 500 });
    }

    if (pendingAssignment) {
      const { error: assignError } = await supabase
        .from('flat_assignments')
        .update({
          approval_status: 'Approved',
          approved_by: session.userId,
          approved_at: now,
        })
        .eq('assignment_id', pendingAssignment.assignment_id)
        .eq('approval_status', 'Pending');
      if (assignError) {
        await supabase
          .from('resident_details')
          .update({
            registration_status: 'Pending',
            rejection_reason: null,
            approved_by: null,
            approved_at: null,
          })
          .eq('resident_id', residentId);
        return NextResponse.json({ error: assignError.message }, { status: 500 });
      }
    }

    const email = String(user.email || '').trim().toLowerCase();
    const passwordAlreadySet = isPhoneRegistrationEmail(email);
    let emailErr: { message?: string } | null = null;
    if (!passwordAlreadySet) {
      if (email) {
        const resetResult = await supabase.auth.resetPasswordForEmail(email);
        emailErr = resetResult.error;
      } else {
        emailErr = { message: 'Resident email is missing.' };
      }
    }
    console.info(`[admin/approve] resident=${residentId} completed in ${Date.now() - startedAt}ms`);

    return NextResponse.json({
      ok: true,
      passwordAlreadySet,
      emailSent: !passwordAlreadySet && !emailErr,
      emailWarning: emailErr?.message ? emailErr.message : undefined,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Approval failed.' },
      { status: 500 }
    );
  }
}
