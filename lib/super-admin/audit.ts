import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { appendAuditLog, readDatabase, writeDatabase } from './store';

export type AuthEventType =
  | 'SUPER_ADMIN_PROVISIONED'
  | 'INVITATION_CREATED'
  | 'INVITATION_REVOKED'
  | 'INVITATION_SENT'
  | 'INVITATION_EXPIRED'
  | 'INVITATION_ACCEPTED'
  | 'EMAIL_OTP_REQUESTED'
  | 'EMAIL_OTP_VERIFIED'
  | 'EMAIL_OTP_FAILED'
  | 'PASSWORD_SET'
  | 'PASSWORD_RESET_REQUESTED'
  | 'PASSWORD_CHANGED'
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILED'
  | 'LOGIN_DENIED'
  | 'LOGIN_BLOCKED_MFA'
  | 'LOGOUT'
  | 'MFA_ENROLL_STARTED'
  | 'MFA_ENROLLED'
  | 'MFA_CHALLENGE_CREATED'
  | 'MFA_VERIFIED'
  | 'MFA_FAILED'
  | 'ROLE_REVOKED'
  | 'ACCESS_DENIED';

export interface AuthEvent {
  eventType: AuthEventType;
  actorId?: string | null;
  actorEmail?: string | null;
  actorName?: string | null;
  targetUserId?: string | null;
  targetEmail?: string | null;
  invitationId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * Records an authentication event in both:
 *   1. public.auth_audit_logs (service-role only, append-only)
 *   2. the existing JSON dashboard audit feed
 *
 * Never pass passwords, OTPs, TOTP secrets, access tokens or service keys in
 * `metadata`.
 */
export async function recordAuthEvent(event: AuthEvent): Promise<void> {
  const metadata = {
    ...(event.metadata ?? {}),
    ...(event.ip ? { ip: event.ip } : {}),
    ...(event.userAgent ? { userAgent: event.userAgent.slice(0, 180) } : {}),
  };

  // 1. Database audit trail.
  try {
    const admin = getSupabaseAdminClient();
    await admin.from('auth_audit_logs').insert({
      event_type: event.eventType,
      actor_id: event.actorId ?? null,
      actor_email: event.actorEmail ?? null,
      target_user_id: event.targetUserId ?? null,
      target_email: event.targetEmail ?? null,
      invitation_id: event.invitationId ?? null,
      ip: event.ip ?? null,
      user_agent: event.userAgent ? event.userAgent.slice(0, 500) : null,
      metadata,
    });
  } catch {
    // Audit writes must never break an authentication flow.
  }

  // 2. Existing dashboard JSON audit feed.
  try {
    const db = readDatabase();
    appendAuditLog(db, {
      userId: event.actorId ?? event.targetUserId ?? 'AUTH',
      actor: event.actorName ?? event.actorEmail ?? 'System',
      role: 'SUPER_ADMIN',
      action: event.eventType,
      module: 'AUTH',
      relatedRecordId: event.invitationId ?? event.targetUserId ?? event.targetEmail ?? 'AUTH',
      previousValue: null,
      newValue: metadata,
      reason: `Authentication event: ${event.eventType}`,
    });
    writeDatabase(db);
  } catch {
    // The JSON feed is best-effort.
  }
}

/** Extracts client IP and user agent from a Request for audit rows. */
export function getRequestMeta(req: Request): { ip: string | null; userAgent: string | null } {
  return {
    ip: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null,
    userAgent: req.headers.get('user-agent'),
  };
}
