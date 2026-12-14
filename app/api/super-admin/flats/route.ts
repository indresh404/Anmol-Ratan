import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { appendAuditLog, readDatabase, writeDatabase } from '@/lib/super-admin/store';

const wingSchema = z.object({
  entity: z.literal('wing'),
  name: z.string().min(2),
  code: z.string().min(1).max(5),
  totalFloors: z.number().int().min(1),
});

const floorSchema = z.object({
  entity: z.literal('floor'),
  wingId: z.string().min(1),
  floorNumber: z.number().int().min(0),
  label: z.string().min(1),
});

const flatSchema = z.object({
  entity: z.literal('flat'),
  wingId: z.string().min(1),
  floorId: z.string().min(1),
  flatNumber: z.string().min(1),
  bhkCategory: z.enum(['1BHK', '2BHK', '3BHK', '4BHK', 'PENTHOUSE', 'SHOP']),
  occupancyStatus: z.enum(['OWNER_OCCUPIED', 'TENANT_OCCUPIED', 'VACANT', 'UNDER_MAINTENANCE']),
  ownerName: z.string().nullable().optional(),
  tenantName: z.string().nullable().optional(),
  twoWheelerParking: z.number().int().min(0),
  fourWheelerParking: z.number().int().min(0),
  monthlyMaintenanceRupees: z.number().min(0).optional(),
});

export async function GET() {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const db = readDatabase();
  return NextResponse.json({
    wings: db.wings,
    floors: db.floors,
    flats: db.flats,
  });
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
    const db = readDatabase();

    if (body.entity === 'wing') {
      const parsed = wingSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid wing' }, { status: 400 });
      }
      const wing = {
        id: `W-${parsed.data.code.toUpperCase()}`,
        name: parsed.data.name,
        code: parsed.data.code.toUpperCase(),
        totalFloors: parsed.data.totalFloors,
        status: 'ACTIVE' as const,
        createdAt: new Date().toISOString(),
      };
      db.wings.push(wing);
      appendAuditLog(db, {
        userId: session.userId,
        actor: session.name,
        role: 'SUPER_ADMIN',
        action: 'CREATE_WING',
        module: 'FLAT_MANAGEMENT',
        relatedRecordId: wing.id,
        previousValue: null,
        newValue: wing,
        reason: `Added wing ${wing.name}`,
      });
      writeDatabase(db);
      return NextResponse.json({ wing }, { status: 201 });
    }

    if (body.entity === 'floor') {
      const parsed = floorSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid floor' }, { status: 400 });
      }
      const floor = {
        id: `FL-${Date.now()}`,
        wingId: parsed.data.wingId,
        floorNumber: parsed.data.floorNumber,
        label: parsed.data.label,
        status: 'ACTIVE' as const,
      };
      db.floors.push(floor);
      appendAuditLog(db, {
        userId: session.userId,
        actor: session.name,
        role: 'SUPER_ADMIN',
        action: 'CREATE_FLOOR',
        module: 'FLAT_MANAGEMENT',
        relatedRecordId: floor.id,
        previousValue: null,
        newValue: floor,
        reason: `Added floor ${floor.label}`,
      });
      writeDatabase(db);
      return NextResponse.json({ floor }, { status: 201 });
    }

    if (body.entity === 'flat') {
      const parsed = flatSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid flat' }, { status: 400 });
      }
      const flat = {
        id: `F-${Date.now()}`,
        wingId: parsed.data.wingId,
        floorId: parsed.data.floorId,
        flatNumber: parsed.data.flatNumber.toUpperCase(),
        bhkCategory: parsed.data.bhkCategory,
        occupancyStatus: parsed.data.occupancyStatus,
        ownerName: parsed.data.ownerName || null,
        tenantName: parsed.data.tenantName || null,
        authorizedOccupants: [],
        twoWheelerParking: parsed.data.twoWheelerParking,
        fourWheelerParking: parsed.data.fourWheelerParking,
        monthlyMaintenancePaise: Math.round((parsed.data.monthlyMaintenanceRupees ?? 2800) * 100),
        yearlyPayments: Array(12).fill(false),
        status: 'ACTIVE' as const,
        history: [
          {
            date: new Date().toISOString().slice(0, 10),
            event: `Flat ${parsed.data.flatNumber.toUpperCase()} created`,
            actor: session.name,
          },
        ],
      };
      db.flats.push(flat);
      appendAuditLog(db, {
        userId: session.userId,
        actor: session.name,
        role: 'SUPER_ADMIN',
        action: 'CREATE_FLAT',
        module: 'FLAT_MANAGEMENT',
        relatedRecordId: flat.id,
        previousValue: null,
        newValue: flat,
        reason: `Added flat ${flat.flatNumber}`,
      });
      writeDatabase(db);
      return NextResponse.json({ flat }, { status: 201 });
    }

    return NextResponse.json({ error: 'Unknown entity' }, { status: 400 });
  } catch {
    return NextResponse.json({ error: 'Failed to create record' }, { status: 500 });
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
    const body = await req.json();
    const db = readDatabase();

    if (body.entity === 'wing_toggle') {
      const wing = db.wings.find((w) => w.id === body.id);
      if (!wing) return NextResponse.json({ error: 'Wing not found' }, { status: 404 });
      const prev = wing.status;
      wing.status = wing.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
      appendAuditLog(db, {
        userId: session.userId,
        actor: session.name,
        role: 'SUPER_ADMIN',
        action: 'TOGGLE_WING_STATUS',
        module: 'FLAT_MANAGEMENT',
        relatedRecordId: wing.id,
        previousValue: { status: prev },
        newValue: { status: wing.status },
        reason: `Wing ${wing.name} set to ${wing.status}`,
      });
      writeDatabase(db);
      return NextResponse.json({ wing });
    }

    if (body.entity === 'flat_amount') {
      const flat = db.flats.find((f) => f.id === body.id);
      if (!flat) return NextResponse.json({ error: 'Flat not found' }, { status: 404 });
      flat.monthlyMaintenancePaise = Math.round(Number(body.amountRupees) * 100);
      writeDatabase(db);
      return NextResponse.json({ flat });
    }

    if (body.entity === 'toggle_month_payment') {
      const flat = db.flats.find((f) => f.id === body.id);
      if (!flat) return NextResponse.json({ error: 'Flat not found' }, { status: 404 });
      if (!flat.yearlyPayments || flat.yearlyPayments.length !== 12) {
        flat.yearlyPayments = Array(12).fill(false);
      }
      const idx = Number(body.monthIndex);
      if (idx >= 0 && idx < 12) {
        flat.yearlyPayments[idx] = !flat.yearlyPayments[idx];
      }
      writeDatabase(db);
      return NextResponse.json({ flat });
    }

    return NextResponse.json({ error: 'Unsupported PATCH action' }, { status: 400 });
  } catch {
    return NextResponse.json({ error: 'Failed to update' }, { status: 500 });
  }
}
