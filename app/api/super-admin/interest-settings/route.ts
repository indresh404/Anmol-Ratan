import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { appendAuditLog, readDatabase, writeDatabase } from '@/lib/super-admin/store';
import { rupeesToPaise } from '@/lib/super-admin/money';

const interestSchema = z.object({
  enabled: z.boolean(),
  annualRatePercent: z.number().min(0).max(100),
  calculationMethod: z.enum(['SIMPLE', 'DAILY_PRO_RATA', 'MONTHLY']),
  calculationFrequency: z.enum(['DAILY', 'MONTHLY']),
  gracePeriodDays: z.number().int().min(0),
  interestStartDate: z.string().min(4),
  eligibleBalanceRupees: z.number().min(0),
  maxInterestCapRupees: z.number().min(0).nullable(),
  roundingMethod: z.enum(['NEAREST_RUPEE', 'ROUND_UP', 'EXACT_PAISE']),
  effectiveDate: z.string().min(4),
});

export async function GET() {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const db = readDatabase();
  return NextResponse.json({ rules: db.interestRules });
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
    const parsed = interestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid interest settings' }, { status: 400 });
    }

    const db = readDatabase();
    // Mark previous active rules as INACTIVE (preserving history)
    db.interestRules.forEach((r) => {
      if (r.status === 'ACTIVE') r.status = 'INACTIVE';
    });

    const rule = {
      id: `IR-${String(db.interestRules.length + 1).padStart(3, '0')}`,
      enabled: parsed.data.enabled,
      annualRateBps: Math.round(parsed.data.annualRatePercent * 100),
      calculationMethod: parsed.data.calculationMethod,
      calculationFrequency: parsed.data.calculationFrequency,
      gracePeriodDays: parsed.data.gracePeriodDays,
      interestStartDate: parsed.data.interestStartDate,
      eligibleBalancePaise: rupeesToPaise(parsed.data.eligibleBalanceRupees),
      maxInterestCapPaise:
        parsed.data.maxInterestCapRupees !== null ? rupeesToPaise(parsed.data.maxInterestCapRupees) : null,
      roundingMethod: parsed.data.roundingMethod,
      effectiveDate: parsed.data.effectiveDate,
      status: 'ACTIVE' as const,
      createdAt: new Date().toISOString(),
    };

    db.interestRules.unshift(rule);
    appendAuditLog(db, {
      userId: session.userId,
      actor: session.name,
      role: 'SUPER_ADMIN',
      action: 'UPDATE_INTEREST_SETTINGS',
      module: 'INTEREST_SETTINGS',
      relatedRecordId: rule.id,
      previousValue: null,
      newValue: rule,
      reason: `Configured interest rule (${parsed.data.annualRatePercent}% p.a.) effective ${rule.effectiveDate}`,
    });
    writeDatabase(db);
    return NextResponse.json({ rule }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Failed to save interest settings' }, { status: 500 });
  }
}
