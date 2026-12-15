import { NextResponse } from 'next/server';
import { checkAuthRateLimit, isSuperAdminAuthConfigured, getSuperAdminAuthState } from '@/lib/super-admin/auth';
import { createSupabaseServerAuthClient } from '@/lib/supabase/ssr';
import { getRequestMeta, recordAuthEvent } from '@/lib/super-admin/audit';

/**
 * Starts TOTP enrollment for an authenticated active Super Admin who has not
 * enrolled an authenticator yet. Supabase generates and stores the factor;
 * the app only relays the one-time QR/secret for the user to scan.
 */
export async function POST(req: Request) {
  if (!isSuperAdminAuthConfigured()) {
    return NextResponse.json({ error: 'Authentication is not configured.' }, { status: 503 });
  }

  const { ip, userAgent } = getRequestMeta(req);

  try {
    const state = await getSuperAdminAuthState();
    if (!state) {
      return NextResponse.json({ error: 'You are not signed in.' }, { status: 401 });
    }
    if (!state.isSuperAdmin) {
      return NextResponse.json({ error: 'Super Admin access is required.' }, { status: 403 });
    }
    if (state.currentLevel === 'aal2') {
      return NextResponse.json({ error: 'MFA is already verified for this session.' }, { status: 409 });
    }
    if (state.hasVerifiedTotp) {
      return NextResponse.json(
        { error: 'An authenticator is already enrolled. Verify it instead.' },
        { status: 409 }
      );
    }
    if (!checkAuthRateLimit(`sa-mfa-enroll:user:${state.userId}`, 10, 10 * 60_000)) {
      return NextResponse.json(
        { error: 'Too many MFA setup attempts. Please wait and try again.' },
        { status: 429 }
      );
    }

    const supabase = await createSupabaseServerAuthClient();

    // Remove abandoned unverified TOTP enrollments before starting a new one.
    const { data: factors } = await supabase.auth.mfa.listFactors();
    const stale = (factors?.all ?? []).filter(
      (factor) => factor.factor_type === 'totp' && factor.status === 'unverified'
    );
    for (const factor of stale) {
      await supabase.auth.mfa.unenroll({ factorId: factor.id }).catch(() => null);
    }

    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'Anmol Ratan Super Admin',
    });

    if (error || !data || !('totp' in data) || !data.totp) {
      const message = error?.message || 'Could not start authenticator setup.';
      return NextResponse.json({ error: message }, { status: 400 });
    }

    await recordAuthEvent({
      eventType: 'MFA_ENROLL_STARTED',
      actorId: state.userId,
      actorEmail: state.email,
      targetUserId: state.userId,
      targetEmail: state.email,
      ip,
      userAgent,
      metadata: { factorType: 'totp', factorId: data.id },
    });

    return NextResponse.json({
      factorId: data.id,
      qrCode: data.totp.qr_code,
      secret: data.totp.secret,
      uri: data.totp.uri,
      friendlyName: data.friendly_name ?? 'Anmol Ratan Super Admin',
    });
  } catch (error) {
    console.error(
      '[super-admin/mfa/enroll] error:',
      error instanceof Error ? error.message : 'unknown error'
    );
    return NextResponse.json({ error: 'Could not start authenticator setup.' }, { status: 500 });
  }
}
