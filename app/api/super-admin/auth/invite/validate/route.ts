import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isSuperAdminAuthConfigured } from '@/lib/super-admin/auth';
import { getSupabaseAuthClient } from '@/lib/supabase/admin';
import { validateSuperAdminInvitation } from '@/lib/super-admin/invitations';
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
      return NextResponse.json({ valid: false, error: 'Missing invitation session.' }, { status: 400 });
    }

    const authClient = getSupabaseAuthClient();
    const { data, error } = await authClient.auth.getUser(parsed.data.accessToken);
    if (error || !data.user || !data.user.email) {
      return NextResponse.json(
        { valid: false, error: 'The invitation link is invalid or has expired.' },
        { status: 401 }
      );
    }

    const result = await validateSuperAdminInvitation(data.user.id, data.user.email);

    if (!result.valid) {
      await recordAuthEvent({
        eventType: 'ACCESS_DENIED',
        targetUserId: data.user.id,
        targetEmail: data.user.email,
        ip: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null,
        userAgent: req.headers.get('user-agent'),
        metadata: { flow: 'super_admin_invite_validate', reason: result.code ?? 'invalid' },
      });
      return NextResponse.json({ valid: false, error: result.message }, { status: 403 });
    }

    return NextResponse.json({
      valid: true,
      email: result.email,
      name: result.name,
    });
  } catch (error) {
    console.error(
      '[super-admin/invite/validate] error:',
      error instanceof Error ? error.message : 'unknown error'
    );
    return NextResponse.json(
      { valid: false, error: 'Could not validate the invitation. Please try again.' },
      { status: 500 }
    );
  }
}
