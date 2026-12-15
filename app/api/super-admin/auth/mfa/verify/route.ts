import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  checkAuthRateLimit,
  getSuperAdminAuthState,
  isSuperAdminAuthConfigured,
} from '@/lib/super-admin/auth';
import { createSupabaseServerAuthClient } from '@/lib/supabase/ssr';
import { getRequestMeta, recordAuthEvent } from '@/lib/super-admin/audit';

const schema = z.object({
  factorId: z.string().min(1),
  challengeId: z.string().min(1),
  code: z.string().trim().regex(/^[0-9]{6}$/, 'Enter the 6-digit authenticator code.'),
});

/**
 * Verifies a TOTP challenge with Supabase MFA. On success the SSR client
 * writes the aal2 session cookies; the server then re-checks assurance level.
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
      return NextResponse.json({ ok: true, next: '/super-admin' });
    }

    if (
      !checkAuthRateLimit(`sa-mfa-verify:ip:${ip || 'unknown'}`, 30, 5 * 60_000) ||
      !checkAuthRateLimit(`sa-mfa-verify:user:${state.userId}`, 8, 5 * 60_000)
    ) {
      return NextResponse.json(
        { error: 'Too many verification attempts. Please wait and try again.' },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid verification code.' },
        { status: 400 }
      );
    }

    const supabase = await createSupabaseServerAuthClient();

    const { data: factorsBefore } = await supabase.auth.mfa.listFactors();
    const factor = (factorsBefore?.all ?? []).find(
      (item) => item.id === parsed.data.factorId && item.factor_type === 'totp'
    );
    if (!factor) {
      await recordAuthEvent({
        eventType: 'MFA_FAILED',
        actorId: state.userId,
        actorEmail: state.email,
        targetUserId: state.userId,
        targetEmail: state.email,
        ip,
        userAgent,
        metadata: { reason: 'factor_not_found' },
      });
      return NextResponse.json({ error: 'Invalid or expired verification code.' }, { status: 400 });
    }

    const wasUnverified = factor.status === 'unverified';

    const { data, error } = await supabase.auth.mfa.verify({
      factorId: parsed.data.factorId,
      challengeId: parsed.data.challengeId,
      code: parsed.data.code,
    });

    if (error || !data || !data.user || data.user.id !== state.userId) {
      await recordAuthEvent({
        eventType: 'MFA_FAILED',
        actorId: state.userId,
        actorEmail: state.email,
        targetUserId: state.userId,
        targetEmail: state.email,
        ip,
        userAgent,
        metadata: { reason: 'invalid_code_or_challenge', factorId: parsed.data.factorId },
      });
      return NextResponse.json(
        { error: 'Invalid or expired verification code.' },
        { status: 401 }
      );
    }

    const {
      data: { user: verifiedUser },
    } = await supabase.auth.getUser();
    const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

    if (
      !verifiedUser ||
      verifiedUser.id !== state.userId ||
      aalData?.currentLevel !== 'aal2'
    ) {
      await recordAuthEvent({
        eventType: 'MFA_FAILED',
        actorId: state.userId,
        actorEmail: state.email,
        targetUserId: state.userId,
        targetEmail: state.email,
        ip,
        userAgent,
        metadata: { reason: 'aal2_not_reached' },
      });
      return NextResponse.json(
        { error: 'MFA verification did not reach the required assurance level.' },
        { status: 401 }
      );
    }

    if (wasUnverified) {
      await recordAuthEvent({
        eventType: 'MFA_ENROLLED',
        actorId: state.userId,
        actorEmail: state.email,
        targetUserId: state.userId,
        targetEmail: state.email,
        ip,
        userAgent,
        metadata: { factorType: 'totp', factorId: parsed.data.factorId },
      });
    }

    await recordAuthEvent({
      eventType: 'MFA_VERIFIED',
      actorId: state.userId,
      actorEmail: state.email,
      targetUserId: state.userId,
      targetEmail: state.email,
      ip,
      userAgent,
      metadata: { factorType: 'totp', factorId: parsed.data.factorId, aal: 'aal2' },
    });

    return NextResponse.json({ ok: true, next: '/super-admin' });
  } catch (error) {
    console.error(
      '[super-admin/mfa/verify] error:',
      error instanceof Error ? error.message : 'unknown error'
    );
    return NextResponse.json({ error: 'Could not verify the code. Please try again.' }, { status: 500 });
  }
}
