import { NextResponse } from 'next/server';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

export async function GET() {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { data, error } = await getSupabaseAdminClient()
      .from('auth_audit_logs')
      .select('id, event_type, actor_id, actor_email, target_user_id, target_email, invitation_id, metadata, created_at')
      .order('created_at', { ascending: false })
      .limit(500);

    if (error) throw new Error(error.message);
    const logs = (data ?? []).map((log) => {
      const metadata =
        log.metadata && typeof log.metadata === 'object' && !Array.isArray(log.metadata)
          ? (log.metadata as Record<string, unknown>)
          : {};
      const targetId = typeof metadata.targetId === 'string' ? metadata.targetId : '';
      const reason = typeof metadata.reason === 'string'
        ? metadata.reason
        : `Recorded event: ${log.event_type}`;
      const moduleName =
        log.event_type.startsWith('INVITATION') || log.event_type.startsWith('ROLE_')
          ? 'SUPER_ADMIN_ACCESS'
          : log.event_type.startsWith('ROOM') || log.event_type.startsWith('RESIDENT')
            ? 'ROOM_MANAGEMENT'
            : log.event_type.startsWith('MAINTENANCE') || log.event_type.startsWith('LATE_')
              ? 'MAINTENANCE_BILLING'
              : log.event_type.startsWith('INTEREST')
                ? 'INTEREST_SETTINGS'
                : 'AUTHENTICATION';

      return {
        id: String(log.id),
        userId: log.actor_id || log.target_user_id || 'SYSTEM',
        actor: log.actor_email || 'System',
        role: 'SUPER_ADMIN',
        action: log.event_type,
        module: moduleName,
        relatedRecordId: targetId || log.invitation_id || log.target_user_id || '',
        reason,
        timestamp: log.created_at,
        referenceId: `AUD-${log.id}`,
        previousValue: null,
        newValue: metadata,
      };
    });

    return NextResponse.json({ logs }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load audit logs.' },
      { status: 500 }
    );
  }
}
