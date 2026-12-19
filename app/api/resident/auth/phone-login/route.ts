import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerAuthClient } from '@/lib/supabase/ssr';
import { isPlausiblePhoneInput, normalizePhoneDigits } from '@/lib/resident/phone';

const loginSchema = z.object({
  phone: z.string().trim().min(1, 'Phone number is required.'),
  password: z.string().min(1, 'Password is required.'),
});

export async function POST(request: NextRequest) {
  try {
    const raw = await request.json().catch(() => null);
    const parsed = loginSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Phone number and password are required.' },
        { status: 400 }
      );
    }
    if (!isPlausiblePhoneInput(parsed.data.phone)) {
      return NextResponse.json(
        { error: 'Please enter a valid phone number (10 to 15 digits).' },
        { status: 400 }
      );
    }

    const phoneDigits = normalizePhoneDigits(parsed.data.phone);
    const admin = getSupabaseAdminClient();
    const { data: users, error: usersError } = await admin
      .from('users')
      .select('user_id, email, phone, type, status')
      .eq('type', 'resident')
      .not('phone', 'is', null);

    if (usersError) throw new Error(usersError.message);

    const target = (users ?? []).find(
      (user) => normalizePhoneDigits(String(user.phone ?? '')) === phoneDigits
    );

    if (!target || target.status !== 'active' || !target.email) {
      return NextResponse.json(
        { error: 'Invalid phone number or password.' },
        { status: 401 }
      );
    }

    const supabase = await createSupabaseServerAuthClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: String(target.email),
      password: parsed.data.password,
    });

    if (error || !data.user) {
      return NextResponse.json(
        { error: 'Invalid phone number or password.' },
        { status: 401 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        user: {
          user_id: target.user_id,
          phone: target.phone,
          email: target.email,
        },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Sign in failed.' },
      { status: 500 }
    );
  }
}
