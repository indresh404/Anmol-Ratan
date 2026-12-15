import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkAuthRateLimit, isSuperAdminAuthConfigured } from '@/lib/super-admin/auth';
import { isMissingSchemaError, normalizeEmail } from '@/lib/super-admin/invitations';
import {
  GENERIC_OTP_MESSAGE,
  requestEmailOtpForPendingInvitation,
} from '@/lib/super-admin/email-otp';
import { getRequestMeta, recordAuthEvent } from '@/lib/super-admin/audit';

const schema = z.object({ email: z.string().trim().email('Enter a valid email address.') });

const GENERIC = {
  ok: true,
  message: GENERIC_OTP_MESSAGE,
};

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
      !checkAuthRateLimit(`sa-request-otp:ip:${ip || 'unknown'}`, 20, 60_000) ||
      !checkAuthRateLimit(`sa-request-otp:email:${email}`, 4, 5 * 60_000)
    ) {
      return NextResponse.json(
        { error: 'Too many verification code requests. Please wait before trying again.' },
        { status: 429 }
      );
    }

    const result = await requestEmailOtpForPendingInvitation({ email, ip, userAgent });

    if (result.status === 'not_eligible') {
      await recordAuthEvent({
        eventType: 'ACCESS_DENIED',
        targetEmail: email,
        ip,
        userAgent,
        metadata: { flow: 'request_otp', reason: 'email_not_authorized' },
      });
      return NextResponse.json(
        { next: 'denied', error: DENIED_MESSAGE },
        { status: 403 }
      );
    }

    if (result.status === 'send_failed') {
      return NextResponse.json(
        { error: 'Could not send the verification code. Please try again shortly.' },
        { status: 502 }
      );
    }

    return NextResponse.json(GENERIC);
  } catch (error) {
    if (isMissingSchemaError(error)) {
      return NextResponse.json({ error: SCHEMA_ERROR }, { status: 503 });
    }
    console.error(
      '[super-admin/request-otp] error:',
      error instanceof Error ? error.message : 'unknown error'
    );
    return NextResponse.json(
      { error: 'Could not send the verification code. Please try again shortly.' },
      { status: 500 }
    );
  }
}
