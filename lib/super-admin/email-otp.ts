import { getSupabaseAuthClient } from '@/lib/supabase/admin';
import { getPendingSuperAdmin, normalizeEmail } from '@/lib/super-admin/accounts';
import { recordAuthEvent } from '@/lib/super-admin/audit';

export const GENERIC_OTP_MESSAGE =
  'If this email has a pending Super Admin account, a 6-digit verification code has been sent.';

export type EmailOtpResult =
  | { status: 'sent'; userId: string }
  | { status: 'not_eligible' }
  | { status: 'send_failed'; userId: string };

/**
 * Sends a Supabase email OTP only when an inactive SuperAdmin row exists and
 * its matching Auth user is not banned. Active Super Admins use password + TOTP
 * and never receive setup OTPs.
 */
export async function requestEmailOtpForPendingSuperAdmin(params: {
  email: string;
  ip?: string | null;
  userAgent?: string | null;
}): Promise<EmailOtpResult> {
  const email = normalizeEmail(params.email);
  const pending = await getPendingSuperAdmin(email);
  if (!pending) return { status: 'not_eligible' };

  const { profile } = pending;

  // Publishable client: Supabase Auth generates, stores and emails the OTP.
  // shouldCreateUser=false guarantees no new Auth account is created.
  const authClient = getSupabaseAuthClient();
  const { error } = await authClient.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false },
  });

  if (error) {
    await recordAuthEvent({
      eventType: 'EMAIL_OTP_FAILED',
      targetUserId: profile.id,
      targetEmail: email,
      ip: params.ip,
      userAgent: params.userAgent,
      metadata: { reason: 'otp_send_failed', code: error.code ?? error.status ?? 'unknown' },
    });
    return { status: 'send_failed', userId: profile.id };
  }

  await recordAuthEvent({
    eventType: 'EMAIL_OTP_REQUESTED',
    targetUserId: profile.id,
    targetEmail: email,
    ip: params.ip,
    userAgent: params.userAgent,
  });
  return { status: 'sent', userId: profile.id };
}
