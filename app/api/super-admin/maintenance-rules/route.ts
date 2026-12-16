import { NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { z } from 'zod';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { getSuperAdminSettings, recordSuperAdminAction, updateSuperAdminSettings } from '@/lib/super-admin/database';
import { rupeesToPaise } from '@/lib/super-admin/money';

const ruleSchema = z.object({
  ruleName: z.string().trim().min(2).max(120),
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
  amountRupees: z.number().finite().min(0).max(10000000),
  frequency: z.enum(['MONTHLY', 'QUARTERLY', 'ONE_TIME']),
  effectiveDate: z.string().date(),
  applicableWings: z.string().min(1),
  description: z.string().max(1000).optional().default(''),
});

export async function GET() {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const settings = await getSuperAdminSettings();
    return NextResponse.json({ rules: settings.maintenance_rules }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load maintenance rules.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const parsed = ruleSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid maintenance rule.' }, { status: 400 });
    }

    const rule = {
      id: randomUUID(),
      ...parsed.data,
      amountPaise: rupeesToPaise(parsed.data.amountRupees),
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
    };
    const settings = await getSuperAdminSettings();
    const updated = await updateSuperAdminSettings(session.userId, {
      maintenance_rules: [rule, ...settings.maintenance_rules],
    });
    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      'MAINTENANCE_RULE_CREATED',
      rule.id,
      { ruleName: rule.ruleName, amountPaise: rule.amountPaise }
    );
    return NextResponse.json({ rule, rules: updated.maintenance_rules }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to save maintenance rule.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const id = z.string().uuid().safeParse(body.id);
    if (!id.success) return NextResponse.json({ error: 'Invalid maintenance rule id.' }, { status: 400 });

    const settings = await getSuperAdminSettings();
    const ruleIndex = settings.maintenance_rules.findIndex((rule) => rule.id === id.data);
    if (ruleIndex === -1) return NextResponse.json({ error: 'Maintenance rule not found.' }, { status: 404 });

    const rules = settings.maintenance_rules.map((rule, index) =>
      index === ruleIndex
        ? { ...rule, status: rule.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' }
        : rule
    );
    const updated = await updateSuperAdminSettings(session.userId, { maintenance_rules: rules });
    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      'MAINTENANCE_RULE_STATUS_CHANGED',
      id.data,
      { status: rules[ruleIndex].status }
    );
    return NextResponse.json({ rule: rules[ruleIndex], rules: updated.maintenance_rules });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to update maintenance rule.' },
      { status: 500 }
    );
  }
}
