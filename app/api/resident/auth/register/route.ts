import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerAuthClient } from '@/lib/supabase/ssr';
import {
  isPlausiblePhoneInput,
  normalizePhoneDigits,
  phoneRegistrationEmail,
} from '@/lib/resident/phone';

const registerSchema = z.object({
  phone: z.string().trim().min(1, 'Phone number is required.'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(72, 'Password is too long.'),
});

export async function POST(request: NextRequest) {
  try {
    const raw = await request.json().catch(() => null);
    const parsed = registerSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid registration details.' },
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
    const syntheticEmail = phoneRegistrationEmail(phoneDigits);
    const admin = getSupabaseAdminClient();

    const [usersRes, emailRes] = await Promise.all([
      admin.from('users').select('user_id, phone, email').not('phone', 'is', null),
      admin.from('users').select('user_id').eq('email', syntheticEmail).maybeSingle(),
    ]);
    if (usersRes.error) throw new Error(usersRes.error.message);
    if (emailRes.error) throw new Error(emailRes.error.message);

    const duplicatePhone = (usersRes.data ?? []).some(
      (user) => normalizePhoneDigits(String(user.phone ?? '')) === phoneDigits
    );
    if (duplicatePhone || emailRes.data) {
      return NextResponse.json(
        { error: 'This phone number is already registered. Please sign in instead.' },
        { status: 409 }
      );
    }

    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email: syntheticEmail,
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: {
        full_name: '',
        phone: phoneDigits,
        auth_method: 'Phone',
      },
    });

    if (createError || !created.user) {
      const message = createError?.message || 'Unable to create resident account.';
      const isDuplicate = /already|registered|exists|unique/i.test(message);
      return NextResponse.json(
        {
          error: isDuplicate
            ? 'This phone number is already registered. Please sign in instead.'
            : message,
        },
        { status: isDuplicate ? 409 : 500 }
      );
    }

    const userId = created.user.id;
    const { error: userUpdateError } = await admin
      .from('users')
      .update({
        phone: phoneDigits,
        name: '',
        type: 'resident',
        status: 'active',
      })
      .eq('user_id', userId);

    if (userUpdateError) {
      await admin.auth.admin.deleteUser(userId).catch(() => undefined);
      const duplicate = userUpdateError.code === '23505';
      return NextResponse.json(
        {
          error: duplicate
            ? 'This phone number is already registered. Please sign in instead.'
            : userUpdateError.message,
        },
        { status: duplicate ? 409 : 500 }
      );
    }

    const supabase = await createSupabaseServerAuthClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: syntheticEmail,
      password: parsed.data.password,
    });

    if (signInError) {
      return NextResponse.json(
        {
          error:
            'Your account was created, but automatic sign-in failed. Please sign in with your phone number and password.',
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        user: {
          user_id: userId,
          phone: phoneDigits,
          email: syntheticEmail,
        },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Registration failed.' },
      { status: 500 }
    );
  }
}
