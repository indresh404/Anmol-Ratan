import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkAuthRateLimit, isSuperAdminAuthConfigured } from '@/lib/super-admin/auth';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import {
  isMissingSchemaError,
  normalizeEmail,
} from '@/lib/super-admin/invitations';
import {
  GENERIC_OTP_MESSAGE,
  requestEmailOtpForPendingInvitation,
} from '@/lib/super-admin/email-otp';
import { getRequestMeta, recordAuthEvent } from '@/lib/super-admin/audit';

const schema = z.object({ email: z.string().trim().email('Enter a valid email address.') });

const SCHEMA_ERROR =
  'Database schema is not initialized. Run supabase/schema.sql in the Supabase SQL editor, then try again.';
const DENIED_MESSAGE = 'This email is not authorized for Super Admin access.';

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
        { error: parsed.error.issues[0]?.message || 'Enter a valid email address.' },
        { status: 400 }
      );
    }

    const email = normalizeEmail(parsed.data.email);

    if (
      !checkAuthRateLimit(`sa-check-email:ip:${ip || 'unknown'}`, 30, 60_000) ||
      !checkAuthRateLimit(`sa-check-email:email:${email}`, 6, 60_000)
    ) {
      return NextResponse.json(
        { error: 'Too many requests. Please wait a minute and try again.' },
        { status: 429 }
      );
    }

    const admin = getSupabaseAdminClient();
    const { data: profileData, error: profileError } = await admin
      .from('users')
      .select('id, email, name, user_type, active')
      .eq('email', email)
      .maybeSingle();

    if (profileError) {
      if (isMissingSchemaError(profileError)) {
        return NextResponse.json({ error: SCHEMA_ERROR }, { status: 503 });
      }
      throw new Error(profileError.message);
    }

    const profile = profileData as ProfileRow | null;
    const isActiveSuperAdmin =
      profile?.user_type === 'SuperAdmin' && profile?.active === true;

    // Returning active Super Admins already set their password: go straight to
    // the email + password + TOTP login flow. Never ask them to set it again.
    if (isActiveSuperAdmin) {
      return NextResponse.json({
        next: 'password',
        message: 'Enter your password to continue.',
      });
    }

    // Pending invitation: send the 6-digit email OTP. This is the only email
    // type allowed to continue without a password.
    const otpResult = await requestEmailOtpForPendingInvitation({ email, ip, userAgent });

    if (otpResult.status === 'not_eligible') {
      await recordAuthEvent({
        eventType: 'ACCESS_DENIED',
        targetEmail: email,
        ip,
        userAgent,
        metadata: { flow: 'check_email', reason: 'email_not_authorized' },
      });
      return NextResponse.json(
        { next: 'denied', error: DENIED_MESSAGE },
        { status: 403 }
      );
    }

    if (otpResult.status === 'send_failed') {
      return NextResponse.json(
        { error: 'Could not send the verification code. Please try again shortly.' },
        { status: 502 }
      );
    }

    return NextResponse.json({
      next: 'verify-email',
      message: GENERIC_OTP_MESSAGE,
    });
  } catch (error) {
    if (isMissingSchemaError(error)) {
      return NextResponse.json({ error: SCHEMA_ERROR }, { status: 503 });
    }
    console.error(
      '[super-admin/check-email] error:',
      error instanceof Error ? error.message : 'unknown error'
    );
    await recordAuthEvent({
      eventType: 'ACCESS_DENIED',
      ip,
      userAgent,
      metadata: { flow: 'check_email', reason: 'server_error' },
    });
    return NextResponse.json({ error: 'Could not process the request.' }, { status: 500 });
  }
}
