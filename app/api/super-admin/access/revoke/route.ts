import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { InvitationError, revokeSuperAdminAccess } from '@/lib/super-admin/invitations';

const schema = z.object({
  userId: z.string().uuid('Invalid user id.'),
  reason: z.string().trim().max(200).optional(),
});

export async function POST(req: Request) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid user id.' },
        { status: 400 }
      );
    }

    if (parsed.data.userId === session.userId) {
      return NextResponse.json(
        { error: 'You cannot revoke your own Super Admin access from this dashboard.' },
        { status: 400 }
      );
    }

    const profile = await revokeSuperAdminAccess({
      userId: parsed.data.userId,
      actor: { id: session.userId, email: session.email },
      reason: parsed.data.reason,
    });

    return NextResponse.json({ ok: true, user: profile });
  } catch (error) {
    if (error instanceof InvitationError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.code === 'USER_NOT_FOUND' ? 404 : 409 }
      );
    }
    console.error(
      '[super-admin/access/revoke] error:',
      error instanceof Error ? error.message : 'unknown error'
    );
    return NextResponse.json({ error: 'Could not revoke Super Admin access.' }, { status: 500 });
  }
}
