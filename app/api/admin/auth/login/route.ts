import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerAuthClient } from '@/lib/supabase/ssr';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const email = String(body?.email || '').trim().toLowerCase();
    const password = String(body?.password || '');

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 });
    }

    const supabase = await createSupabaseServerAuthClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });

    if (error || !data.user) {
      return NextResponse.json(
        { error: error?.message || 'Invalid email or password.' },
        { status: 401 }
      );
    }

    const adminClient = getSupabaseAdminClient();
    const { data: profile, error: profileError } = await adminClient
      .from('users')
      .select('user_id, email, name, type, status')
      .eq('user_id', data.user.id)
      .maybeSingle();

    if (profileError) {
      console.error('[admin/login] public.users query error:', profileError.message);
      await supabase.auth.signOut();
      return NextResponse.json({ error: 'Unable to verify account in database.' }, { status: 500 });
    }

    if (!profile) {
      await supabase.auth.signOut();
      return NextResponse.json({ error: 'Account not found in society directory.' }, { status: 403 });
    }

    if (String(profile.status || '').trim().toLowerCase() !== 'active') {
      await supabase.auth.signOut();
      return NextResponse.json({ error: 'Account is inactive.' }, { status: 403 });
    }

    const normalizedRole = String(profile.type || '').trim().toLowerCase();
    if (normalizedRole !== 'admin' && normalizedRole !== 'super_admin') {
      await supabase.auth.signOut();
      return NextResponse.json(
        { error: 'This account does not have Admin portal access.' },
        { status: 403 }
      );
    }

    return NextResponse.json({
      user: {
        id: profile.user_id,
        name: profile.name || 'Committee Member',
        email: profile.email,
        role: normalizedRole === 'super_admin' ? 'SuperAdmin' : 'Admin',
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to sign in.' },
      { status: 500 }
    );
  }
}
