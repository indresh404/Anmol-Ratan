import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { appendAuditLog, readDatabase, writeDatabase } from '@/lib/super-admin/store';

const paymentSchema = z.object({
  upiId: z.string().min(3),
  qrCodeUrl: z.string().nullable().optional(),
  beneficiaryName: z.string().min(2),
  paymentInstructions: z.string().optional().default(''),
  accountHolder: z.string().min(2),
  bankName: z.string().min(2),
  accountNumber: z.string().min(6),
  ifscCode: z.string().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Invalid IFSC code format'),
  branchName: z.string().min(2),
  effectiveDate: z.string().min(4),
});

function maskAccountNumber(acc: string): string {
  if (acc.length <= 4) return 'XXXX';
  return 'X'.repeat(acc.length - 4) + acc.slice(-4);
}

export async function GET() {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const db = readDatabase();
  return NextResponse.json({ configs: db.paymentConfigs });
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
    const parsed = paymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid payment details' }, { status: 400 });
    }

    const db = readDatabase();
    const nextVersion = db.paymentConfigs.length + 1;
    const config = {
      id: `PC-${String(nextVersion).padStart(3, '0')}`,
      version: nextVersion,
      upiId: parsed.data.upiId,
      qrCodeUrl: parsed.data.qrCodeUrl || null,
      beneficiaryName: parsed.data.beneficiaryName,
      paymentInstructions: parsed.data.paymentInstructions,
      accountHolder: parsed.data.accountHolder,
      bankName: parsed.data.bankName,
      accountNumberMasked: maskAccountNumber(parsed.data.accountNumber),
      ifscCode: parsed.data.ifscCode.toUpperCase(),
      branchName: parsed.data.branchName,
      effectiveDate: parsed.data.effectiveDate,
      status: 'PENDING_APPROVAL' as const,
      submittedBy: session.name,
      approvedBy: null,
      approvedAt: null,
      createdAt: new Date().toISOString(),
    };

    db.paymentConfigs.unshift(config);
    appendAuditLog(db, {
      userId: session.userId,
      actor: session.name,
      role: 'SUPER_ADMIN',
      action: 'SUBMIT_PAYMENT_CONFIG',
      module: 'PAYMENT_CONFIGURATION',
      relatedRecordId: config.id,
      previousValue: null,
      newValue: { version: config.version, upiId: config.upiId, bankName: config.bankName },
      reason: `Submitted payment configuration v${config.version} for approval`,
    });
    writeDatabase(db);
    return NextResponse.json({ config }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Failed to submit payment configuration' }, { status: 500 });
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
    const { id, action } = (await req.json()) as { id: string; action: 'APPROVE' | 'REJECT' };
    const db = readDatabase();
    const target = db.paymentConfigs.find((c) => c.id === id);
    if (!target) return NextResponse.json({ error: 'Configuration not found' }, { status: 404 });

    if (action === 'APPROVE') {
      db.paymentConfigs.forEach((c) => {
        if (c.status === 'ACTIVE') c.status = 'SUPERSEDED';
      });
      target.status = 'ACTIVE';
      target.approvedBy = session.name;
      target.approvedAt = new Date().toISOString();
    } else {
      target.status = 'REJECTED';
      target.approvedBy = session.name;
      target.approvedAt = new Date().toISOString();
    }

    appendAuditLog(db, {
      userId: session.userId,
      actor: session.name,
      role: 'SUPER_ADMIN',
      action: action === 'APPROVE' ? 'ACTIVATE_PAYMENT_CONFIG' : 'REJECT_PAYMENT_CONFIG',
      module: 'PAYMENT_CONFIGURATION',
      relatedRecordId: target.id,
      previousValue: { status: 'PENDING_APPROVAL' },
      newValue: { status: target.status, version: target.version },
      reason: `Payment configuration v${target.version} ${action.toLowerCase()}d`,
    });

    writeDatabase(db);
    return NextResponse.json({ config: target });
  } catch {
    return NextResponse.json({ error: 'Failed to update payment configuration' }, { status: 500 });
  }
}
