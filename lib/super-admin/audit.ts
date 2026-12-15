import { appendAuditLog, readDatabase, writeDatabase } from './store';

export type AuthEventType =
  | 'SUPER_ADMIN_PROVISIONED'
  | 'INVITATION_SENT'
  | 'INVITATION_ACCEPTED'
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILED'
  | 'LOGIN_DENIED'
  | 'LOGOUT'
  | 'PASSWORD_RESET_REQUESTED'
  | 'PASSWORD_CHANGED'
  | 'ACCESS_DENIED';

export interface AuthEvent {
  eventType: AuthEventType;
  actorId?: string | null;
  actorEmail?: string | null;
  actorName?: string | null;
  targetUserId?: string | null;
  targetEmail?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * Records an authentication event in the dashboard audit feed.
 *
 * Never pass passwords, access tokens or service keys in `metadata`.
 * The database schema intentionally stays at three tables; the existing
 * JSON-backed audit feed is the audit store for this project.
 */
export async function recordAuthEvent(event: AuthEvent): Promise<void> {
  try {
    const db = readDatabase();
    appendAuditLog(db, {
      userId: event.actorId ?? event.targetUserId ?? 'AUTH',
      actor: event.actorName ?? event.actorEmail ?? 'System',
      role: 'SUPER_ADMIN',
      action: event.eventType,
      module: 'AUTH',
      relatedRecordId: event.targetUserId ?? event.targetEmail ?? 'AUTH',
      previousValue: null,
      newValue: {
        ...(event.metadata ?? {}),
        ...(event.ip ? { ip: event.ip } : {}),
        ...(event.userAgent ? { userAgent: event.userAgent.slice(0, 180) } : {}),
      },
      reason: `Authentication event: ${event.eventType}`,
    });
    writeDatabase(db);
  } catch {
    // Audit logging must never break a login or invitation flow.
  }
}
