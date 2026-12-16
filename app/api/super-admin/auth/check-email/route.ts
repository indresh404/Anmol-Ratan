import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkAuthRateLimit, isSuperAdminAuthConfigured } from '@/lib/super-admin/auth';
import {
  getProfileByEmail,
  isMissingSchemaError,
  normalizeEmail,
} from '@/lib/super-admin/accounts';
import {
  GENERIC_OTP_MESSAGE,
  requestEmailOtpForPendingSuperAdmin,
} from '@/lib/super-admin/email-otp';
import { getRequestMeta, recordAuthEvent } from '@/lib/super-admin/audit';

const schema = z.object({ email: z.string().trim().email('Enter a valid email address.') });

const SCHEMA_ERROR =
  'Database schema is not initialized. Run supabase/schema.sql in the Supabase SQL editor, then try again.';
const DENIED_MESSAGE = 'This email is not authorized for Super Admin access.';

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

    const profile = await getProfileByEmail(email);
    if (!profile || profile.user_type !== 'SuperAdmin') {
      await recordAuthEvent({
        eventType: 'ACCESS_DENIED',
        targetEmail: email,
        ip,
        userAgent,
        metadata: { flow: 'check_email', reason: 'email_not_authorized' },
      });
      return NextResponse.json({ next: 'denied', error: DENIED_MESSAGE }, { status: 403 });
    }

    // Password already set: only password + TOTP are needed. No OTP again.
    if (profile.active) {
      return NextResponse.json({
        next: 'password',
        message: 'Enter your password to continue.',
      });
    }

    const otpResult = await requestEmailOtpForPendingSuperAdmin({ email, ip, userAgent });

    if (otpResult.status === 'not_eligible') {
      await recordAuthEvent({
        eventType: 'ACCESS_DENIED',
        targetUserId: profile.id,
        targetEmail: email,
        ip,
        userAgent,
        metadata: { flow: 'check_email', reason: 'pending_account_not_eligible' },
      });
      return NextResponse.json({ next: 'denied', error: DENIED_MESSAGE }, { status: 403 });
    }

    if (otpResult.status === 'send_failed') {
      return NextResponse.json(
        { error: 'Could not send the verification code. Please try again shortly.' },
        { status: 502 }
      );
    }

    return NextResponse.json({ next: 'verify-email', message: GENERIC_OTP_MESSAGE });
  } catch (error) {
    if (isMissingSchemaError(error)) {
      return NextResponse.json({ error: SCHEMA_ERROR }, { status: 503 });
    }
    console.error(
      '[super-admin/check-email] error:',
      error instanceof Error ? error.message : 'unknown error'
    );
    return NextResponse.json({ error: 'Could not process the request.' }, { status: 500 });
  }
}
