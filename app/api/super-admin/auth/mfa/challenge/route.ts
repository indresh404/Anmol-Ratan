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
  factorId: z.string().min(1).optional(),
});

/**
 * Creates a Supabase MFA challenge for a TOTP factor owned by the signed-in
 * active Super Admin. If factorId is omitted, the verified TOTP factor is used.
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
    if (!checkAuthRateLimit(`sa-mfa-challenge:user:${state.userId}`, 20, 10 * 60_000)) {
      return NextResponse.json(
        { error: 'Too many verification attempts. Please wait and try again.' },
        { status: 429 }
      );
    }

    let body: unknown = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid MFA request.' }, { status: 400 });
    }

    const supabase = await createSupabaseServerAuthClient();
    const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors();
    if (factorsError) {
      return NextResponse.json({ error: 'Could not load MFA factors.' }, { status: 400 });
    }

    const totpFactors = (factors?.all ?? []).filter((factor) => factor.factor_type === 'totp');
    const requestedId = parsed.data.factorId;

    let factor: (typeof totpFactors)[number] | undefined;
    if (requestedId) {
      factor = totpFactors.find((item) => item.id === requestedId);
    } else if (state.verifiedTotpFactorId) {
      factor = totpFactors.find((item) => item.id === state.verifiedTotpFactorId);
    }

    if (!factor) {
      return NextResponse.json(
        { error: 'No matching authenticator factor was found for this account.' },
        { status: 400 }
      );
    }

    const { data, error } = await supabase.auth.mfa.challenge({ factorId: factor.id });
    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || 'Could not create an MFA challenge.' },
        { status: 400 }
      );
    }

    await recordAuthEvent({
      eventType: 'MFA_CHALLENGE_CREATED',
      actorId: state.userId,
      actorEmail: state.email,
      targetUserId: state.userId,
      targetEmail: state.email,
      ip,
      userAgent,
      metadata: { factorId: factor.id, factorStatus: factor.status },
    });

    return NextResponse.json({
      factorId: factor.id,
      challengeId: data.id,
      expiresAt: data.expires_at,
    });
  } catch (error) {
    console.error(
      '[super-admin/mfa/challenge] error:',
      error instanceof Error ? error.message : 'unknown error'
    );
    return NextResponse.json({ error: 'Could not create an MFA challenge.' }, { status: 500 });
  }
}
