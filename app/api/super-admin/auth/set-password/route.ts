import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkAuthRateLimit, isSuperAdminAuthConfigured } from '@/lib/super-admin/auth';
import { createSupabaseServerAuthClient } from '@/lib/supabase/ssr';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { getPendingSuperAdmin, isMissingSchemaError, normalizeEmail } from '@/lib/super-admin/accounts';
import { checkPasswordStrength } from '@/lib/super-admin/password';
import { getRequestMeta, recordAuthEvent } from '@/lib/super-admin/audit';

const schema = z.object({
  password: z.string().min(1, 'Password is required.'),
  confirmPassword: z.string().optional(),
});

export async function POST(req: Request) {
  if (!isSuperAdminAuthConfigured()) {
    return NextResponse.json(
      { error: 'Super Admin authentication is not configured on this server.' },
      { status: 503 }
    );
  }

  const { ip, userAgent } = getRequestMeta(req);

  try {
    const supabase = await createSupabaseServerAuthClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user || !user.email) {
      return NextResponse.json(
        { error: 'Your verification session is missing or expired. Verify your email again.' },
        { status: 401 }
      );
    }

    if (!checkAuthRateLimit(`sa-set-password:user:${user.id}`, 6, 10 * 60_000)) {
      return NextResponse.json(
        { error: 'Too many attempts. Please wait before trying again.' },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Enter a password.' },
        { status: 400 }
      );
    }

    if (parsed.data.confirmPassword !== undefined && parsed.data.password !== parsed.data.confirmPassword) {
      return NextResponse.json({ error: 'Passwords do not match.' }, { status: 400 });
    }

    const strength = checkPasswordStrength(parsed.data.password);
    if (!strength.valid) {
      return NextResponse.json(
        { error: strength.issues[0] || 'Choose a stronger password.' },
        { status: 400 }
      );
    }

    const email = normalizeEmail(user.email);
    const pending = await getPendingSuperAdmin(email);
    if (!pending || pending.profile.id !== user.id) {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => null);
      return NextResponse.json(
        { error: 'This Super Admin setup is no longer valid.' },
        { status: 403 }
      );
    }

    const { error: updateError } = await supabase.auth.updateUser({
      password: parsed.data.password,
    });

    if (updateError) {
      return NextResponse.json(
        { error: updateError.message || 'Could not set the password. Please try again.' },
        { status: 400 }
      );
    }

    const admin = getSupabaseAdminClient();
    const { error: activateError } = await admin
      .from('users')
      .update({ active: true, profile_completed: true })
      .eq('id', user.id)
      .eq('user_type', 'SuperAdmin');

    if (activateError) throw new Error(activateError.message);

    await recordAuthEvent({
      eventType: 'PASSWORD_SET',
      actorId: user.id,
      actorEmail: user.email,
      targetUserId: user.id,
      targetEmail: user.email,
      ip,
      userAgent,
      metadata: { flow: 'first_time_setup' },
    });

    // Initial setup and normal login are separate. The next login asks for
    // password + TOTP only, never another setup OTP.
    await supabase.auth.signOut({ scope: 'local' }).catch(() => null);

    return NextResponse.json({ ok: true, next: '/super-admin/login?setup=complete' });
  } catch (error) {
    if (isMissingSchemaError(error)) {
      return NextResponse.json(
        {
          error:
            'Database schema is not initialized. Run supabase/schema.sql in the Supabase SQL editor, then try again.',
        },
        { status: 503 }
      );
    }
    console.error(
      '[super-admin/set-password] error:',
      error instanceof Error ? error.message : 'unknown error'
    );
    return NextResponse.json({ error: 'Could not set the password. Please try again.' }, { status: 500 });
  }
}
