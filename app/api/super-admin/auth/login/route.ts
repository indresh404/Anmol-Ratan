import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  checkAuthRateLimit,
  createSessionToken,
  getSuperAdminCookieName,
  getSuperAdminCookieOptions,
  isSuperAdminAuthConfigured,
} from '@/lib/super-admin/auth';
import { getSupabaseAdminClient, getSupabaseAuthClient } from '@/lib/supabase/admin';
import { recordAuthEvent } from '@/lib/super-admin/audit';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

interface UserProfileRow {
  email?: string | null;
  name?: string | null;
  user_type?: string | null;
  active?: boolean | null;
}

export async function POST(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const userAgent = req.headers.get('user-agent');

  if (!isSuperAdminAuthConfigured()) {
    return NextResponse.json(
      {
        error:
          'Super Admin sign-in is not configured on this server. Set SUPABASE_SECRET_KEY and run the provisioning script.',
      },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Enter a valid email address and password.' }, { status: 400 });
    }

    const email = parsed.data.email.trim().toLowerCase();
    const { password } = parsed.data;

    if (!checkAuthRateLimit(`super-admin-login:${ip}:${email}`, 8, 60_000)) {
      return NextResponse.json(
        { error: 'Too many sign-in attempts. Please wait a minute and try again.' },
        { status: 429 }
      );
    }

    const authClient = getSupabaseAuthClient();
    const { data: authData, error: authError } = await authClient.auth.signInWithPassword({
      email,
      password,
    });

    if (authError || !authData.user) {
      await recordAuthEvent({
        eventType: 'LOGIN_FAILED',
        targetEmail: email,
        ip,
        userAgent,
        metadata: { reason: 'invalid_credentials' },
      });
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }

    const admin = getSupabaseAdminClient();
    const { data: profileData } = await admin
      .from('users')
      .select('email, name, user_type, active')
      .eq('id', authData.user.id)
      .maybeSingle();

    const profile = profileData as UserProfileRow | null;

    // The trusted role is read from the database — never from the client or
    // from user metadata.
    if (!profile || profile.user_type !== 'SuperAdmin') {
      await recordAuthEvent({
        eventType: 'LOGIN_DENIED',
        targetUserId: authData.user.id,
        targetEmail: email,
        ip,
        userAgent,
        metadata: { reason: 'not_super_admin', role: profile?.user_type ?? null },
      });
      return NextResponse.json(
        { error: 'Access denied. This account does not have Super Admin access.' },
        { status: 403 }
      );
    }

    if (profile.active !== true) {
      await recordAuthEvent({
        eventType: 'LOGIN_DENIED',
        targetUserId: authData.user.id,
        targetEmail: email,
        ip,
        userAgent,
        metadata: { reason: 'account_inactive' },
      });
      return NextResponse.json(
        {
          error:
            'This account is not active yet. Finish the invitation password setup or contact the system developer.',
        },
        { status: 403 }
      );
    }

    const name = profile.name || email;
    const { token, maxAgeSeconds } = createSessionToken(authData.user.id);

    await recordAuthEvent({
      eventType: 'LOGIN_SUCCESS',
      actorId: authData.user.id,
      actorEmail: email,
      actorName: name,
      targetUserId: authData.user.id,
      targetEmail: email,
      ip,
      userAgent,
      metadata: { method: 'password' },
    });

    const res = NextResponse.json({ ok: true, user: { name, email } });
    res.cookies.set(getSuperAdminCookieName(), token, getSuperAdminCookieOptions(maxAgeSeconds));
    return res;
  } catch (error) {
    console.error(
      '[super-admin/login] unexpected error:',
      error instanceof Error ? error.message : 'unknown error'
    );
    return NextResponse.json({ error: 'Authentication failed. Please try again.' }, { status: 500 });
  }
}
