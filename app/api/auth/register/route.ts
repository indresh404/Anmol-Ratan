import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

const registerSchema = z.object({
  name: z.string().min(2).max(80),
  phone: z.string().min(8).max(20),
  email: z.string().email(),
  wing: z.enum(['A', 'B', 'C']),
  flatNumber: z.string().min(3).max(10),
  occupancyType: z.enum(['Owner', 'Rent']).optional().default('Owner'),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please fill in all required fields with a valid email and flat number.' },
        { status: 400 }
      );
    }

    const { name, phone, email, wing, flatNumber, occupancyType } = parsed.data;
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedRoom = flatNumber.trim().toUpperCase();

    const supabase = getSupabaseAdminClient();

    // 1. Verify flat exists in public.rooms
    const { data: room, error: roomErr } = await supabase
      .from('rooms')
      .select('id, wing, room_number')
      .eq('wing', wing)
      .eq('room_number', normalizedRoom)
      .maybeSingle();

    if (roomErr || !room) {
      return NextResponse.json(
        { error: `Flat ${wing}-${normalizedRoom} was not found in the society directory.` },
        { status: 400 }
      );
    }

    // 2. Check for duplicate pending request for the same email and flat
    const { data: existingPending } = await supabase
      .from('resident_registration_requests')
      .select('id')
      .ilike('email', normalizedEmail)
      .eq('room_id', room.id)
      .eq('status', 'Pending')
      .maybeSingle();

    if (existingPending) {
      return NextResponse.json(
        { error: 'A pending registration request for this email and flat already exists.' },
        { status: 409 }
      );
    }

    // 4. Insert Pending registration request
    const { data: created, error: insertErr } = await supabase
      .from('resident_registration_requests')
      .insert({
        full_name: name.trim(),
        email: normalizedEmail,
        phone: phone.trim(),
        room_id: room.id,
        occupancy_type: occupancyType,
        status: 'Pending',
      })
      .select('id, status, created_at')
      .single();

    if (insertErr) {
      return NextResponse.json({ error: insertErr.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      requestId: created.id,
      status: created.status,
      message:
        'Your registration request has been submitted successfully. Your account will become active after Admin approval.',
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Registration request failed.' },
      { status: 500 }
    );
  }
}
