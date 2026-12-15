import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { InvitationError, revokePendingInvitation } from '@/lib/super-admin/invitations';

const schema = z.object({
  invitationId: z.string().uuid('Invalid invitation id.'),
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
        { error: parsed.error.issues[0]?.message || 'Invalid invitation id.' },
        { status: 400 }
      );
    }

    const invitation = await revokePendingInvitation(parsed.data.invitationId, {
      id: session.userId,
      email: session.email,
    });

    return NextResponse.json({ ok: true, invitation });
  } catch (error) {
    if (error instanceof InvitationError) {
      const status = error.code === 'INVITATION_NOT_FOUND' ? 404 : 409;
      return NextResponse.json({ error: error.message, code: error.code }, { status });
    }
    console.error(
      '[super-admin/invitations/revoke] error:',
      error instanceof Error ? error.message : 'unknown error'
    );
    return NextResponse.json({ error: 'Could not revoke the invitation.' }, { status: 500 });
  }
}
