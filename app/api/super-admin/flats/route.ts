import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import {
  calculateLateChargesPaise,
  calculateMaintenanceAmountPaise,
  getSocietyDate,
  getSuperAdminSettings,
  recordSuperAdminAction,
} from '@/lib/super-admin/database';

const assignmentSchema = z.object({
  entity: z.literal('assign'),
  roomId: z.string().uuid(),
  userId: z.string().uuid(),
  occupancyType: z.enum(['Owner', 'Rent']),
});

const feeSchema = z.object({
  entity: z.literal('flat_amount'),
  id: z.string().uuid(),
  amountRupees: z.number().finite().min(0).max(10000000),
});

const paymentSchema = z.object({
  entity: z.literal('toggle_month_payment'),
  id: z.string().uuid(),
  monthIndex: z.number().int().min(0).max(11),
  year: z.number().int().min(2000).max(2200),
});

export async function GET(request: Request) {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const parsedYear = Number(new URL(request.url).searchParams.get('year') || new Date().getFullYear());
  if (!Number.isInteger(parsedYear) || parsedYear < 2000 || parsedYear > 2200) {
    return NextResponse.json({ error: 'Year must be between 2000 and 2200.' }, { status: 400 });
  }

  try {
    const admin = getSupabaseAdminClient();
    const [
      { data: rooms, error: roomsError },
      { data: assignments, error: assignmentsError },
      { data: residents, error: residentsError },
      { data: payments, error: paymentsError },
      settings,
    ] = await Promise.all([
      admin
        .from('rooms')
        .select('id, wing, room_number, bhk, monthly_fee_paise')
        .order('wing')
        .order('room_number'),
      admin
        .from('user_rooms')
        .select('room_id, user_id, occupancy_type, approved')
        .eq('approved', true),
      admin
        .from('users')
        .select('id, name, email, active')
        .eq('user_type', 'Resident')
        .eq('active', true)
        .order('name'),
      admin
        .from('maintenance_payments')
        .select('id, room_id, billing_month, status, maintenance_amount_paise, late_penalty_paise, paid_amount_paise, paid_at, due_date')
        .eq('billing_year', parsedYear),
      getSuperAdminSettings(),
    ]);

    for (const error of [roomsError, assignmentsError, residentsError, paymentsError]) {
      if (error) throw new Error(error.message);
    }

    const roomRows = rooms ?? [];
    const residentsById = new Map((residents ?? []).map((resident) => [resident.id, resident]));
    const assignmentsByRoom = new Map<string, typeof assignments>();
    for (const assignment of assignments ?? []) {
      const current = assignmentsByRoom.get(assignment.room_id) ?? [];
      current.push(assignment);
      assignmentsByRoom.set(assignment.room_id, current);
    }
    const paymentsByRoom = new Map<string, typeof payments>();
    for (const payment of payments ?? []) {
      const current = paymentsByRoom.get(payment.room_id) ?? [];
      current.push(payment);
      paymentsByRoom.set(payment.room_id, current);
    }

    const wings = Array.from(new Set(roomRows.map((room) => room.wing))).map((code) => ({
      id: code,
      name: `Wing ${code}`,
      code,
      totalFloors: new Set(
        roomRows.filter((room) => room.wing === code).map((room) => String(room.room_number).slice(0, 1))
      ).size,
      status: 'ACTIVE' as const,
    }));

    const flats = roomRows.map((room) => {
      const occupants = (assignmentsByRoom.get(room.id) ?? [])
        .map((assignment) => ({
          assignment,
          resident: residentsById.get(assignment.user_id),
        }))
        .filter((entry) => entry.resident);
      const owner = occupants.find((entry) => entry.assignment.occupancy_type === 'Owner')?.resident;
      const tenant = occupants.find((entry) => entry.assignment.occupancy_type === 'Rent')?.resident;
      const today = getSocietyDate(settings);
      const dueDay = Math.min(28, Math.max(1, Number(settings.late_penalty.dueDay) || 15));
      const paymentRows = Array.from({ length: 12 }, (_, index) => {
        const month = index + 1;
        const savedPayment = paymentsByRoom.get(room.id)?.find((item) => Number(item.billing_month) === month);
        const calculatedDueDate = `${parsedYear}-${String(month).padStart(2, '0')}-${String(dueDay).padStart(2, '0')}`;
        const dueDate = savedPayment?.due_date || calculatedDueDate;
        const paid = savedPayment?.status === 'PAID';
        const maintenanceAmountPaise = savedPayment?.maintenance_amount_paise != null
          ? Number(savedPayment.maintenance_amount_paise)
          : calculateMaintenanceAmountPaise(settings, {
              bhk: String(room.bhk || ''),
              wing: String(room.wing || ''),
              occupancy: tenant ? 'Rent' : 'Owner',
              effectiveDate: dueDate,
              fallbackPaise: Number(room.monthly_fee_paise),
            });
        const latePenaltyPaise = paid
          ? Number(savedPayment?.late_penalty_paise || 0)
          : calculateLateChargesPaise(settings, maintenanceAmountPaise, dueDate, today);
        return {
          month,
          status: paid ? 'PAID' : 'UNPAID',
          maintenanceAmountPaise,
          latePenaltyPaise,
          paidAmountPaise: Number(savedPayment?.paid_amount_paise || 0),
          dueDate,
        };
      });
      const yearPayments = paymentRows.map((payment) => payment.status === 'PAID');

      return {
        id: room.id,
        wingId: room.wing,
        floorId: `${room.wing}-${String(room.room_number).slice(0, 1)}`,
        flatNumber: `${room.wing}-${room.room_number}`,
        bhkCategory: room.bhk.replace(/\s/g, ''),
        occupancyStatus: tenant ? 'TENANT_OCCUPIED' : owner ? 'OWNER_OCCUPIED' : 'VACANT',
        ownerName: owner?.name ?? null,
        tenantName: tenant?.name ?? null,
        ownerEmail: owner?.email ?? null,
        tenantEmail: tenant?.email ?? null,
        authorizedOccupants: occupants.map((entry) => ({
          id: entry.resident?.id,
          name: entry.resident?.name,
          email: entry.resident?.email,
          occupancyType: entry.assignment.occupancy_type,
        })),
        twoWheelerParking: 0,
        fourWheelerParking: 0,
        monthlyMaintenancePaise: Number(room.monthly_fee_paise),
        yearlyPayments: yearPayments,
        paymentRows,
        status: 'ACTIVE',
        history: [],
      };
    });

    const assignedToRoom = new Map(
      (assignments ?? []).map((assignment) => [assignment.user_id, assignment.room_id])
    );
    return NextResponse.json(
      {
        year: parsedYear,
        wings,
        floors: [],
        flats,
        residents: (residents ?? []).map((resident) => ({
          ...resident,
          roomId: assignedToRoom.get(resident.id) ?? null,
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load rooms and payments.' },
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
    const parsed = assignmentSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid room allotment.' }, { status: 400 });
    }

    const admin = getSupabaseAdminClient();
    const [{ data: room, error: roomError }, { data: resident, error: residentError }, { data: existing, error: existingError }] =
      await Promise.all([
        admin.from('rooms').select('id').eq('id', parsed.data.roomId).maybeSingle(),
        admin.from('users').select('id, user_type, active').eq('id', parsed.data.userId).maybeSingle(),
        admin.from('user_rooms').select('id, room_id').eq('user_id', parsed.data.userId).maybeSingle(),
      ]);

    for (const error of [roomError, residentError, existingError]) {
      if (error) throw new Error(error.message);
    }
    if (!room) return NextResponse.json({ error: 'Room not found.' }, { status: 404 });
    if (!resident || resident.user_type !== 'Resident' || !resident.active) {
      return NextResponse.json({ error: 'Select an active resident account.' }, { status: 400 });
    }
    const { data: assignment, error } = await admin
      .from('user_rooms')
      .upsert(
        {
          user_id: resident.id,
          room_id: room.id,
          occupancy_type: parsed.data.occupancyType,
          approved: true,
        },
        { onConflict: 'user_id' }
      )
      .select('id, room_id, user_id, occupancy_type, approved')
      .single();

    if (error) throw new Error(error.message);
    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      'ROOM_ALLOTTED',
      assignment.id,
      {
        roomId: room.id,
        previousRoomId: existing?.room_id ?? null,
        residentId: resident.id,
        occupancyType: parsed.data.occupancyType,
      }
    );
    return NextResponse.json({ assignment });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to allot resident.' },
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
    const body: unknown = await request.json();
    const feeParsed = feeSchema.safeParse(body);
    if (feeParsed.success) {
      const { data: room, error } = await getSupabaseAdminClient()
        .from('rooms')
        .update({ monthly_fee_paise: Math.round(feeParsed.data.amountRupees * 100) })
        .eq('id', feeParsed.data.id)
        .select('id, monthly_fee_paise')
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!room) return NextResponse.json({ error: 'Room not found.' }, { status: 404 });
      await recordSuperAdminAction(
        { userId: session.userId, email: session.email },
        'ROOM_MONTHLY_FEE_UPDATED',
        room.id,
        { monthlyFeePaise: room.monthly_fee_paise }
      );
      return NextResponse.json({ room });
    }

    const paymentParsed = paymentSchema.safeParse(body);
    if (!paymentParsed.success) {
      return NextResponse.json(
        { error: paymentParsed.error.issues[0]?.message || 'Invalid payment update.' },
        { status: 400 }
      );
    }

    const { id: roomId, monthIndex, year } = paymentParsed.data;
    const billingMonth = monthIndex + 1;
    const admin = getSupabaseAdminClient();
    const [
      { data: room, error: roomError },
      { data: assignments, error: assignmentsError },
      { data: existingPayment, error: paymentError },
      settings,
    ] = await Promise.all([
      admin.from('rooms').select('id, wing, bhk, monthly_fee_paise').eq('id', roomId).maybeSingle(),
      admin
        .from('user_rooms')
        .select('user_id, occupancy_type')
        .eq('room_id', roomId)
        .eq('approved', true)
        .limit(1),
      admin
        .from('maintenance_payments')
        .select('id, status')
        .eq('room_id', roomId)
        .eq('billing_year', year)
        .eq('billing_month', billingMonth)
        .maybeSingle(),
      getSuperAdminSettings(),
    ]);
    for (const error of [roomError, assignmentsError, paymentError]) {
      if (error) throw new Error(error.message);
    }
    if (!room) return NextResponse.json({ error: 'Room not found.' }, { status: 404 });

    if (existingPayment?.status === 'PAID') {
      const { data: payment, error } = await admin
        .from('maintenance_payments')
        .update({ status: 'UNPAID', paid_amount_paise: 0, late_penalty_paise: 0, paid_at: null })
        .eq('id', existingPayment.id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      await recordSuperAdminAction(
        { userId: session.userId, email: session.email },
        'MAINTENANCE_PAYMENT_REVERSED',
        payment.id,
        { roomId, year, billingMonth }
      );
      return NextResponse.json({ payment });
    }

    const penalty = settings.late_penalty;
    const dueDay = Math.min(28, Math.max(1, Number(penalty.dueDay) || 15));
    const dueDate = `${year}-${String(billingMonth).padStart(2, '0')}-${String(dueDay).padStart(2, '0')}`;
    const today = getSocietyDate(settings);
    const occupancy = assignments?.[0]?.occupancy_type === 'Rent' ? 'Rent' : 'Owner';
    const maintenanceAmountPaise = calculateMaintenanceAmountPaise(settings, {
      bhk: String(room.bhk || ''),
      wing: String(room.wing || ''),
      occupancy,
      effectiveDate: dueDate,
      fallbackPaise: Number(room.monthly_fee_paise),
    });
    const latePenaltyPaise = calculateLateChargesPaise(
      settings,
      maintenanceAmountPaise,
      dueDate,
      today
    );
    const paymentValues = {
      room_id: roomId,
      resident_user_id: assignments?.[0]?.user_id ?? null,
      billing_year: year,
      billing_month: billingMonth,
      due_date: dueDate,
      maintenance_amount_paise: maintenanceAmountPaise,
      late_penalty_paise: latePenaltyPaise,
      paid_amount_paise: maintenanceAmountPaise + latePenaltyPaise,
      status: 'PAID',
      paid_at: new Date().toISOString(),
      created_by: session.userId,
    };
    const { data: payment, error } = await admin
      .from('maintenance_payments')
      .upsert(paymentValues, { onConflict: 'room_id,billing_year,billing_month' })
      .select()
      .single();
    if (error) throw new Error(error.message);

    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      'MAINTENANCE_PAYMENT_RECORDED',
      payment.id,
      { roomId, year, billingMonth, paidAmountPaise: paymentValues.paid_amount_paise }
    );
    return NextResponse.json({ payment });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to update payment status.' },
      { status: 500 }
    );
  }
}
