import { NextResponse } from 'next/server';
import { z } from 'zod';
import { readSessions, requireAuth, revokeUserSessions } from '@/lib/auth';

export async function GET() {
  try {
    await requireAuth(['SUPER_ADMIN']);
    const sessions = readSessions()
      .filter((s) => !s.revoked && Date.now() < s.expiresAt)
      .map((s) => ({
        id: s.id,
        userId: s.userId,
        rememberMe: s.rememberMe,
        expiresAt: s.expiresAt,
        createdAt: s.createdAt,
        userAgent: s.userAgent,
      }));
    return NextResponse.json({ sessions });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
}

const revokeSchema = z.object({
  userId: z.string().min(1),
});

export async function DELETE(req: Request) {
  try {
    await requireAuth(['SUPER_ADMIN']);
    const body = await req.json();
    const parsed = revokeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid userId' }, { status: 400 });
    }
    revokeUserSessions(parsed.data.userId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
}
