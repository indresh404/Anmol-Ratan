import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { recordSuperAdminAction } from '@/lib/super-admin/database';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

const createSchema = z.object({
  charge_name: z.string().trim().min(2, 'Charge name is required.').max(100),
  charge_type: z.enum(['Common', 'Dependent']),
  rate_1bhk_owner: z.coerce.number().min(0).max(999999),
  rate_1bhk_tenant: z.coerce.number().min(0).max(999999),
  rate_2bhk_owner: z.coerce.number().min(0).max(999999),
  rate_2bhk_tenant: z.coerce.number().min(0).max(999999),
  rate_two_wheeler: z.coerce.number().min(0).max(999999),
  rate_four_wheeler: z.coerce.number().min(0).max(999999),
  effective_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid effective date.'),
  is_active: z.boolean().optional().default(true),
  previous_charge_id: z.coerce.number().int().positive().optional(),
}).refine(
  (charge) =>
    charge.rate_1bhk_owner > 0 ||
    charge.rate_1bhk_tenant > 0 ||
    charge.rate_2bhk_owner > 0 ||
    charge.rate_2bhk_tenant > 0 ||
    charge.rate_two_wheeler > 0 ||
    charge.rate_four_wheeler > 0,
  'Enter a rate for at least one flat or vehicle category.'
);

const toggleSchema = z.object({
  charge_id: z.coerce.number().int().positive(),
  is_active: z.boolean(),
});

interface ChargeRow {
  charge_id: number | string;
  charge_name: string;
  charge_type: 'Common' | 'Dependent';
  calculation_type: 'Fixed_Per_Flat' | 'Per_BHK' | 'Per_Vehicle' | 'Profile_And_Vehicle';
  rate: number | string;
  rate_1bhk_owner: number | string;
  rate_1bhk_tenant: number | string;
  rate_2bhk_owner: number | string;
  rate_2bhk_tenant: number | string;
  rate_two_wheeler: number | string;
  rate_four_wheeler: number | string;
  is_active: boolean;
  effective_from: string;
  effective_until: string | null;
  created_at: string;
}

