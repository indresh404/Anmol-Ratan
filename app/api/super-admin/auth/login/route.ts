import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  createSessionToken,
  getSuperAdminCookieName,
  verifySuperAdminCredentials,
} from '@/lib/super-admin/auth';
import { appendAuditLog, readDatabase, writeDatabase } from '@/lib/super-admin/store';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid email or password format.' }, { status: 400 });
    }

    const user = verifySuperAdminCredentials(parsed.data.email, parsed.data.password);
    if (!user) {
      return NextResponse.json({ error: 'Invalid Super Admin credentials.' }, { status: 401 });
    }

    const token = createSessionToken(user);
    const db = readDatabase();
    appendAuditLog(db, {
      userId: user.userId,
      actor: user.name,
      role: 'SUPER_ADMIN',
      action: 'LOGIN',
      module: 'AUTH',
      relatedRecordId: user.userId,
      previousValue: null,
      newValue: { email: user.email },
      reason: 'Super Admin signed in',
    });
    writeDatabase(db);

    const res = NextResponse.json({ ok: true, user: { name: user.name, email: user.email } });
    res.cookies.set(getSuperAdminCookieName(), token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 8,
    });
    return res;
  } catch {
    return NextResponse.json({ error: 'Authentication failed.' }, { status: 500 });
  }
}
