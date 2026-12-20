import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { getAdminSession } from '@/lib/admin/auth';
import { fetchAllPaginated } from '@/lib/admin/pagination';
import { computeBillStatus, isVerifiedPaymentStatus } from '@/lib/admin/calculations';
import { defaultBillDueDate, syncOverdueLateFees } from '@/lib/billing/interest';
import { calculateMaintenanceChargeAmount } from '@/lib/super-admin/money';

export async function GET() {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const supabase = getSupabaseAdminClient();

    await syncOverdueLateFees(supabase);

    const [
      { data: billsRows, error: billsErr },
      { data: itemsRows, error: itemsErr },
      { data: flatsRows, error: flatsErr },
      { data: assignRows, error: assignErr },
      { data: detailsRows, error: detailsErr },
      { data: usersRows, error: usersErr },
      { data: paymentsRows, error: payErr },
      { data: chargesRows, error: chargesErr },
    ] = await Promise.all([
      fetchAllPaginated<{
        bill_id: number;
        flat_id: number;
        assignment_id: number | null;
        billing_month: number;
        billing_year: number;
        base_amount: number;
        late_fee: number;
        total_amount: number;
        due_date: string;
        status: string;
        generated_at: string;
      }>((from, to) =>
        supabase
          .from('maintenance_bills')
          .select(
            'bill_id, flat_id, assignment_id, billing_month, billing_year, base_amount, late_fee, total_amount, due_date, status, generated_at'
          )
          .order('billing_year', { ascending: false })
          .order('billing_month', { ascending: false })
          .order('bill_id', { ascending: true })
          .range(from, to)
      ),
      fetchAllPaginated<{
        item_id: number;
        bill_id: number;
        charge_id: number;
        charge_name: string;
        quantity: number;
        rate: number;
        amount: number;
      }>((from, to) =>
        supabase
          .from('bill_items')
          .select('item_id, bill_id, charge_id, charge_name, quantity, rate, amount')
          .order('item_id', { ascending: true })
          .range(from, to)
      ),
      supabase.from('flats').select('flat_id, wing, room_no, bhk'),
      supabase
        .from('flat_assignments')
        .select('assignment_id, resident_id, flat_id, approval_status, ended_at'),
      supabase.from('resident_details').select('resident_id, registration_status'),
      supabase.from('users').select('user_id, name'),
      fetchAllPaginated<{ payment_id: number; bill_id: number; amount: number; status: string }>(
        (from, to) =>
          supabase
            .from('payments')
            .select('payment_id, bill_id, amount, status')
            .order('payment_id', { ascending: true })
            .range(from, to)
      ),
      supabase
        .from('maintenance_charges')
        .select('charge_id, charge_name, charge_type, calculation_type, rate, is_active, effective_from, effective_until')
        .order('charge_id', { ascending: true }),
    ]);

    const firstErr =
      billsErr || itemsErr || flatsErr || assignErr || detailsErr || usersErr || payErr || chargesErr;
    if (firstErr) {
      return NextResponse.json({ error: firstErr.message }, { status: 500 });
    }

    const flatById = new Map<number, { wing: string; room_no: string; bhk: number }>();
    for (const f of flatsRows || []) {
      flatById.set(f.flat_id, f);
    }

    const userById = new Map<string, string>();
    for (const u of usersRows || []) {
      userById.set(u.user_id, u.name || 'Resident');
    }

    const residentByAssignment = new Map<number, string>();
    const residentByFlat = new Map<number, string>();
    const approvedResidents = new Set(
      (detailsRows || [])
        .filter((detail) => String(detail.registration_status || '').toLowerCase() === 'approved')
        .map((detail) => detail.resident_id)
    );
    const approvedFlatIds = new Set<number>();
    for (const a of assignRows || []) {
      const name = userById.get(a.resident_id) || 'Resident';
      residentByAssignment.set(a.assignment_id, name);
      if (
        !a.ended_at &&
        String(a.approval_status || '').toLowerCase() === 'approved' &&
        approvedResidents.has(a.resident_id)
      ) {
        residentByFlat.set(a.flat_id, name);
        approvedFlatIds.add(a.flat_id);
      }
    }
    const approvedFlats = (flatsRows || [])
      .filter((flat) => approvedFlatIds.has(flat.flat_id))
      .map(({ flat_id, wing, room_no }) => ({ flat_id, wing, room_no }));

    const itemsByBill = new Map<number, typeof itemsRows>();
    for (const it of itemsRows || []) {
      const list = itemsByBill.get(it.bill_id) || [];
      list.push(it);
      itemsByBill.set(it.bill_id, list);
    }

    const paidByBillPaise = new Map<number, number>();
    for (const p of paymentsRows || []) {
      if (isVerifiedPaymentStatus(p.status)) {
        paidByBillPaise.set(
          p.bill_id,
          (paidByBillPaise.get(p.bill_id) || 0) + Math.round(Number(p.amount || 0) * 100)
        );
      }
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const bills = (billsRows || []).map((b) => {
      const flat = flatById.get(b.flat_id);
      const residentName =
        (b.assignment_id ? residentByAssignment.get(b.assignment_id) : undefined) ||
        residentByFlat.get(b.flat_id) ||
        'Unassigned';
      const items = (itemsByBill.get(b.bill_id) || []).map((it) => ({
        label: it.charge_name,
        amountPaise: Math.round(Number(it.amount || 0) * 100),
      }));

      const totalPaise = Math.round(Number(b.total_amount || 0) * 100);
      const paidPaise = paidByBillPaise.get(b.bill_id) || 0;
      const { status, remainingPaise } = computeBillStatus({
        dbStatus: b.status,
        totalPaise,
        paidPaise,
        dueDate: String(b.due_date || ''),
        today: todayStr,
      });

      return {
        bill_id: b.bill_id,
        flat_id: b.flat_id,
        wing: flat?.wing || 'A',
        room_no: flat?.room_no || '—',
        residentName,
        billing_month: b.billing_month,
        billing_year: b.billing_year,
        due_date: b.due_date,
        generated_at: b.generated_at,
        base_amount_paise: Math.round(Number(b.base_amount || 0) * 100),
        late_fee_paise: Math.round(Number(b.late_fee || 0) * 100),
        total_amount_paise: totalPaise,
        paid_amount_paise: paidPaise,
        remaining_amount_paise: remainingPaise,
        status,
        items,
      };
    });

    return NextResponse.json(
      { bills, charges: chargesRows || [], approvedFlats },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load bills.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const billingYear = Number(body?.billingYear);
    const billingMonth = Number(body?.billingMonth);
    const wing = String(body?.wing || 'ALL');

    if (
      !Number.isInteger(billingYear) ||
      billingYear < 2000 ||
      billingYear > 2200 ||
      !Number.isInteger(billingMonth) ||
      billingMonth < 1 ||
      billingMonth > 12
    ) {
      return NextResponse.json(
        { error: 'A valid billing month and year are required.' },
        { status: 400 }
      );
    }

    const requestedDueDate = String(body?.dueDate || '').trim();
    const dueDate =
      /^\d{4}-\d{2}-\d{2}$/.test(requestedDueDate)
        ? requestedDueDate
        : defaultBillDueDate(billingYear, billingMonth);

    const supabase = getSupabaseAdminClient();

    let flatQuery = supabase.from('flats').select('flat_id, wing, room_no, bhk');
    if (wing !== 'ALL') {
      flatQuery = flatQuery.eq('wing', wing);
    }

    const [flatsRes, assignmentsRes, detailsRes, chargesRes, existingBillsRes] = await Promise.all([
      flatQuery,
      supabase
        .from('flat_assignments')
        .select('assignment_id, resident_id, flat_id, approval_status, ended_at')
        .is('ended_at', null),
      supabase
        .from('resident_details')
        .select(
          'resident_id, occupancy_type, two_wheeler_count, four_wheeler_count, registration_status'
        ),
      supabase
        .from('maintenance_charges')
        .select(
          'charge_id, charge_name, calculation_type, rate, rate_1bhk_owner, rate_1bhk_tenant, rate_2bhk_owner, rate_2bhk_tenant, rate_two_wheeler, rate_four_wheeler, is_active, effective_from, effective_until'
        ),
      supabase
        .from('maintenance_bills')
        .select('flat_id')
        .eq('billing_year', billingYear)
        .eq('billing_month', billingMonth),
    ]);

    for (const result of [flatsRes, assignmentsRes, detailsRes, chargesRes, existingBillsRes]) {
      if (result.error) {
        return NextResponse.json({ error: result.error.message }, { status: 500 });
      }
    }

    const existingFlatIds = new Set((existingBillsRes.data ?? []).map((bill) => bill.flat_id));
    const detailsByResident = new Map(
      (detailsRes.data ?? []).map((detail) => [detail.resident_id, detail])
    );
    const assignByFlat = new Map<number, NonNullable<typeof assignmentsRes.data>[number]>();
    for (const assignment of assignmentsRes.data ?? []) {
      if (String(assignment.approval_status || '').toLowerCase() !== 'approved') continue;
      const details = detailsByResident.get(assignment.resident_id);
      if (String(details?.registration_status || '').toLowerCase() !== 'approved') continue;
      const current = assignByFlat.get(assignment.flat_id);
      const currentOccupancy = current
        ? detailsByResident.get(current.resident_id)?.occupancy_type
        : null;
      const nextOccupancy = detailsByResident.get(assignment.resident_id)?.occupancy_type;
      if (!current || (currentOccupancy !== 'Owner' && nextOccupancy === 'Owner')) {
        assignByFlat.set(assignment.flat_id, assignment);
      }
    }

    const chargeRows = (chargesRes.data ?? []).map((charge) => {
      if (charge.calculation_type === 'Profile_And_Vehicle') return charge;
      const rate = Number(charge.rate);
      const legacy =
        charge.calculation_type === 'Per_BHK'
          ? {
              rate_1bhk_owner: rate,
              rate_1bhk_tenant: rate,
              rate_2bhk_owner: rate * 2,
              rate_2bhk_tenant: rate * 2,
              rate_two_wheeler: 0,
              rate_four_wheeler: 0,
            }
          : charge.calculation_type === 'Per_Vehicle'
            ? {
                rate_1bhk_owner: 0,
                rate_1bhk_tenant: 0,
                rate_2bhk_owner: 0,
                rate_2bhk_tenant: 0,
                rate_two_wheeler:
                  /(two|2|bike)/i.test(charge.charge_name) ||
                  !/(four|4|car)/i.test(charge.charge_name)
                    ? rate
                    : 0,
                rate_four_wheeler:
                  /(four|4|car)/i.test(charge.charge_name) ||
                  !/(two|2|bike)/i.test(charge.charge_name)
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
      return { ...charge, ...legacy };
    });

    let inserted = 0;
    for (const flat of flatsRes.data ?? []) {
      const assignment = assignByFlat.get(flat.flat_id);
      if (!assignment || existingFlatIds.has(flat.flat_id)) continue;
      const details = detailsByResident.get(assignment.resident_id);
      const items = chargeRows
        .filter(
          (charge) =>
            charge.is_active &&
            charge.effective_from <= dueDate &&
            (!charge.effective_until || charge.effective_until >= dueDate)
        )
        .map((charge) => {
          const amount = calculateMaintenanceChargeAmount(
            charge,
            flat.bhk,
            details?.occupancy_type === 'Tenant' ? 'Tenant' : 'Owner',
            details?.two_wheeler_count ?? 0,
            details?.four_wheeler_count ?? 0
          );
          return {
            charge_id: charge.charge_id,
            charge_name: charge.charge_name,
            quantity: 1,
            rate: amount,
            amount,
          };
        })
        .filter((item) => item.amount > 0);
      if (items.length === 0) continue;

      const baseAmount = Math.round(items.reduce((sum, item) => sum + item.amount, 0) * 100) / 100;
      const { data: bill, error: billError } = await supabase
        .from('maintenance_bills')
        .insert({
          flat_id: flat.flat_id,
          assignment_id: assignment.assignment_id,
          billing_month: billingMonth,
          billing_year: billingYear,
          base_amount: baseAmount,
          late_fee: 0,
          total_amount: baseAmount,
          due_date: dueDate,
          status: 'Pending',
        })
        .select('bill_id')
        .single();
      if (billError) {
        if (billError.code === '23505') continue;
        return NextResponse.json({ error: billError.message }, { status: 500 });
      }

      const { error: itemsError } = await supabase.from('bill_items').insert(
        items.map((item) => ({ ...item, bill_id: bill.bill_id }))
      );
      if (itemsError) {
        await supabase.from('maintenance_bills').delete().eq('bill_id', bill.bill_id);
        return NextResponse.json({ error: itemsError.message }, { status: 500 });
      }
      inserted += 1;
    }

    return NextResponse.json({ inserted });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to generate bills.' },
      { status: 500 }
    );
  }
}
