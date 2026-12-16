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
      .select('id, email, name, user_type, active')
      .eq('id', data.user.id)
      .maybeSingle();

    if (profileError || !profile || !profile.active) {
      await supabase.auth.signOut();
      return NextResponse.json({ error: 'Account is inactive or not found.' }, { status: 403 });
    }

    if (profile.user_type !== 'Admin' && profile.user_type !== 'SuperAdmin') {
      await supabase.auth.signOut();
      return NextResponse.json(
        { error: 'This account does not have Admin portal access.' },
        { status: 403 }
      );
    }

    return NextResponse.json({
      user: {
        id: profile.id,
        name: profile.name || 'Committee Member',
        email: profile.email,
        role: profile.user_type,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to sign in.' },
      { status: 500 }
    );
  }
}
