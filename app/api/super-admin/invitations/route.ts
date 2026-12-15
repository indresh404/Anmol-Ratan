import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import {
  createSuperAdminInvitation,
  InvitationError,
  normalizeEmail,
} from '@/lib/super-admin/invitations';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { getRequestMeta } from '@/lib/super-admin/audit';

const createSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  name: z.string().trim().max(120).optional(),
  expiresInHours: z.number().int().min(1).max(24 * 30).optional(),
});

function invitationErrorStatus(code: InvitationError['code']): number {
  if (code === 'INVITATION_NOT_FOUND' || code === 'USER_NOT_FOUND') return 404;
  if (
    code === 'ALREADY_ACTIVE' ||
    code === 'EMAIL_IN_USE' ||
    code === 'AUTH_USER_EXISTS' ||
    code === 'INVITATION_NOT_PENDING' ||
    code === 'ROLE_REVOKE_FAILED'
  ) {
    return 409;
  }
  return 400;
}

export async function GET() {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const admin = getSupabaseAdminClient();
    const [{ data: invitations, error: invitationError }, { data: superAdmins, error: adminError }] =
      await Promise.all([
        admin
          .from('invitations')
          .select('id, email, user_id, status, created_by, created_at, expires_at, accepted_at, revoked_at')
          .order('created_at', { ascending: false })
          .limit(200),
        admin
          .from('users')
          .select('id, email, name, active, created_at')
          .eq('user_type', 'SuperAdmin')
          .order('created_at', { ascending: true }),
      ]);

    if (invitationError) throw new Error(invitationError.message);
    if (adminError) throw new Error(adminError.message);

    return NextResponse.json({
      invitations: invitations ?? [],
      superAdmins: superAdmins ?? [],
      viewer: { id: session.userId, email: session.email },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load invitations.' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { ip, userAgent } = getRequestMeta(req);

  try {
    const body = await req.json();
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid invitation data.' },
        { status: 400 }
      );
    }

    // Only another active MFA-verified Super Admin can invite.
    const result = await createSuperAdminInvitation({
      email: normalizeEmail(parsed.data.email),
      name: parsed.data.name,
      createdBy: session.userId,
      expiresInHours: parsed.data.expiresInHours,
    });

    return NextResponse.json(
      { invitation: result.invitation, authUserId: result.authUserId },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof InvitationError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: invitationErrorStatus(error.code) }
      );
    }
    console.error(
      '[super-admin/invitations] create error:',
      error instanceof Error ? error.message : 'unknown error',
      { ip, userAgent }
    );
    return NextResponse.json({ error: 'Could not create the invitation.' }, { status: 500 });
  }
}
