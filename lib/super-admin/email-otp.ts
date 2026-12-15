import type { User } from '@supabase/supabase-js';
import { getSupabaseAdminClient, getSupabaseAuthClient } from '@/lib/supabase/admin';
import {
  getPendingInvitationForEmail,
  normalizeEmail,
  type InvitationRow,
} from '@/lib/super-admin/invitations';
import { recordAuthEvent } from '@/lib/super-admin/audit';

export const GENERIC_OTP_MESSAGE =
  'If this email has a pending Super Admin invitation, a 6-digit verification code has been sent.';

export type EmailOtpResult =
  | { status: 'sent'; invitationId: string }
  | { status: 'not_eligible' }
  | { status: 'send_failed'; invitationId: string };

async function resolvePendingInvitation(email: string): Promise<{
  invitation: InvitationRow;
  authUser: User;
} | null> {
  const normalized = normalizeEmail(email);
  const invitation = await getPendingInvitationForEmail(normalized);
  if (!invitation || !invitation.user_id) return null;

  const admin = getSupabaseAdminClient();
  const { data: authData, error: authError } = await admin.auth.admin.getUserById(
    invitation.user_id
  );
  const authUser = authData?.user;
  if (
    authError ||
    !authUser ||
    normalizeEmail(authUser.email || '') !== normalized ||
    (authUser as { banned_until?: string | null }).banned_until
  ) {
    return null;
  }

  return { invitation, authUser };
}

/**
 * Used by the verify-email page to reject emails that are not invited Super
 * Admins before rendering the OTP form.
 */
export async function isPendingSuperAdminEmail(email: string): Promise<boolean> {
  return (await resolvePendingInvitation(email)) !== null;
}

/**
 * Sends a Supabase email OTP only when a valid, unexpired, unrevoked PENDING
 * invitation exists for this email and is bound to an existing auth user with
 * the same email. Non-SuperAdmin emails are denied and never receive a code.
 */
export async function requestEmailOtpForPendingInvitation(params: {
  email: string;
  ip?: string | null;
  userAgent?: string | null;
}): Promise<EmailOtpResult> {
  const email = normalizeEmail(params.email);
  const context = await resolvePendingInvitation(email);

  if (!context) {
    return { status: 'not_eligible' };
  }

  const { invitation } = context;

  // Publishable client (no service key): Supabase Auth generates, stores and
  // emails the OTP. shouldCreateUser=false guarantees no new account is made.
  const authClient = getSupabaseAuthClient();
  const { error } = await authClient.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false },
  });

  if (error) {
    await recordAuthEvent({
      eventType: 'EMAIL_OTP_FAILED',
      targetUserId: invitation.user_id,
      targetEmail: email,
      invitationId: invitation.id,
      ip: params.ip,
      userAgent: params.userAgent,
      metadata: { reason: 'otp_send_failed', code: error.code ?? error.status ?? 'unknown' },
    });
    return { status: 'send_failed', invitationId: invitation.id };
  }

  await recordAuthEvent({
    eventType: 'EMAIL_OTP_REQUESTED',
    targetUserId: invitation.user_id,
    targetEmail: email,
    invitationId: invitation.id,
    ip: params.ip,
    userAgent: params.userAgent,
  });
  return { status: 'sent', invitationId: invitation.id };
}
