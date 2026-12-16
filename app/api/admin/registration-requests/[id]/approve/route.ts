import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { getAdminSession } from '@/lib/admin/auth';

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
    const { id } = await context.params;
    const supabase = getSupabaseAdminClient();

    // 1. Fetch and verify request is still Pending
    const { data: reqRow, error: reqErr } = await supabase
      .from('resident_registration_requests')
      .select('id, full_name, email, phone, room_id, occupancy_type, status')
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

    const email = reqRow.email.trim().toLowerCase();

    // 2. Locate existing user via indexed public.users lookup (avoids slow listUsers())
    const { data: existingUser } = await supabase
      .from('users')
      .select('id')
      .ilike('email', email)
      .maybeSingle();

    let userId = existingUser?.id;
    if (!userId) {
      const { data: createdAuth, error: authErr } = await supabase.auth.admin.createUser({
        email,
        email_confirm: true,
      });
      if (authErr || !createdAuth.user) {
        return NextResponse.json(
          { error: authErr?.message || 'Failed to create Auth account.' },
          { status: 500 }
        );
      }
      userId = createdAuth.user.id;
    }

    // 4. Upsert public.users with Resident role & active = true
    const { error: userErr } = await supabase.from('users').upsert(
      {
        id: userId,
        email,
        name: reqRow.full_name,
        phone: reqRow.phone,
        user_type: 'Resident',
        profile_completed: true,
        active: true,
      },
      { onConflict: 'id' }
    );

    if (userErr) {
      return NextResponse.json({ error: userErr.message }, { status: 500 });
    }

    // 5. Upsert public.user_rooms with approved = true
    const { error: urErr } = await supabase.from('user_rooms').upsert(
      {
        user_id: userId,
        room_id: reqRow.room_id,
        occupancy_type: reqRow.occupancy_type,
        approved: true,
      },
      { onConflict: 'user_id' }
    );

    if (urErr) {
      return NextResponse.json({ error: urErr.message }, { status: 500 });
    }

    // 6. Mark request Approved
    const { error: updErr } = await supabase
      .from('resident_registration_requests')
      .update({
        status: 'Approved',
        reviewed_by: session.userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', reqRow.id)
      .eq('status', 'Pending');

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }

    // 7. Trigger password setup email
    const { error: emailErr } = await supabase.auth.resetPasswordForEmail(email);
    console.info(`[admin/approve] request=${id} completed in ${Date.now() - startedAt}ms`);

    return NextResponse.json({
      ok: true,
      emailSent: !emailErr,
      emailWarning: emailErr ? emailErr.message : undefined,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Approval failed.' },
      { status: 500 }
    );
  }
}
