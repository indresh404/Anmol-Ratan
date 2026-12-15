import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkAuthRateLimit, isSuperAdminAuthConfigured } from '@/lib/super-admin/auth';
import { createSupabaseServerAuthClient } from '@/lib/supabase/ssr';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { isMissingSchemaError } from '@/lib/super-admin/invitations';
import { getRequestMeta, recordAuthEvent } from '@/lib/super-admin/audit';

const SCHEMA_ERROR =
  'Database schema is not initialized. Run supabase/schema.sql in the Supabase SQL editor, then try again.';

const schema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

interface ProfileRow {
  id: string;
  email: string;
  name: string | null;
  user_type: string;
  active: boolean;
}

export async function POST(req: Request) {
  if (!isSuperAdminAuthConfigured()) {
    return NextResponse.json(
      { error: 'Super Admin authentication is not configured on this server.' },
      { status: 503 }
    );
  }

  const { ip, userAgent } = getRequestMeta(req);

  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Enter your email and password.' },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const { password } = parsed.data;

    if (
      !checkAuthRateLimit(`sa-login:ip:${ip || 'unknown'}`, 40, 60_000) ||
      !checkAuthRateLimit(`sa-login:ip-email:${ip || 'unknown'}:${email}`, 8, 60_000)
    ) {
      return NextResponse.json(
        { error: 'Too many sign-in attempts. Please wait a minute and try again.' },
        { status: 429 }
      );
    }

    const supabase = await createSupabaseServerAuthClient();
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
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
    const { data: profileData, error: profileError } = await admin
      .from('users')
      .select('id, email, name, user_type, active')
      .eq('id', authData.user.id)
      .maybeSingle();

    if (profileError) {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => null);
      if (isMissingSchemaError(profileError)) {
        return NextResponse.json({ error: SCHEMA_ERROR }, { status: 503 });
      }
      throw new Error(profileError.message);
    }

    const profile = profileData as ProfileRow | null;
    const isActiveSuperAdmin =
      profile?.user_type === 'SuperAdmin' && profile?.active === true;

    // The protected public.users role (active SuperAdmin) is the source of
    // truth. Manually created Supabase Auth users with a password may not have
    // an invitation row, so an ACCEPTED invitation is recorded when present
    // for audit purposes but is not required to block a valid active role.
    let hasAcceptedInvitation = false;
    if (isActiveSuperAdmin) {
      const { data: invitation, error: invitationError } = await admin
        .from('invitations')
        .select('id')
        .eq('user_id', authData.user.id)
        .eq('status', 'ACCEPTED')
        .eq('email', email)
        .limit(1)
        .maybeSingle();
      if (invitationError) {
        await supabase.auth.signOut({ scope: 'local' }).catch(() => null);
        if (isMissingSchemaError(invitationError)) {
          return NextResponse.json({ error: SCHEMA_ERROR }, { status: 503 });
        }
        throw new Error(invitationError.message);
      }
      hasAcceptedInvitation = Boolean(invitation);
    }

    if (!isActiveSuperAdmin) {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => null);
      await recordAuthEvent({
        eventType: 'LOGIN_DENIED',
        targetUserId: authData.user.id,
        targetEmail: email,
        ip,
        userAgent,
        metadata: {
          reason: 'not_active_super_admin',
          role: profile?.user_type ?? null,
          active: profile?.active ?? null,
        },
      });
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }

    const [{ data: aalData }, { data: factorsData }] = await Promise.all([
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      supabase.auth.mfa.listFactors(),
    ]);

    const currentLevel = aalData?.currentLevel ?? null;
    const hasVerifiedTotp = Boolean(factorsData?.totp?.length);

    let next: string;
    if (currentLevel === 'aal2') {
      next = '/super-admin';
    } else if (hasVerifiedTotp) {
      next = '/super-admin/auth/verify-mfa';
    } else {
      next = '/super-admin/auth/setup-mfa';
    }

    await recordAuthEvent({
      eventType: 'LOGIN_SUCCESS',
      actorId: authData.user.id,
      actorEmail: email,
      actorName: profile?.name || email,
      targetUserId: authData.user.id,
      targetEmail: email,
      ip,
      userAgent,
      metadata: {
        method: 'password',
        invitationLinked: hasAcceptedInvitation,
        currentLevel,
        mfaRequired: hasVerifiedTotp,
        next,
      },
    });

    return NextResponse.json({
      ok: true,
      next,
      mfaRequired: hasVerifiedTotp,
      mfaEnrolled: hasVerifiedTotp,
    });
  } catch (error) {
    if (isMissingSchemaError(error)) {
      return NextResponse.json({ error: SCHEMA_ERROR }, { status: 503 });
    }
    console.error(
      '[super-admin/login] error:',
      error instanceof Error ? error.message : 'unknown error'
    );
    return NextResponse.json({ error: 'Authentication failed. Please try again.' }, { status: 500 });
  }
}
