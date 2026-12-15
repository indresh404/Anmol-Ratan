import { NextResponse } from 'next/server';
import {
  getSuperAdminCookieName,
  getSuperAdminCookieOptions,
  getSuperAdminSession,
} from '@/lib/super-admin/auth';
import { recordAuthEvent } from '@/lib/super-admin/audit';

export async function POST(req: Request) {
  const session = await getSuperAdminSession();

  if (session) {
    await recordAuthEvent({
      eventType: 'LOGOUT',
      actorId: session.userId,
      actorEmail: session.email,
      actorName: session.name,
      targetUserId: session.userId,
      targetEmail: session.email,
      ip: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null,
      userAgent: req.headers.get('user-agent'),
    });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(getSuperAdminCookieName(), '', {
    ...getSuperAdminCookieOptions(0),
    maxAge: 0,
  });
  return res;
}
