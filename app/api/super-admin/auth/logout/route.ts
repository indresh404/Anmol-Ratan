import { NextResponse } from 'next/server';
import { isSuperAdminAuthConfigured } from '@/lib/super-admin/auth';
import { createSupabaseServerAuthClient } from '@/lib/supabase/ssr';
import { getRequestMeta, recordAuthEvent } from '@/lib/super-admin/audit';

export async function POST(req: Request) {
  const { ip, userAgent } = getRequestMeta(req);

  if (!isSuperAdminAuthConfigured()) {
    return NextResponse.json({ error: 'Authentication is not configured.' }, { status: 503 });
  }

  try {
    const supabase = await createSupabaseServerAuthClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      await recordAuthEvent({
        eventType: 'LOGOUT',
        actorId: user.id,
        actorEmail: user.email ?? null,
        targetUserId: user.id,
        targetEmail: user.email ?? null,
        ip,
        userAgent,
      });
    }

    const { error } = await supabase.auth.signOut({ scope: 'global' });
    if (error) {
      // Always clear the local cookie session even if the global revoke failed.
      await supabase.auth.signOut({ scope: 'local' }).catch(() => null);
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(
      '[super-admin/logout] error:',
      error instanceof Error ? error.message : 'unknown error'
    );
    return NextResponse.json({ error: 'Could not sign out.' }, { status: 500 });
  }
}
