import { NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { z } from 'zod';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { getSuperAdminSettings, recordSuperAdminAction, updateSuperAdminSettings } from '@/lib/super-admin/database';
import { rupeesToPaise } from '@/lib/super-admin/money';

const interestSchema = z.object({
  enabled: z.boolean(),
  annualRatePercent: z.number().finite().min(0).max(100),
  calculationMethod: z.enum(['SIMPLE', 'DAILY_PRO_RATA', 'MONTHLY']),
  calculationFrequency: z.enum(['DAILY', 'MONTHLY']),
  gracePeriodDays: z.number().int().min(0).max(365),
  interestStartDate: z.string().date(),
  eligibleBalanceRupees: z.number().finite().min(0),
  maxInterestCapRupees: z.number().finite().min(0).nullable(),
  roundingMethod: z.enum(['NEAREST_RUPEE', 'ROUND_UP', 'EXACT_PAISE']),
  effectiveDate: z.string().date(),
});

const penaltySchema = z.object({
  enabled: z.boolean(),
  dueDay: z.number().int().min(1).max(28),
  amountRupees: z.number().finite().min(0).max(10000000),
});

export async function GET() {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const settings = await getSuperAdminSettings();
    return NextResponse.json(
      { rules: settings.interest_rules, latePenalty: settings.late_penalty },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load penalty settings.' },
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
    const parsed = interestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid interest settings.' }, { status: 400 });
    }

    const settings = await getSuperAdminSettings();
    const rules = settings.interest_rules.map((rule) => (
      rule.status === 'ACTIVE' ? { ...rule, status: 'INACTIVE' } : rule
    ));
    const rule = {
      id: randomUUID(),
      enabled: parsed.data.enabled,
      annualRateBps: Math.round(parsed.data.annualRatePercent * 100),
      calculationMethod: parsed.data.calculationMethod,
      calculationFrequency: parsed.data.calculationFrequency,
      gracePeriodDays: parsed.data.gracePeriodDays,
      interestStartDate: parsed.data.interestStartDate,
      eligibleBalancePaise: rupeesToPaise(parsed.data.eligibleBalanceRupees),
      maxInterestCapPaise:
        parsed.data.maxInterestCapRupees === null ? null : rupeesToPaise(parsed.data.maxInterestCapRupees),
      roundingMethod: parsed.data.roundingMethod,
      effectiveDate: parsed.data.effectiveDate,
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
    };
    const updated = await updateSuperAdminSettings(session.userId, {
      interest_rules: [rule, ...rules],
    });
    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      'INTEREST_SETTINGS_UPDATED',
      rule.id,
      { annualRateBps: rule.annualRateBps, enabled: rule.enabled }
    );
    return NextResponse.json({ rule, rules: updated.interest_rules }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to save interest settings.' },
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
    const parsed = penaltySchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid late penalty settings.' }, { status: 400 });
    }
    const latePenalty = {
      enabled: parsed.data.enabled,
      dueDay: parsed.data.dueDay,
      amountPaise: rupeesToPaise(parsed.data.amountRupees),
    };
    await updateSuperAdminSettings(session.userId, { late_penalty: latePenalty });
    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      'LATE_PENALTY_UPDATED',
      'late-penalty',
      latePenalty
    );
    return NextResponse.json({ latePenalty });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to save late penalty settings.' },
      { status: 500 }
    );
  }
}
