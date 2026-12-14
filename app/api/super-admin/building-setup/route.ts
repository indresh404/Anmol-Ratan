import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { appendAuditLog, readDatabase, writeDatabase } from '@/lib/super-admin/store';

const buildingSchema = z.object({
  societyName: z.string().min(2),
  buildingName: z.string().min(2),
  address: z.string().min(4),
  city: z.string().min(2),
  state: z.string().min(2),
  pinCode: z.string().regex(/^\d{6}$/, 'PIN code must be 6 digits'),
  contactNumber: z.string().min(7),
  officialEmail: z.string().email(),
  logoUrl: z.string().nullable().optional(),
  financialYear: z.string().min(4),
  currency: z.string().min(3),
  billingCycle: z.enum(['MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'YEARLY']),
});

export async function GET() {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const db = readDatabase();
  return NextResponse.json({
    society: db.society,
    history: db.buildingHistory,
    wings: db.wings,
    flats: db.flats,
  });
}

export async function PUT(req: Request) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = buildingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Validation failed' },
        { status: 400 }
      );
    }

    const db = readDatabase();
    const previous = { ...db.society };
    db.society = {
      ...db.society,
      ...parsed.data,
      logoUrl: parsed.data.logoUrl ?? db.society.logoUrl,
      updatedAt: new Date().toISOString(),
    };

    db.buildingHistory.unshift({
      id: `BH-${String(db.buildingHistory.length + 1).padStart(3, '0')}`,
      summary: `Updated society profile (${db.society.societyName}, ${db.society.billingCycle})`,
      actor: session.name,
      timestamp: new Date().toISOString(),
    });

    appendAuditLog(db, {
      userId: session.userId,
      actor: session.name,
      role: 'SUPER_ADMIN',
      action: 'UPDATE_BUILDING_SETUP',
      module: 'BUILDING_SETUP',
      relatedRecordId: db.society.id,
      previousValue: previous,
      newValue: db.society,
      reason: 'Society building configuration updated',
    });

    writeDatabase(db);
    return NextResponse.json({ society: db.society, history: db.buildingHistory });
  } catch {
    return NextResponse.json({ error: 'Failed to update building setup' }, { status: 500 });
  }
}
