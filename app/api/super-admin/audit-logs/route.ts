import { NextResponse } from 'next/server';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { readDatabase } from '@/lib/super-admin/store';

export async function GET() {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const db = readDatabase();
  return NextResponse.json({ logs: db.auditLogs });
}
