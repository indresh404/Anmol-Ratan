import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { verifySupabaseAccessToken } from '@/lib/supabase/server';

export async function GET(request: Request) {
  const authorization = request.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  const authUser = await verifySupabaseAccessToken(authorization.slice(7).trim());
  if (!authUser?.email) {
    return NextResponse.json({ error: 'Your session is invalid or expired.' }, { status: 401 });
  }

  try {
    const { data: profile, error } = await getSupabaseAdminClient()
      .from('users')
      .select('id, name, email, user_type, active')
      .eq('id', authUser.id)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!profile || profile.user_type !== 'Admin' || !profile.active) {
      return NextResponse.json({ error: 'This account is not an active Society Admin.' }, { status: 403 });
    }

    return NextResponse.json({
      user: { id: profile.id, name: profile.name, email: profile.email },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Could not verify admin account.' },
      { status: 500 }
    );
  }
}
