import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { appendAuditLog, readDatabase, writeDatabase } from '@/lib/super-admin/store';
import { rupeesToPaise } from '@/lib/super-admin/money';

const ruleSchema = z.object({
  ruleName: z.string().min(2),
  chargeType: z.enum([
    'FIXED',
    'BHK_BASED',
    'TWO_WHEELER_PARKING',
    'FOUR_WHEELER_PARKING',
    'ADDITIONAL_RECURRING',
    'ONE_TIME',
    'DISCOUNT_EXEMPTION',
  ]),
  applicableBhk: z.string().min(1),
  occupancyCategory: z.enum(['ALL', 'OWNER', 'NON_OWNER']).optional().default('ALL'),
  amountRupees: z.number().min(0),
  frequency: z.enum(['MONTHLY', 'QUARTERLY', 'ONE_TIME']),
  effectiveDate: z.string().min(4),
  applicableWings: z.string().min(1),
  description: z.string().optional().default(''),
});

export async function GET() {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const db = readDatabase();
  return NextResponse.json({ rules: db.maintenanceRules });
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
    const parsed = ruleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid rule' }, { status: 400 });
    }

    const db = readDatabase();
    const rule = {
      id: `MR-${String(db.maintenanceRules.length + 1).padStart(3, '0')}`,
      ruleName: parsed.data.ruleName,
      chargeType: parsed.data.chargeType,
      applicableBhk: parsed.data.applicableBhk,
      occupancyCategory: parsed.data.occupancyCategory,
      amountPaise: rupeesToPaise(parsed.data.amountRupees),
      frequency: parsed.data.frequency,
      effectiveDate: parsed.data.effectiveDate,
      applicableWings: parsed.data.applicableWings,
      description: parsed.data.description,
      status: 'ACTIVE' as const,
      createdAt: new Date().toISOString(),
    };

    db.maintenanceRules.unshift(rule);
    appendAuditLog(db, {
      userId: session.userId,
      actor: session.name,
      role: 'SUPER_ADMIN',
      action: 'CREATE_MAINTENANCE_RULE',
      module: 'MAINTENANCE_RULES',
      relatedRecordId: rule.id,
      previousValue: null,
      newValue: rule,
      reason: `Created maintenance rule ${rule.ruleName} effective ${rule.effectiveDate}`,
    });
    writeDatabase(db);
    return NextResponse.json({ rule }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Failed to create rule' }, { status: 500 });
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
    const { id } = await req.json();
    const db = readDatabase();
    const rule = db.maintenanceRules.find((r) => r.id === id);
    if (!rule) return NextResponse.json({ error: 'Rule not found' }, { status: 404 });

    const prev = rule.status;
    rule.status = rule.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    appendAuditLog(db, {
      userId: session.userId,
      actor: session.name,
      role: 'SUPER_ADMIN',
      action: 'TOGGLE_MAINTENANCE_RULE',
      module: 'MAINTENANCE_RULES',
      relatedRecordId: rule.id,
      previousValue: { status: prev },
      newValue: { status: rule.status },
      reason: `Rule ${rule.ruleName} set to ${rule.status}`,
    });
    writeDatabase(db);
    return NextResponse.json({ rule });
  } catch {
    return NextResponse.json({ error: 'Failed to update rule' }, { status: 500 });
  }
}
