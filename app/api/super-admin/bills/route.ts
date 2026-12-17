import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { recordSuperAdminAction } from '@/lib/super-admin/database';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

const generateSchema = z.object({
  action: z.literal('generate'),
  billing_year: z.coerce.number().int().min(2000).max(2200),
  billing_month: z.coerce.number().int().min(1).max(12),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid due date.'),
  assignment_ids: z.array(z.coerce.number().int().positive()).optional(),
});

const billItemSchema = z.object({
  item_id: z.coerce.number().int().positive().optional(),
  charge_id: z.coerce.number().int().positive(),
  quantity: z.coerce.number().min(0).max(9999),
  rate: z.coerce.number().min(0).max(999999),
});

const updateSchema = z.object({
  action: z.literal('update_bill'),
  bill_id: z.coerce.number().int().positive(),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid due date.'),
  late_fee: z.coerce.number().min(0).max(999999),
  items: z.array(billItemSchema).optional(),
});

const deleteSchema = z.object({
  action: z.literal('delete_bill'),
  bill_id: z.coerce.number().int().positive(),
});

const requestSchema = z.discriminatedUnion('action', [generateSchema, updateSchema, deleteSchema]);

interface FlatRow {
  flat_id: number | string;
  wing: string;
  room_no: string;
  bhk: number;
}

interface AssignmentRow {
  assignment_id: number | string;
  resident_id: string;
  flat_id: number | string;
  approved_at: string | null;
}

interface UserRow {
  user_id: string;
  name: string | null;
  email: string;
}

interface DetailsRow {
  resident_id: string;
  occupancy_type: 'Owner' | 'Tenant';
  two_wheeler_count: number;
  four_wheeler_count: number;
}

interface ChargeRow {
  charge_id: number | string;
  charge_name: string;
  charge_type: 'Common' | 'Dependent';
  calculation_type: 'Fixed_Per_Flat' | 'Per_BHK' | 'Per_Vehicle';
  rate: number | string;
  is_active: boolean;
  effective_from: string;
  effective_until: string | null;
}

interface BillRow {
  bill_id: number | string;
  flat_id: number | string;
  assignment_id: number | string;
  billing_month: number;
  billing_year: number;
  base_amount: number | string;
  late_fee: number | string;
  total_amount: number | string;
  due_date: string;
  status: 'Pending' | 'Paid' | 'Overdue';
  generated_at: string;
}

interface ItemRow {
  item_id: number | string;
  bill_id: number | string;
  charge_id: number | string;
  charge_name: string;
  quantity: number | string;
  rate: number | string;
  amount: number | string;
}

