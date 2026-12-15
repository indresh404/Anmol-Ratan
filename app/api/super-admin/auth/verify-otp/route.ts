import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkAuthRateLimit, isSuperAdminAuthConfigured } from '@/lib/super-admin/auth';
import { createSupabaseServerAuthClient } from '@/lib/supabase/ssr';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import {
  getPendingInvitationForEmail,
  isMissingSchemaError,
  normalizeEmail,
  verifyPendingInvitationForUser,
} from '@/lib/super-admin/invitations';
import { getRequestMeta, recordAuthEvent } from '@/lib/super-admin/audit';

const schema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  token: z.string().trim().regex(/^[0-9]{6}$/, 'Enter the 6-digit verification code.'),
});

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
        { error: parsed.error.issues[0]?.message || 'Invalid verification code.' },
        { status: 400 }
      );
    }

    const email = normalizeEmail(parsed.data.email);
    const token = parsed.data.token;

    if (
      !checkAuthRateLimit(`sa-verify-otp:ip:${ip || 'unknown'}`, 30, 5 * 60_000) ||
      !checkAuthRateLimit(`sa-verify-otp:email:${email}`, 10, 5 * 60_000)
    ) {
      return NextResponse.json(
        { error: 'Too many verification attempts. Please wait before trying again.' },
        { status: 429 }
      );
    }

    // Only a live PENDING invitation bound to an auth user can verify.
    const pending = await getPendingInvitationForEmail(email);
    if (!pending || !pending.user_id) {
      await recordAuthEvent({
        eventType: 'EMAIL_OTP_FAILED',
        targetEmail: email,
        ip,
        userAgent,
        metadata: { reason: 'no_pending_invitation' },
      });
      return NextResponse.json(
        { error: 'Invalid or expired verification code.' },
        { status: 400 }
      );
    }

    const admin = getSupabaseAdminClient();
    const { data: authData, error: authError } = await admin.auth.admin.getUserById(
      pending.user_id
    );
    if (
      authError ||
      !authData.user ||
      normalizeEmail(authData.user.email || '') !== email
    ) {
      await recordAuthEvent({
        eventType: 'EMAIL_OTP_FAILED',
        targetUserId: pending.user_id,
        targetEmail: email,
        invitationId: pending.id,
        ip,
        userAgent,
        metadata: { reason: 'auth_user_binding_mismatch' },
      });
      return NextResponse.json(
        { error: 'Invalid or expired verification code.' },
        { status: 400 }
      );
    }

    // Verify the OTP server-side through Supabase Auth. The SSR client stores
    // the resulting aal1 session in Supabase cookies for the set-password step.
    const supabase = await createSupabaseServerAuthClient();
    const { data, error } = await supabase.auth.verifyOtp({
      email,
      token,
      type: 'email',
    });

    if (error || !data.user) {
      await recordAuthEvent({
        eventType: 'EMAIL_OTP_FAILED',
        targetUserId: pending.user_id,
        targetEmail: email,
        invitationId: pending.id,
        ip,
        userAgent,
        metadata: { reason: 'otp_rejected', code: error?.code ?? error?.status ?? 'unknown' },
      });
      return NextResponse.json(
        { error: 'Invalid or expired verification code.' },
        { status: 400 }
      );
    }

    const verifiedEmail = normalizeEmail(data.user.email || '');
    if (data.user.id !== pending.user_id || verifiedEmail !== email) {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => null);
      await recordAuthEvent({
        eventType: 'EMAIL_OTP_FAILED',
        targetUserId: pending.user_id,
        targetEmail: email,
        invitationId: pending.id,
        ip,
        userAgent,
        metadata: { reason: 'verified_identity_binding_mismatch' },
      });
      return NextResponse.json(
        { error: 'Invalid or expired verification code.' },
        { status: 400 }
      );
    }

    // Re-check the protected role and pending invitation after verification.
    const stillValid = await verifyPendingInvitationForUser(data.user.id, verifiedEmail);
    if (!stillValid) {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => null);
      await recordAuthEvent({
        eventType: 'EMAIL_OTP_FAILED',
        targetUserId: data.user.id,
        targetEmail: email,
        invitationId: pending.id,
        ip,
        userAgent,
        metadata: { reason: 'invitation_or_role_invalid_after_otp' },
      });
      return NextResponse.json(
        { error: 'Invalid or expired verification code.' },
        { status: 400 }
      );
    }

    await recordAuthEvent({
      eventType: 'EMAIL_OTP_VERIFIED',
      targetUserId: data.user.id,
      targetEmail: email,
      invitationId: pending.id,
      ip,
      userAgent,
    });

    return NextResponse.json({
      ok: true,
      next: '/super-admin/auth/set-password',
    });
  } catch (error) {
    if (isMissingSchemaError(error)) {
      return NextResponse.json(
        {
          error:
            'Database schema is not initialized. Run supabase/schema.sql in the Supabase SQL editor, then try again.',
        },
        { status: 503 }
      );
    }
    console.error(
      '[super-admin/verify-otp] error:',
      error instanceof Error ? error.message : 'unknown error'
    );
    return NextResponse.json({ error: 'Could not verify the code. Please try again.' }, { status: 500 });
  }
}
