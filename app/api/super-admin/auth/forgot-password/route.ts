import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkAuthRateLimit, isSuperAdminAuthConfigured } from '@/lib/super-admin/auth';
import { getSupabaseAdminClient, getSupabaseAuthClient } from '@/lib/supabase/admin';
import { recordAuthEvent } from '@/lib/super-admin/audit';

const schema = z.object({
  email: z.string().email(),
});

function getSiteUrl(req: Request): string {
  return (
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    new URL(req.url).origin
  ).replace(/\/$/, '');
}

interface UserProfileRow {
  id: string;
  user_type: string;
  active: boolean;
}

export async function POST(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const genericResponse = NextResponse.json({
    ok: true,
    message:
      'If this address belongs to a Super Admin account, a secure password reset link has been sent.',
  });

  if (!isSuperAdminAuthConfigured()) {
    return NextResponse.json(
      { error: 'Password recovery is not configured on this server.' },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
    }

    const email = parsed.data.email.trim().toLowerCase();

    if (!checkAuthRateLimit(`super-admin-forgot:${ip}:${email}`, 5, 60_000)) {
      return NextResponse.json(
        { error: 'Too many reset requests. Please wait a minute and try again.' },
        { status: 429 }
      );
    }

    const admin = getSupabaseAdminClient();
    const { data: profileData } = await admin
      .from('users')
      .select('id, user_type, active')
      .eq('email', email)
      .maybeSingle();
    const profile = profileData as UserProfileRow | null;

    // Only active Super Admin accounts get a recovery link from this portal.
    // The response stays identical for other addresses to avoid enumeration.
    if (profile && profile.user_type === 'SuperAdmin' && profile.active) {
      const authClient = getSupabaseAuthClient();
      const { error } = await authClient.auth.resetPasswordForEmail(email, {
        redirectTo: `${getSiteUrl(req)}/super-admin/reset-password`,
      });

      if (error) {
        console.error('[super-admin/forgot] reset email failed:', error.message);
      } else {
        await recordAuthEvent({
          eventType: 'PASSWORD_RESET_REQUESTED',
          targetUserId: profile.id,
          targetEmail: email,
          ip,
          userAgent: req.headers.get('user-agent'),
          metadata: { source: 'super_admin_portal' },
        });
      }
    }

    return genericResponse;
  } catch (error) {
    console.error(
      '[super-admin/forgot] unexpected error:',
      error instanceof Error ? error.message : 'unknown error'
    );
    return NextResponse.json({ error: 'Could not process the request.' }, { status: 500 });
  }
}
