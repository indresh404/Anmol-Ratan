import { getSupabaseAdminClient } from '@/lib/supabase/admin';

/**
 * Records a Super Admin write action in the supporting auth_audit_logs table.
 * Audit failures never block the underlying business mutation.
 */
export async function recordSuperAdminAction(
  actor: { userId: string; email: string },
  action: string,
  targetId: string | number,
  metadata: Record<string, unknown> = {}
): Promise<void> {
  const { error } = await getSupabaseAdminClient().from('auth_audit_logs').insert({
    event_type: action,
    actor_id: actor.userId,
    actor_email: actor.email,
    target_email: null,
    target_user_id: null,
    metadata: { targetId: String(targetId), ...metadata },
  });

  if (error) {
    console.error(`[super-admin/audit] ${action} could not be recorded:`, error.message);
  }
}
