import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { calculateSimpleInterestPaise } from '@/lib/super-admin/money';

export interface SuperAdminSettings {
  id: number;
  society: Record<string, unknown>;
  maintenance_rules: Record<string, unknown>[];
  interest_rules: Record<string, unknown>[];
  late_penalty: {
    enabled: boolean;
    dueDay: number;
    amountPaise: number;
  };
}

export function getSocietyDate(settings: SuperAdminSettings, date = new Date()): string {
  const configuredTimezone = settings.society.timezone;
  const timeZone = typeof configuredTimezone === 'string' && configuredTimezone
    ? configuredTimezone
    : 'Asia/Kolkata';
  const parts = new Intl.DateTimeFormat('en', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function calculateLateChargesPaise(
  settings: SuperAdminSettings,
  maintenanceAmountPaise: number,
  dueDate: string,
  today = getSocietyDate(settings)
): number {
  const penalty = settings.late_penalty;
  const fixedPenaltyPaise =
    penalty.enabled && today > dueDate ? Math.max(0, Number(penalty.amountPaise) || 0) : 0;
  const interestRule = settings.interest_rules.find(
    (rule) => rule.status === 'ACTIVE' && rule.enabled === true
  );
  if (!interestRule || today <= dueDate) return fixedPenaltyPaise;

  const graceEnd = new Date(`${dueDate}T00:00:00.000Z`);
  graceEnd.setUTCDate(graceEnd.getUTCDate() + Math.max(0, Number(interestRule.gracePeriodDays) || 0));
  const startDates = [
    dueDate,
    String(interestRule.interestStartDate || dueDate),
    String(interestRule.effectiveDate || dueDate),
    graceEnd.toISOString().slice(0, 10),
  ].sort();
  const interestStart = new Date(`${startDates[startDates.length - 1]}T00:00:00.000Z`);
  const end = new Date(`${today}T00:00:00.000Z`);
  const lateDays = Math.max(0, Math.floor((end.getTime() - interestStart.getTime()) / 86400000));
  const principalPaise = maintenanceAmountPaise + fixedPenaltyPaise;
  const eligibleBalancePaise = Math.max(0, Number(interestRule.eligibleBalancePaise) || 0);
  if (principalPaise < eligibleBalancePaise || lateDays === 0) return fixedPenaltyPaise;

  const roundingMethod = interestRule.roundingMethod;
  const rounding =
    roundingMethod === 'ROUND_UP' || roundingMethod === 'EXACT_PAISE'
      ? roundingMethod
      : 'NEAREST_RUPEE';
  const interestPaise = calculateSimpleInterestPaise(
    principalPaise,
    Math.max(0, Number(interestRule.annualRateBps) || 0),
    lateDays,
    rounding,
    interestRule.maxInterestCapPaise === null
      ? null
      : Math.max(0, Number(interestRule.maxInterestCapPaise) || 0)
  );
  return fixedPenaltyPaise + interestPaise;
}

export function calculateMaintenanceAmountPaise(
  settings: SuperAdminSettings,
  options: {
    bhk: string;
    wing: string;
    occupancy: 'Owner' | 'Rent';
    twoWheelerParking?: number;
    fourWheelerParking?: number;
    effectiveDate: string;
    fallbackPaise: number;
  }
): number {
  const applicableRules = settings.maintenance_rules.filter((rule) => {
    if (rule.status !== 'ACTIVE') return false;
    if (String(rule.effectiveDate || '') > options.effectiveDate) return false;
    if (rule.frequency === 'ONE_TIME') return false;

    const bhk = String(rule.applicableBhk || 'ALL').replace(/\s+/g, '').toUpperCase();
    const normalizedBhk = String(options.bhk || '').replace(/\s+/g, '').toUpperCase();
    if (bhk !== 'ALL' && bhk !== normalizedBhk) return false;

    const occupancy = String(rule.occupancyCategory || 'ALL').toUpperCase();
    const normalizedOccupancy = options.occupancy === 'Rent' ? 'NON_OWNER' : 'OWNER';
    if (occupancy !== 'ALL' && occupancy !== normalizedOccupancy) return false;

    const wings = String(rule.applicableWings || 'ALL')
      .split(',')
      .map((wing) => wing.trim().toUpperCase())
      .filter(Boolean);
    if (!wings.includes('ALL') && !wings.includes(String(options.wing || '').trim().toUpperCase())) return false;

    return true;
  });

  if (applicableRules.length === 0) return Math.max(0, Number(options.fallbackPaise) || 0);

  let totalPaise = 0;
  for (const rule of applicableRules) {
    const amountPaise = Math.max(0, Number(rule.amountPaise) || 0);
    const quarterlyFactor = rule.frequency === 'QUARTERLY' ? 1 / 3 : 1;
    switch (rule.chargeType) {
      case 'FIXED':
      case 'BHK_BASED':
      case 'ADDITIONAL_RECURRING':
        totalPaise += rule.frequency === 'QUARTERLY'
          ? Math.round(amountPaise * quarterlyFactor)
          : amountPaise;
        break;
      case 'TWO_WHEELER_PARKING':
        totalPaise += Math.round(amountPaise * Math.max(0, options.twoWheelerParking || 0));
        break;
      case 'FOUR_WHEELER_PARKING':
        totalPaise += Math.round(amountPaise * Math.max(0, options.fourWheelerParking || 0));
        break;
      case 'DISCOUNT_EXEMPTION':
        totalPaise -= rule.frequency === 'QUARTERLY'
          ? Math.round(amountPaise * quarterlyFactor)
          : amountPaise;
        break;
      default:
        break;
    }
  }
  return Math.max(0, totalPaise);
}

export async function getSuperAdminSettings(): Promise<SuperAdminSettings> {
  const { data, error } = await getSupabaseAdminClient()
    .from('super_admin_settings')
    .select('id, society, maintenance_rules, interest_rules, late_penalty')
    .eq('id', 1)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) {
    throw new Error('Super Admin settings are missing. Run supabase/schema.sql in the Supabase SQL editor.');
  }
  return data as unknown as SuperAdminSettings;
}

export async function updateSuperAdminSettings(
  userId: string,
  values: Partial<Omit<SuperAdminSettings, 'id'>>
): Promise<SuperAdminSettings> {
  const { data, error } = await getSupabaseAdminClient()
    .from('super_admin_settings')
    .update({ ...values, updated_by: userId })
    .eq('id', 1)
    .select('id, society, maintenance_rules, interest_rules, late_penalty')
    .single();

  if (error) throw new Error(error.message);
  return data as unknown as SuperAdminSettings;
}

export async function recordSuperAdminAction(
  actor: { userId: string; email: string },
  action: string,
  targetId: string,
  metadata: Record<string, unknown> = {}
): Promise<void> {
  const { error } = await getSupabaseAdminClient().from('auth_audit_logs').insert({
    event_type: action,
    actor_id: actor.userId,
    actor_email: actor.email,
    target_email: null,
    metadata: { targetId, ...metadata },
  });

  if (error) {
    console.error(`[super-admin/audit] ${action} could not be recorded:`, error.message);
  }
}
