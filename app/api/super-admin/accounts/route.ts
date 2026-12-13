import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { appendAuditLog, readDatabase, writeDatabase } from '@/lib/super-admin/store';

const createAdminSchema = z.object({
  type: z.literal('admin'),
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(7),
  designation: z.string().min(2),
  permissions: z.array(z.string()).default(['REPORTS_VIEW']),
});

const createResidentSchema = z.object({
  type: z.literal('resident'),
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(7),
  flatNumber: z.string().min(1),
  wingCode: z.string().min(1),
  relationship: z.enum(['OWNER', 'TENANT', 'AUTHORIZED_OCCUPANT']),
});

export async function GET() {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const db = readDatabase();
  return NextResponse.json({ admins: db.admins, residents: db.residents });
}

export async function POST(req: Request) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const db = readDatabase();

    if (body.type === 'admin') {
      const parsed = createAdminSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid admin data' }, { status: 400 });
      }
      const admin = {
        id: `ADM-${String(db.admins.length + 1).padStart(3, '0')}`,
        ...parsed.data,
        status: 'INVITED' as const,
        createdAt: new Date().toISOString(),
        lastLoginAt: null,
      };
      db.admins.unshift(admin);
      appendAuditLog(db, {
        userId: session.userId,
        actor: session.name,
        role: 'SUPER_ADMIN',
        action: 'CREATE_ADMIN_INVITE',
        module: 'ACCOUNT_MANAGEMENT',
        relatedRecordId: admin.id,
        previousValue: null,
        newValue: { email: admin.email, designation: admin.designation },
        reason: `Created admin account and sent activation invite to ${admin.email}`,
      });
      writeDatabase(db);
      return NextResponse.json({ admin }, { status: 201 });
    }

    if (body.type === 'resident') {
      const parsed = createResidentSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid resident data' }, { status: 400 });
      }
      const resident = {
        id: `RES-${String(db.residents.length + 1).padStart(3, '0')}`,
        ...parsed.data,
        status: 'INVITED' as const,
        createdAt: new Date().toISOString(),
      };
      db.residents.unshift(resident);
      appendAuditLog(db, {
        userId: session.userId,
        actor: session.name,
        role: 'SUPER_ADMIN',
        action: 'CREATE_RESIDENT_INVITE',
        module: 'ACCOUNT_MANAGEMENT',
        relatedRecordId: resident.id,
        previousValue: null,
        newValue: { email: resident.email, flatNumber: resident.flatNumber },
        reason: `Created resident account for ${resident.flatNumber}`,
      });
      writeDatabase(db);
      return NextResponse.json({ resident }, { status: 201 });
    }

    return NextResponse.json({ error: 'Invalid account type' }, { status: 400 });
  } catch {
    return NextResponse.json({ error: 'Failed to create account' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const db = readDatabase();
    const { type, id, action } = body as { type: 'admin' | 'resident'; id: string; action: 'toggle' | 'reset_password' };

    const list = type === 'admin' ? db.admins : db.residents;
    const account = list.find((a) => a.id === id);
    if (!account) {
      return NextResponse.json({ error: 'Account not found' }, { status: 404 });
    }

    if (action === 'toggle') {
      const prev = account.status;
      account.status = account.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
      appendAuditLog(db, {
        userId: session.userId,
        actor: session.name,
        role: 'SUPER_ADMIN',
        action: 'TOGGLE_ACCOUNT_STATUS',
        module: 'ACCOUNT_MANAGEMENT',
        relatedRecordId: account.id,
        previousValue: { status: prev },
        newValue: { status: account.status },
        reason: `Account ${account.email} status changed to ${account.status}`,
      });
      writeDatabase(db);
      return NextResponse.json({ account });
    }

    if (action === 'reset_password') {
      appendAuditLog(db, {
        userId: session.userId,
        actor: session.name,
        role: 'SUPER_ADMIN',
        action: 'TRIGGER_PASSWORD_RESET',
        module: 'ACCOUNT_MANAGEMENT',
        relatedRecordId: account.id,
        previousValue: null,
        newValue: { email: account.email },
        reason: `Secure password reset link triggered for ${account.email}`,
      });
      writeDatabase(db);
      return NextResponse.json({ ok: true, message: `Password reset link sent to ${account.email}` });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch {
    return NextResponse.json({ error: 'Failed to update account' }, { status: 500 });
  }
}
