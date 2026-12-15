import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isSuperAdminAuthConfigured } from '@/lib/super-admin/auth';
import { getSupabaseAuthClient } from '@/lib/supabase/admin';
import {
  acceptSuperAdminInvitation,
  validateSuperAdminInvitation,
} from '@/lib/super-admin/invitations';
import { recordAuthEvent } from '@/lib/super-admin/audit';

const schema = z.object({ accessToken: z.string().min(20) });

export async function POST(req: Request) {
  if (!isSuperAdminAuthConfigured()) {
    return NextResponse.json({ error: 'Authentication is not configured.' }, { status: 503 });
  }

  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Missing invitation session.' }, { status: 400 });
    }

    const authClient = getSupabaseAuthClient();
    const { data, error } = await authClient.auth.getUser(parsed.data.accessToken);
    if (error || !data.user || !data.user.email) {
      return NextResponse.json(
        { error: 'The invitation link is invalid or has expired.' },
        { status: 401 }
      );
    }

    const validation = await validateSuperAdminInvitation(data.user.id, data.user.email);
    if (!validation.valid) {
      return NextResponse.json({ error: validation.message }, { status: 403 });
    }

    await acceptSuperAdminInvitation(data.user.id);

    await recordAuthEvent({
      eventType: 'INVITATION_ACCEPTED',
      targetUserId: data.user.id,
      targetEmail: data.user.email,
      ip: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null,
      userAgent: req.headers.get('user-agent'),
      metadata: { role: 'SuperAdmin' },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(
      '[super-admin/invite/accept] error:',
      error instanceof Error ? error.message : 'unknown error'
    );
    return NextResponse.json(
      { error: 'Could not activate the account. Please try again.' },
      { status: 500 }
    );
  }
}
