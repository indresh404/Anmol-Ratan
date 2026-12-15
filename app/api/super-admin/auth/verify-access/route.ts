import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isSuperAdminAuthConfigured } from '@/lib/super-admin/auth';
import { getSupabaseAdminClient, getSupabaseAuthClient } from '@/lib/supabase/admin';

const schema = z.object({ accessToken: z.string().min(20) });

interface ProfileRow {
  email: string;
  name: string | null;
  user_type: string;
  active: boolean;
}

/**
 * Verifies a Supabase access token (from a recovery link) belongs to an
 * active Super Admin. Used by the reset-password page. Roles always come from
 * the database, never from the token's metadata.
 */
export async function POST(req: Request) {
  if (!isSuperAdminAuthConfigured()) {
    return NextResponse.json({ valid: false, error: 'Authentication is not configured.' }, { status: 503 });
  }

  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ valid: false, error: 'Missing session.' }, { status: 400 });
    }

    const authClient = getSupabaseAuthClient();
    const { data, error } = await authClient.auth.getUser(parsed.data.accessToken);
    if (error || !data.user) {
      return NextResponse.json(
        { valid: false, error: 'The recovery link is invalid or has expired.' },
        { status: 401 }
      );
    }

    const admin = getSupabaseAdminClient();
    const { data: profileData } = await admin
      .from('users')
      .select('email, name, user_type, active')
      .eq('id', data.user.id)
      .maybeSingle();

    const profile = profileData as ProfileRow | null;
    if (!profile || profile.user_type !== 'SuperAdmin' || !profile.active) {
      return NextResponse.json(
        { valid: false, error: 'This account is not an active Super Admin.' },
        { status: 403 }
      );
    }

    return NextResponse.json({ valid: true, email: profile.email, name: profile.name });
  } catch (error) {
    console.error(
      '[super-admin/verify-access] error:',
      error instanceof Error ? error.message : 'unknown error'
    );
    return NextResponse.json({ valid: false, error: 'Could not verify the session.' }, { status: 500 });
  }
}
