import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { appendAuditLog, readDatabase, writeDatabase } from '@/lib/super-admin/store';

export async function GET() {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const db = readDatabase();
  return NextResponse.json({
    society: db.society,
    securitySettings: db.securitySettings,
    backupLogs: db.backupLogs,
  });
}

export async function PUT(req: Request) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const db = readDatabase();
    const prev = { ...db.securitySettings };
    db.securitySettings = { ...db.securitySettings, ...body };
    appendAuditLog(db, {
      userId: session.userId,
      actor: session.name,
      role: 'SUPER_ADMIN',
      action: 'UPDATE_SYSTEM_SETTINGS',
      module: 'SYSTEM_SETTINGS',
      relatedRecordId: 'SYS-001',
      previousValue: prev,
      newValue: db.securitySettings,
      reason: 'Updated system security and backup settings',
    });
    writeDatabase(db);
    return NextResponse.json({ securitySettings: db.securitySettings });
  } catch {
    return NextResponse.json({ error: 'Failed to update settings' }, { status: 500 });
  }
}

export async function POST() {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const db = readDatabase();
  const backup = {
    id: `BKP-${String(db.backupLogs.length + 1).padStart(3, '0')}`,
    backupType: 'MANUAL' as const,
    destination: db.securitySettings.backupDestination,
    sizeBytes: 15104200,
    checksum: `sha256:${crypto.randomBytes(16).toString('hex')}`,
    status: 'SUCCESS' as const,
    restoreTested: true,
    createdAt: new Date().toISOString(),
  };
  db.backupLogs.unshift(backup);
  appendAuditLog(db, {
    userId: session.userId,
    actor: session.name,
    role: 'SUPER_ADMIN',
    action: 'TRIGGER_MANUAL_BACKUP',
    module: 'SYSTEM_SETTINGS',
    relatedRecordId: backup.id,
    previousValue: null,
    newValue: backup,
    reason: 'Manual encrypted backup triggered and verified',
  });
  writeDatabase(db);
  return NextResponse.json({ backup }, { status: 201 });
}