function previousDay(date: string): string {
  const d = new Date(`${date}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function normalizeCharge(c: ChargeRow) {
  const rate = Number(c.rate);
  const profileRates =
    c.calculation_type === 'Per_BHK'
      ? {
          rate_1bhk_owner: rate,
          rate_1bhk_tenant: rate,
          rate_2bhk_owner: rate * 2,
          rate_2bhk_tenant: rate * 2,
          rate_two_wheeler: 0,
          rate_four_wheeler: 0,
        }
      : c.calculation_type === 'Per_Vehicle'
        ? {
            rate_1bhk_owner: 0,
            rate_1bhk_tenant: 0,
            rate_2bhk_owner: 0,
            rate_2bhk_tenant: 0,
            rate_two_wheeler:
              /(two|2|bike)/i.test(c.charge_name) || !/(four|4|car)/i.test(c.charge_name)
                ? rate
                : 0,
            rate_four_wheeler:
              /(four|4|car)/i.test(c.charge_name) || !/(two|2|bike)/i.test(c.charge_name)
                ? rate
                : 0,
          }
        : {
            rate_1bhk_owner: rate,
            rate_1bhk_tenant: rate,
            rate_2bhk_owner: rate,
            rate_2bhk_tenant: rate,
            rate_two_wheeler: 0,
            rate_four_wheeler: 0,
          };
  return {
    ...c,
    rate_1bhk_owner:
      c.calculation_type === 'Profile_And_Vehicle'
        ? Number(c.rate_1bhk_owner)
        : profileRates.rate_1bhk_owner,
    rate_1bhk_tenant:
      c.calculation_type === 'Profile_And_Vehicle'
        ? Number(c.rate_1bhk_tenant)
        : profileRates.rate_1bhk_tenant,
    rate_2bhk_owner:
      c.calculation_type === 'Profile_And_Vehicle'
        ? Number(c.rate_2bhk_owner)
        : profileRates.rate_2bhk_owner,
    rate_2bhk_tenant:
      c.calculation_type === 'Profile_And_Vehicle'
        ? Number(c.rate_2bhk_tenant)
        : profileRates.rate_2bhk_tenant,
    rate_two_wheeler:
      c.calculation_type === 'Profile_And_Vehicle'
        ? Number(c.rate_two_wheeler)
        : profileRates.rate_two_wheeler,
    rate_four_wheeler:
      c.calculation_type === 'Profile_And_Vehicle'
        ? Number(c.rate_four_wheeler)
        : profileRates.rate_four_wheeler,
    charge_id: Number(c.charge_id),
    rate,
  };
}

export async function GET() {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { data, error } = await getSupabaseAdminClient()
      .from('maintenance_charges')
      .select(
        'charge_id, charge_name, charge_type, calculation_type, rate, rate_1bhk_owner, rate_1bhk_tenant, rate_2bhk_owner, rate_2bhk_tenant, rate_two_wheeler, rate_four_wheeler, is_active, effective_from, effective_until, created_at'
      )
      .order('charge_name', { ascending: true })
      .order('effective_from', { ascending: false });

    if (error) throw new Error(error.message);

    const charges = ((data ?? []) as ChargeRow[]).map(normalizeCharge);
    return NextResponse.json({ charges }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load maintenance charges.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const parsed = createSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid maintenance charge.' },
        { status: 400 }
      );
    }

    const admin = getSupabaseAdminClient();
    let previousCharge: ChargeRow | null = null;
    let previousEndedAt: string | null = null;
    let endedPrevious = false;

    if (parsed.data.previous_charge_id) {
      const { data: prevData, error: prevError } = await admin
        .from('maintenance_charges')
        .select(
          'charge_id, charge_name, charge_type, calculation_type, rate, rate_1bhk_owner, rate_1bhk_tenant, rate_2bhk_owner, rate_2bhk_tenant, rate_two_wheeler, rate_four_wheeler, is_active, effective_from, effective_until, created_at'
        )
        .eq('charge_id', parsed.data.previous_charge_id)
        .maybeSingle();
      if (prevError) throw new Error(prevError.message);
      if (!prevData) {
        return NextResponse.json({ error: 'Previous charge record not found.' }, { status: 404 });
      }
      previousCharge = prevData as ChargeRow;
      if (parsed.data.effective_from <= previousCharge.effective_from) {
        return NextResponse.json(
          {
            error: `The new rate must start after ${previousCharge.effective_from}.`,
          },
          { status: 400 }
        );
      }
      previousEndedAt = previousCharge.effective_until;
      const closeDate = previousDay(parsed.data.effective_from);

      if (
        previousCharge.effective_until === null ||
        previousCharge.effective_until > closeDate
      ) {
        const { error: closeError } = await admin
          .from('maintenance_charges')
          .update({ effective_until: closeDate })
          .eq('charge_id', previousCharge.charge_id);
        if (closeError) throw new Error(closeError.message);
        endedPrevious = true;
      }
    }

    const payload = {
      charge_name: (previousCharge?.charge_name ?? parsed.data.charge_name).trim(),
      charge_type: previousCharge?.charge_type ?? parsed.data.charge_type,
      calculation_type: 'Profile_And_Vehicle',
      rate: 0,
      rate_1bhk_owner: parsed.data.rate_1bhk_owner,
      rate_1bhk_tenant: parsed.data.rate_1bhk_tenant,
      rate_2bhk_owner: parsed.data.rate_2bhk_owner,
      rate_2bhk_tenant: parsed.data.rate_2bhk_tenant,
      rate_two_wheeler: parsed.data.rate_two_wheeler,
      rate_four_wheeler: parsed.data.rate_four_wheeler,
      effective_from: parsed.data.effective_from,
      is_active: parsed.data.is_active,
    };

    const { data, error } = await admin
      .from('maintenance_charges')
      .insert(payload)
      .select(
        'charge_id, charge_name, charge_type, calculation_type, rate, rate_1bhk_owner, rate_1bhk_tenant, rate_2bhk_owner, rate_2bhk_tenant, rate_two_wheeler, rate_four_wheeler, is_active, effective_from, effective_until, created_at'
      )
      .single();

    if (error) {
      if (endedPrevious && previousCharge) {
        await admin
          .from('maintenance_charges')
          .update({ effective_until: previousEndedAt })
          .eq('charge_id', previousCharge.charge_id);
      }
      const conflict = error.code === '23505' || error.code === '23514';
      return NextResponse.json(
        {
          error: conflict
            ? `Effective dates conflict with another ${payload.charge_name} rate record.`
            : error.message,
        },
        { status: conflict ? 409 : 500 }
      );
    }

    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      previousCharge ? 'CHARGE_RATE_REVISED' : 'CHARGE_CREATED',
      data.charge_id,
      {
        chargeName: payload.charge_name,
        rate_1bhk_owner: payload.rate_1bhk_owner,
        rate_1bhk_tenant: payload.rate_1bhk_tenant,
        rate_2bhk_owner: payload.rate_2bhk_owner,
        rate_2bhk_tenant: payload.rate_2bhk_tenant,
        rate_two_wheeler: payload.rate_two_wheeler,
        rate_four_wheeler: payload.rate_four_wheeler,
        effectiveFrom: payload.effective_from,
        previousChargeId: previousCharge?.charge_id ?? null,
      }
    );

    return NextResponse.json(
      { ok: true, charge: normalizeCharge(data as ChargeRow) },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to save maintenance charge.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const parsed = toggleSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid charge action.' }, { status: 400 });
    }

    const admin = getSupabaseAdminClient();
    const { data, error } = await admin
      .from('maintenance_charges')
      .update({ is_active: parsed.data.is_active })
      .eq('charge_id', parsed.data.charge_id)
      .select('charge_id, is_active')
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return NextResponse.json({ error: 'Charge not found.' }, { status: 404 });

    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      parsed.data.is_active ? 'CHARGE_ACTIVATED' : 'CHARGE_DEACTIVATED',
      parsed.data.charge_id
    );
    return NextResponse.json({ ok: true, charge: data });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to update charge.' },
      { status: 500 }
    );
  }
}