interface PaymentRow {
  payment_id: number | string;
  bill_id: number | string;
  amount: number | string;
  status: string;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function monthLabel(month: number, year: number): string {
  return `${new Date(year, month - 1, 1).toLocaleString('en-IN', { month: 'long' })} ${year}`;
}

function chargeQuantity(
  charge: ChargeRow,
  bhk: number,
  twoWheelers: number,
  fourWheelers: number
): number {
  if (charge.calculation_type === 'Fixed_Per_Flat') return 1;
  if (charge.calculation_type === 'Per_BHK') return bhk;
  const name = charge.charge_name.toLowerCase();
  if (/(two|2|bike)/.test(name)) return twoWheelers;
  if (/(four|4|car)/.test(name)) return fourWheelers;
  return twoWheelers + fourWheelers;
}

function chargesForDate(charges: ChargeRow[], dueDate: string): ChargeRow[] {
  return charges.filter(
    (charge) =>
      charge.is_active &&
      charge.effective_from <= dueDate &&
      (!charge.effective_until || charge.effective_until >= dueDate)
  );
}

function expectedItemsForAssignment(
  charges: ChargeRow[],
  assignment: { bhk: number; two_wheeler_count: number; four_wheeler_count: number },
  dueDate: string
) {
  return chargesForDate(charges, dueDate)
    .map((charge) => {
      const quantity = chargeQuantity(
        charge,
        assignment.bhk,
        assignment.two_wheeler_count,
        assignment.four_wheeler_count
      );
      const rate = Number(charge.rate);
      return {
        charge_id: Number(charge.charge_id),
        charge_name: charge.charge_name,
        quantity,
        rate,
        amount: roundMoney(quantity * rate),
      };
    })
    .filter((item) => item.quantity > 0);
}

function choosePrimaryAssignment(
  assignments: AssignmentRow[],
  detailsMap: Map<string, DetailsRow>
): Map<string, AssignmentRow> {
  const byFlat = new Map<string, AssignmentRow>();
  for (const assignment of assignments) {
    const key = String(assignment.flat_id);
    const current = byFlat.get(key);
    if (!current) {
      byFlat.set(key, assignment);
      continue;
    }
    const currentOccupancy = detailsMap.get(current.resident_id)?.occupancy_type ?? 'Tenant';
    const nextOccupancy = detailsMap.get(assignment.resident_id)?.occupancy_type ?? 'Tenant';
    if (currentOccupancy !== 'Owner' && nextOccupancy === 'Owner') {
      byFlat.set(key, assignment);
    }
  }
  return byFlat;
}

export async function GET(request: NextRequest) {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const admin = getSupabaseAdminClient();
    const now = new Date();
    const yearParam = Number(request.nextUrl.searchParams.get('year'));
    const monthParam = Number(request.nextUrl.searchParams.get('month'));
    const selectedYear =
      Number.isInteger(yearParam) && yearParam >= 2000 && yearParam <= 2200
        ? yearParam
        : now.getFullYear();
    const selectedMonth =
      Number.isInteger(monthParam) && monthParam >= 1 && monthParam <= 12
        ? monthParam
        : now.getMonth() + 1;
    const today = new Date().toISOString().slice(0, 10);

    const overdueRes = await admin
      .from('maintenance_bills')
      .update({ status: 'Overdue' })
      .eq('status', 'Pending')
      .lt('due_date', today);
    if (overdueRes.error) throw new Error(overdueRes.error.message);

    const [
      flatsRes,
      assignmentsRes,
      usersRes,
      detailsRes,
      chargesRes,
      billsRes,
      itemsRes,
      paymentsRes,
    ] = await Promise.all([
      admin.from('flats').select('flat_id, wing, room_no, bhk').order('wing').order('room_no'),
      admin
        .from('flat_assignments')
        .select('assignment_id, resident_id, flat_id, approved_at')
        .eq('approval_status', 'Approved')
        .is('ended_at', null),
      admin.from('users').select('user_id, name, email'),
      admin
        .from('resident_details')
        .select('resident_id, occupancy_type, two_wheeler_count, four_wheeler_count'),
      admin
        .from('maintenance_charges')
        .select(
          'charge_id, charge_name, charge_type, calculation_type, rate, is_active, effective_from, effective_until'
        )
        .order('effective_from', { ascending: false })
        .order('charge_id', { ascending: true }),
      admin
        .from('maintenance_bills')
        .select(
          'bill_id, flat_id, assignment_id, billing_month, billing_year, base_amount, late_fee, total_amount, due_date, status, generated_at'
        )
        .order('billing_year', { ascending: false })
        .order('billing_month', { ascending: false })
        .order('flat_id', { ascending: true }),
      admin
        .from('bill_items')
        .select('item_id, bill_id, charge_id, charge_name, quantity, rate, amount')
        .order('item_id', { ascending: true }),
      admin.from('payments').select('payment_id, bill_id, amount, status'),
    ]);

    for (const res of [
      flatsRes,
      assignmentsRes,
      usersRes,
      detailsRes,
      chargesRes,
      billsRes,
      itemsRes,
      paymentsRes,
    ]) {
      if (res.error) throw new Error(res.error.message);
    }

    const flats = (flatsRes.data ?? []) as FlatRow[];
    const assignments = (assignmentsRes.data ?? []) as AssignmentRow[];
    const users = new Map(
      ((usersRes.data ?? []) as UserRow[]).map((u) => [u.user_id, u])
    );
    const detailsMap = new Map(
      ((detailsRes.data ?? []) as DetailsRow[]).map((d) => [d.resident_id, d])
    );
    const charges = (chargesRes.data ?? []) as ChargeRow[];
    const billRows = (billsRes.data ?? []) as BillRow[];
    const itemRows = (itemsRes.data ?? []) as ItemRow[];
    const paymentRows = (paymentsRes.data ?? []) as PaymentRow[];

    const primaryByFlat = choosePrimaryAssignment(assignments, detailsMap);
    const assignmentById = new Map(
      assignments.map((a) => [String(a.assignment_id), a])
    );
    const flatById = new Map(flats.map((f) => [String(f.flat_id), f]));

    const itemsByBill = new Map<string, ItemRow[]>();
    for (const item of itemRows) {
      const key = String(item.bill_id);
      itemsByBill.set(key, [...(itemsByBill.get(key) ?? []), item]);
    }

    const paidByBill = new Map<string, number>();
    for (const payment of paymentRows) {
      if (payment.status !== 'Approved') continue;
      const key = String(payment.bill_id);
      paidByBill.set(key, (paidByBill.get(key) ?? 0) + Number(payment.amount || 0));
    }

    const bills = billRows.map((bill) => {
      const flat = flatById.get(String(bill.flat_id));
      const assignment =
        assignmentById.get(String(bill.assignment_id)) ??
        primaryByFlat.get(String(bill.flat_id));
      const resident = assignment ? users.get(assignment.resident_id) : undefined;
      const paidAmount = roundMoney(paidByBill.get(String(bill.bill_id)) ?? 0);
      return {
        bill_id: Number(bill.bill_id),
        flat_id: Number(bill.flat_id),
        flat_label: flat ? `${flat.wing}-${flat.room_no}` : `Flat #${bill.flat_id}`,
        bhk: flat?.bhk ?? null,
        resident_id: assignment?.resident_id ?? null,
        resident_name: resident?.name || resident?.email || 'Resident',
        assignment_id: Number(bill.assignment_id),
        billing_month: bill.billing_month,
        billing_year: bill.billing_year,
        base_amount: Number(bill.base_amount),
        late_fee: Number(bill.late_fee),
        total_amount: Number(bill.total_amount),
        paid_amount: paidAmount,
        due_date: bill.due_date,
        status: bill.status,
        generated_at: bill.generated_at,
        items: (itemsByBill.get(String(bill.bill_id)) ?? []).map((item) => ({
          item_id: Number(item.item_id),
          charge_id: Number(item.charge_id),
          charge_name: item.charge_name,
          quantity: Number(item.quantity),
          rate: Number(item.rate),
          amount: Number(item.amount),
        })),
      };
    });

    const billsByFlat = new Map<string, typeof bills>();
    for (const bill of bills) {
      const key = String(bill.flat_id);
      billsByFlat.set(key, [...(billsByFlat.get(key) ?? []), bill]);
    }

    const periodBills = new Map<string, (typeof bills)[number]>();
    for (const bill of bills) {
      if (bill.billing_year === selectedYear && bill.billing_month === selectedMonth) {
        periodBills.set(String(bill.flat_id), bill);
      }
    }

    const periodDefaultDueDate = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-15`;

    const flatEntries = flats.map((flat) => {
      const key = String(flat.flat_id);
      const assignment = primaryByFlat.get(key) ?? null;
      const resident = assignment ? users.get(assignment.resident_id) : undefined;
      const details = assignment ? detailsMap.get(assignment.resident_id) : undefined;
      const existingBill = periodBills.get(key) ?? null;
      const dueForCharges = existingBill?.due_date ?? periodDefaultDueDate;
      const expectedItems = assignment
        ? expectedItemsForAssignment(
            charges,
            {
              bhk: flat.bhk,
              two_wheeler_count: details?.two_wheeler_count ?? 0,
              four_wheeler_count: details?.four_wheeler_count ?? 0,
            },
            dueForCharges
          )
        : [];
      const expectedTotal = roundMoney(
        expectedItems.reduce((sum, item) => sum + item.amount, 0)
      );
      const pendingBills = (billsByFlat.get(key) ?? [])
        .filter((bill) => bill.total_amount - bill.paid_amount > 0.001)
        .map((bill) => ({
          bill_id: bill.bill_id,
          billing_month: bill.billing_month,
          billing_year: bill.billing_year,
          period_label: monthLabel(bill.billing_month, bill.billing_year),
          due_date: bill.due_date,
          status: bill.status,
          outstanding: roundMoney(Math.max(0, bill.total_amount - bill.paid_amount)),
        }));
      return {
        flat_id: Number(flat.flat_id),
        flat_label: `${flat.wing}-${flat.room_no}`,
        wing: flat.wing,
        room_no: flat.room_no,
        bhk: flat.bhk,
        assignment_id: assignment ? Number(assignment.assignment_id) : null,
        resident_id: assignment?.resident_id ?? null,
        resident_name: resident?.name || resident?.email || null,
        resident_email: resident?.email ?? null,
        occupancy_type: details?.occupancy_type ?? null,
        two_wheeler_count: details?.two_wheeler_count ?? 0,
        four_wheeler_count: details?.four_wheeler_count ?? 0,
        expected_items: expectedItems,
        expected_total: expectedTotal,
        bill: existingBill
          ? {
              bill_id: existingBill.bill_id,
              base_amount: existingBill.base_amount,
              late_fee: existingBill.late_fee,
              total_amount: existingBill.total_amount,
              paid_amount: existingBill.paid_amount,
              due_date: existingBill.due_date,
              status: existingBill.status,
              generated_at: existingBill.generated_at,
            }
          : null,
        pending_bills: pendingBills,
        pending_total: roundMoney(pendingBills.reduce((sum, bill) => sum + bill.outstanding, 0)),
      };
    });

    return NextResponse.json(
      {
        bills,
        flatEntries: flatEntries.sort((a, b) =>
          a.flat_label.localeCompare(b.flat_label, undefined, { numeric: true })
        ),
        charges: charges.map((charge) => ({
          charge_id: Number(charge.charge_id),
          charge_name: charge.charge_name,
          charge_type: charge.charge_type,
          calculation_type: charge.calculation_type,
          rate: Number(charge.rate),
          is_active: charge.is_active,
          effective_from: charge.effective_from,
          effective_until: charge.effective_until,
        })),
        period: {
          year: selectedYear,
          month: selectedMonth,
          label: monthLabel(selectedMonth, selectedYear),
          default_due_date: periodDefaultDueDate,
          is_current:
            selectedYear === now.getFullYear() && selectedMonth === now.getMonth() + 1,
        },
        today,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load bills.' },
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
    const parsed = requestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid billing request.' },
        { status: 400 }
      );
    }

    const admin = getSupabaseAdminClient();

    if (parsed.data.action === 'generate') {
      const { billing_year, billing_month, due_date, assignment_ids } = parsed.data;

      const [flatsRes, assignmentsRes, detailsRes, chargesRes, existingRes] =
        await Promise.all([
          admin.from('flats').select('flat_id, wing, room_no, bhk'),
          admin
            .from('flat_assignments')
            .select('assignment_id, resident_id, flat_id, approved_at')
            .eq('approval_status', 'Approved')
            .is('ended_at', null),
          admin
            .from('resident_details')
            .select('resident_id, occupancy_type, two_wheeler_count, four_wheeler_count'),
          admin
            .from('maintenance_charges')
            .select(
              'charge_id, charge_name, charge_type, calculation_type, rate, is_active, effective_from, effective_until'
            ),
          admin
            .from('maintenance_bills')
            .select('bill_id, flat_id')
            .eq('billing_month', billing_month)
            .eq('billing_year', billing_year),
        ]);

      for (const res of [flatsRes, assignmentsRes, detailsRes, chargesRes, existingRes]) {
        if (res.error) throw new Error(res.error.message);
      }

      const flats = (flatsRes.data ?? []) as FlatRow[];
      const flatById = new Map(flats.map((f) => [String(f.flat_id), f]));
      const detailsMap = new Map(
        ((detailsRes.data ?? []) as DetailsRow[]).map((d) => [d.resident_id, d])
      );
      const charges = (chargesRes.data ?? []) as ChargeRow[];
      const existingFlatIds = new Set(
        ((existingRes.data ?? []) as { flat_id: number | string }[]).map((b) => String(b.flat_id))
      );

      let candidateAssignments = (assignmentsRes.data ?? []) as AssignmentRow[];
      if (assignment_ids && assignment_ids.length > 0) {
        const wanted = new Set(assignment_ids.map(String));
        candidateAssignments = candidateAssignments.filter((a) =>
          wanted.has(String(a.assignment_id))
        );
      } else {
        candidateAssignments = Array.from(
          choosePrimaryAssignment(candidateAssignments, detailsMap).values()
        );
      }

      // Deduplicate by flat (one maintenance bill per flat/month/year).
      const seenFlats = new Set<string>();
      const toGenerate: AssignmentRow[] = [];
      for (const assignment of candidateAssignments) {
        const flatKey = String(assignment.flat_id);
        if (seenFlats.has(flatKey)) continue;
        seenFlats.add(flatKey);
        toGenerate.push(assignment);
      }

      if (toGenerate.length === 0) {
        return NextResponse.json(
          { error: 'No matching approved flat assignments were found for this selection.' },
          { status: 400 }
        );
      }

      let generated = 0;
      let skipped = 0;
      const generatedFlats: string[] = [];

      for (const assignment of toGenerate) {
        const flatKey = String(assignment.flat_id);
        if (existingFlatIds.has(flatKey)) {
          skipped += 1;
          continue;
        }
        const flat = flatById.get(flatKey);
        if (!flat) {
          skipped += 1;
          continue;
        }
        const details = detailsMap.get(assignment.resident_id);
        const items = expectedItemsForAssignment(
          charges,
          {
            bhk: flat.bhk,
            two_wheeler_count: details?.two_wheeler_count ?? 0,
            four_wheeler_count: details?.four_wheeler_count ?? 0,
          },
          due_date
        );
        if (items.length === 0) {
          skipped += 1;
          continue;
        }
        const total = roundMoney(items.reduce((sum, item) => sum + item.amount, 0));

        const { data: insertedBill, error: billError } = await admin
          .from('maintenance_bills')
          .insert({
            flat_id: flat.flat_id,
            assignment_id: assignment.assignment_id,
            billing_month,
            billing_year,
            base_amount: total,
            late_fee: 0,
            total_amount: total,
            due_date,
            status: 'Pending',
          })
          .select('bill_id')
          .single();

        if (billError) {
          if (billError.code === '23505') {
            existingFlatIds.add(flatKey);
            skipped += 1;
            continue;
          }
          throw new Error(billError.message);
        }

        const { error: itemsError } = await admin.from('bill_items').insert(
          items.map((item) => ({
            bill_id: insertedBill.bill_id,
            charge_id: item.charge_id,
            charge_name: item.charge_name,
            quantity: item.quantity,
            rate: item.rate,
            amount: item.amount,
          }))
        );
        if (itemsError) {
          await admin.from('maintenance_bills').delete().eq('bill_id', insertedBill.bill_id);
          throw new Error(itemsError.message);
        }

        existingFlatIds.add(flatKey);
        generated += 1;
        generatedFlats.push(`${flat.wing}-${flat.room_no}`);
      }

      const periodLabel = monthLabel(billing_month, billing_year);
      await recordSuperAdminAction(
        { userId: session.userId, email: session.email },
        'BILLS_GENERATED',
        `${billing_year}-${String(billing_month).padStart(2, '0')}`,
        {
          billingYear: billing_year,
          billingMonth: billing_month,
          dueDate: due_date,
          generated,
          skipped,
          flats: generatedFlats,
        }
      );

      let message: string;
      if (generated > 0) {
        message = `${generated} bill${generated === 1 ? '' : 's'} generated for ${periodLabel}.${
          skipped > 0 ? ` ${skipped} flat${skipped === 1 ? '' : 's'} already had a bill or no charges.` : ''
        }`;
      } else if (skipped > 0) {
        message = `No new bills were generated for ${periodLabel}. ${skipped} flat${
          skipped === 1 ? '' : 's'
        } already had a bill or no applicable charges.`;
      } else {
        message = `No eligible flats found for ${periodLabel}.`;
      }

      return NextResponse.json({ ok: true, generated, skipped, message });
    }

    if (parsed.data.action === 'update_bill') {
      const { bill_id, due_date, late_fee, items } = parsed.data;
      const { data: billData, error: billError } = await admin
        .from('maintenance_bills')
        .select(
          'bill_id, flat_id, assignment_id, billing_month, billing_year, base_amount, late_fee, total_amount, due_date, status'
        )
        .eq('bill_id', bill_id)
        .maybeSingle();
      if (billError) throw new Error(billError.message);
      if (!billData) return NextResponse.json({ error: 'Bill not found.' }, { status: 404 });

      const [paymentsRes, existingItemsRes, flatsRes] = await Promise.all([
        admin.from('payments').select('amount, status').eq('bill_id', bill_id),
        admin.from('bill_items').select('item_id, charge_id, charge_name').eq('bill_id', bill_id),
        admin.from('flats').select('flat_id, wing, room_no').eq('flat_id', billData.flat_id),
      ]);
      if (paymentsRes.error) throw new Error(paymentsRes.error.message);
      if (existingItemsRes.error) throw new Error(existingItemsRes.error.message);
      if (flatsRes.error) throw new Error(flatsRes.error.message);

      const paidAmount = (paymentsRes.data ?? [])
        .filter((p) => p.status === 'Approved')
        .reduce((sum, p) => sum + Number(p.amount || 0), 0);
      const existingItems = (existingItemsRes.data ?? []) as {
        item_id: number | string;
        charge_id: number | string;
        charge_name: string;
      }[];

      let baseAmount = Number(billData.base_amount);
      if (items) {
        const chargeIds = Array.from(new Set(items.map((i) => i.charge_id)));
        const { data: chargeData, error: chargeError } = await admin
          .from('maintenance_charges')
          .select('charge_id, charge_name')
          .in('charge_id', chargeIds);
        if (chargeError) throw new Error(chargeError.message);
        const chargeMap = new Map(
          ((chargeData ?? []) as { charge_id: number | string; charge_name: string }[]).map((c) => [
            String(c.charge_id),
            c.charge_name,
          ])
        );
        for (const chargeId of chargeIds) {
          if (!chargeMap.has(String(chargeId))) {
            return NextResponse.json(
              { error: `Charge #${chargeId} no longer exists.` },
              { status: 400 }
            );
          }
        }

        const existingById = new Map(existingItems.map((i) => [String(i.item_id), i]));
        const keptItemIds = new Set(
          items
            .map((item) => (item.item_id ? String(item.item_id) : null))
            .filter((value): value is string => Boolean(value))
        );

        const toDelete = existingItems
          .filter((item) => !keptItemIds.has(String(item.item_id)))
          .map((item) => item.item_id);
        if (toDelete.length > 0) {
          const { error } = await admin.from('bill_items').delete().in('item_id', toDelete);
          if (error) throw new Error(error.message);
        }

        baseAmount = 0;
        for (const item of items) {
          const amount = roundMoney(item.quantity * item.rate);
          baseAmount = roundMoney(baseAmount + amount);
          if (item.item_id && existingById.has(String(item.item_id))) {
            const { error } = await admin
              .from('bill_items')
              .update({
                quantity: item.quantity,
                rate: item.rate,
                amount,
              })
              .eq('item_id', item.item_id)
              .eq('bill_id', bill_id);
            if (error) throw new Error(error.message);
          } else {
            const chargeName = chargeMap.get(String(item.charge_id)) || `Charge #${item.charge_id}`;
            const { error } = await admin.from('bill_items').insert({
              bill_id,
              charge_id: item.charge_id,
              charge_name: chargeName,
              quantity: item.quantity,
              rate: item.rate,
              amount,
            });
            if (error) throw new Error(error.message);
          }
        }
      }

      const totalAmount = roundMoney(baseAmount + late_fee);
      if (totalAmount < paidAmount - 0.001) {
        return NextResponse.json(
          {
            error: `Bill total cannot be less than already approved payments (₹${paidAmount.toFixed(2)}).`,
          },
          { status: 400 }
        );
      }

      const today = new Date().toISOString().slice(0, 10);
      const nextStatus =
        totalAmount > 0 && paidAmount >= totalAmount - 0.001
          ? 'Paid'
          : due_date < today
            ? 'Overdue'
            : 'Pending';

      const { error: updateError } = await admin
        .from('maintenance_bills')
        .update({
          base_amount: baseAmount,
          late_fee,
          total_amount: totalAmount,
          due_date,
          status: nextStatus,
        })
        .eq('bill_id', bill_id);
      if (updateError) throw new Error(updateError.message);

      const flat = (flatsRes.data ?? [])[0] as { wing: string; room_no: string } | undefined;
      const periodLabel = monthLabel(billData.billing_month, billData.billing_year);
      await recordSuperAdminAction(
        { userId: session.userId, email: session.email },
        'BILL_UPDATED',
        bill_id,
        {
          flatName: flat ? `${flat.wing}-${flat.room_no}` : `Flat #${billData.flat_id}`,
          period: periodLabel,
          totalAmount,
          lateFee: late_fee,
          dueDate: due_date,
        }
      );

      return NextResponse.json({
        ok: true,
        message: `Bill for ${flat ? `${flat.wing}-${flat.room_no}` : `#${bill_id}`} (${periodLabel}) updated.`,
      });
    }

    // delete_bill
    const { bill_id } = parsed.data;
    const { data: billData, error: billError } = await admin
      .from('maintenance_bills')
      .select('bill_id, flat_id, billing_month, billing_year')
      .eq('bill_id', bill_id)
      .maybeSingle();
    if (billError) throw new Error(billError.message);
    if (!billData) return NextResponse.json({ error: 'Bill not found.' }, { status: 404 });

    const [paymentsRes, flatsRes] = await Promise.all([
      admin.from('payments').select('payment_id').eq('bill_id', bill_id).limit(1),
      admin.from('flats').select('wing, room_no').eq('flat_id', billData.flat_id).maybeSingle(),
    ]);
    if (paymentsRes.error) throw new Error(paymentsRes.error.message);
    if (flatsRes.error) throw new Error(flatsRes.error.message);
    if ((paymentsRes.data ?? []).length > 0) {
      return NextResponse.json(
        { error: 'This bill has payment records and cannot be deleted.' },
        { status: 409 }
      );
    }

    const { error: deleteError } = await admin
      .from('maintenance_bills')
      .delete()
      .eq('bill_id', bill_id);
    if (deleteError) throw new Error(deleteError.message);

    const flat = flatsRes.data as { wing: string; room_no: string } | null;
    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      'BILL_DELETED',
      bill_id,
      {
        flatName: flat ? `${flat.wing}-${flat.room_no}` : `Flat #${billData.flat_id}`,
        period: monthLabel(billData.billing_month, billData.billing_year),
      }
    );

    return NextResponse.json({ ok: true, message: 'Bill deleted.' });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to process billing request.' },
      { status: 500 }
    );
  }
}
