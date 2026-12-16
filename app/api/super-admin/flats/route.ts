import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { recordSuperAdminAction } from '@/lib/super-admin/database';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

const flatSchema = z.object({
  wing: z.string().trim().min(1, 'Wing is required.').max(10),
  room_no: z.string().trim().max(20).optional(),
  room_numbers: z.union([z.string(), z.array(z.string())]).optional(),
  bhk: z.coerce.number().int().min(1, 'BHK must be at least 1.').max(5, 'BHK must be 1–5.'),
});

const updateSchema = flatSchema.extend({
  flat_id: z.coerce.number().int().positive(),
});

const deleteSchema = z.object({
  flat_id: z.coerce.number().int().positive(),
});

interface FlatRow {
  flat_id: number | string;
  wing: string;
  room_no: string;
  bhk: number;
  created_at: string;
}

interface AssignmentRow {
  assignment_id: number | string;
  resident_id: string;
  flat_id: number | string;
  approval_status: string;
  ended_at: string | null;
}

interface DetailsRow {
  resident_id: string;
  occupancy_type: 'Owner' | 'Tenant';
}

interface UserRow {
  user_id: string;
  name: string | null;
  email: string;
}

export async function GET() {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const admin = getSupabaseAdminClient();
    const [flatsRes, assignmentsRes, usersRes, detailsRes] = await Promise.all([
      admin
        .from('flats')
        .select('flat_id, wing, room_no, bhk, created_at')
        .order('wing', { ascending: true })
        .order('room_no', { ascending: true }),
      admin
        .from('flat_assignments')
        .select('assignment_id, resident_id, flat_id, approval_status, ended_at')
        .eq('approval_status', 'Approved')
        .is('ended_at', null),
      admin.from('users').select('user_id, name, email'),
      admin.from('resident_details').select('resident_id, occupancy_type'),
    ]);

    for (const res of [flatsRes, assignmentsRes, usersRes, detailsRes]) {
      if (res.error) throw new Error(res.error.message);
    }

    const userMap = new Map(
      ((usersRes.data ?? []) as UserRow[]).map((u) => [u.user_id, u.name || u.email])
    );
    const detailsMap = new Map(
      ((detailsRes.data ?? []) as DetailsRow[]).map((d) => [d.resident_id, d.occupancy_type])
    );
    const assignmentsByFlat = new Map<string, AssignmentRow[]>();
    for (const a of (assignmentsRes.data ?? []) as AssignmentRow[]) {
      const key = String(a.flat_id);
      const list = assignmentsByFlat.get(key) ?? [];
      list.push(a);
      assignmentsByFlat.set(key, list);
    }

    const flats = ((flatsRes.data ?? []) as FlatRow[]).map((f) => {
      const active = assignmentsByFlat.get(String(f.flat_id)) ?? [];
      return {
        flat_id: Number(f.flat_id),
        wing: f.wing,
        room_no: f.room_no,
        bhk: f.bhk,
        created_at: f.created_at,
        occupants: active.map((a) => ({
          assignment_id: Number(a.assignment_id),
          resident_id: a.resident_id,
          resident_name: userMap.get(a.resident_id) ?? 'Resident',
          occupancy_type: detailsMap.get(a.resident_id) ?? 'Owner',
        })),
      };
    });

    return NextResponse.json({ flats }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load flats.' },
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
    const parsed = flatSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid flat details.' },
        { status: 400 }
      );
    }

    const admin = getSupabaseAdminClient();
    const wing = parsed.data.wing.toUpperCase();
    const bhk = parsed.data.bhk;

    let roomList: string[] = [];
    if (Array.isArray(parsed.data.room_numbers)) {
      roomList = parsed.data.room_numbers.map((r) => r.trim()).filter(Boolean);
    } else if (typeof parsed.data.room_numbers === 'string') {
      roomList = parsed.data.room_numbers
        .split(/[\s,;\n]+/)
        .map((r) => r.trim())
        .filter(Boolean);
    } else if (parsed.data.room_no) {
      roomList = [parsed.data.room_no.trim()];
    }

    roomList = Array.from(new Set(roomList));
    if (roomList.length === 0) {
      return NextResponse.json({ error: 'At least one flat/room number is required.' }, { status: 400 });
    }

    const payloads = roomList.map((room_no) => ({ wing, room_no, bhk }));
    const { data, error } = await admin
      .from('flats')
      .insert(payloads)
      .select('flat_id, wing, room_no, bhk, created_at');

    if (error) {
      const duplicate = error.code === '23505';
      return NextResponse.json(
        {
          error: duplicate
            ? `One or more flats in Wing ${wing} already exist.`
            : error.message,
        },
        { status: duplicate ? 409 : 500 }
      );
    }

    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      'FLAT_CREATED',
      data?.[0]?.flat_id ?? 0,
      { wing, bhk, count: data?.length ?? payloads.length, rooms: roomList }
    );
    return NextResponse.json({ ok: true, flats: data ?? [], count: data?.length ?? 0 }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to create flat.' },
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
    const parsed = updateSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid flat update.' },
        { status: 400 }
      );
    }

    const admin = getSupabaseAdminClient();
    const payload = {
      wing: parsed.data.wing.toUpperCase(),
      room_no: parsed.data.room_no,
      bhk: parsed.data.bhk,
    };
    const { data, error } = await admin
      .from('flats')
      .update(payload)
      .eq('flat_id', parsed.data.flat_id)
      .select('flat_id, wing, room_no, bhk, created_at')
      .maybeSingle();

    if (error) {
      const duplicate = error.code === '23505';
      return NextResponse.json(
        { error: duplicate ? `Flat ${payload.wing}-${payload.room_no} already exists.` : error.message },
        { status: duplicate ? 409 : 500 }
      );
    }
    if (!data) return NextResponse.json({ error: 'Flat not found.' }, { status: 404 });

    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      'FLAT_UPDATED',
      parsed.data.flat_id,
      payload
    );
    return NextResponse.json({ ok: true, flat: data });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to update flat.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const parsed = deleteSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid flat id.' }, { status: 400 });
    }

    const admin = getSupabaseAdminClient();
    const { data: existingFlat, error: findError } = await admin
      .from('flats')
      .select('flat_id, wing, room_no')
      .eq('flat_id', parsed.data.flat_id)
      .maybeSingle();
    if (findError) throw new Error(findError.message);
    if (!existingFlat) return NextResponse.json({ error: 'Flat not found.' }, { status: 404 });

    const { error } = await admin.from('flats').delete().eq('flat_id', parsed.data.flat_id);
    if (error) {
      if (error.code === '23503') {
        return NextResponse.json(
          { error: 'This flat is used by assignments or bills and cannot be deleted.' },
          { status: 409 }
        );
      }
      throw new Error(error.message);
    }

    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      'FLAT_DELETED',
      parsed.data.flat_id,
      { flatName: `${existingFlat.wing}-${existingFlat.room_no}`, wing: existingFlat.wing, roomNo: existingFlat.room_no }
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to delete flat.' },
      { status: 500 }
    );
  }
}
