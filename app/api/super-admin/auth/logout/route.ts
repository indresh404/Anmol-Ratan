import { NextResponse } from 'next/server';
import { getSuperAdminCookieName, getSuperAdminSession } from '@/lib/super-admin/auth';
import { appendAuditLog, readDatabase, writeDatabase } from '@/lib/super-admin/store';

export async function POST() {
  const session = await getSuperAdminSession();
  if (session) {
    const db = readDatabase();
    appendAuditLog(db, {
      userId: session.userId,
      actor: session.name,
      role: 'SUPER_ADMIN',
      action: 'LOGOUT',
      module: 'AUTH',
      relatedRecordId: session.userId,
      previousValue: null,
      newValue: null,
      reason: 'Super Admin signed out',
    });
    writeDatabase(db);
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(getSuperAdminCookieName(), '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return res;
}
