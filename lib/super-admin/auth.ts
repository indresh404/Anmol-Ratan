import { cache } from 'react';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerAuthClient } from '@/lib/supabase/ssr';
import { connection } from 'next/server';

export type AssuranceLevel = 'aal1' | 'aal2' | null;

export interface SuperAdminSession {
  userId: string;
  name: string;
  email: string;
  role: 'SUPER_ADMIN';
  aal: 'aal2';
  issuedAt: number | null;
  expiresAt: number | null;
}

export interface SuperAdminAuthState {
  userId: string;
  email: string;
  name: string;
  role: 'SuperAdmin' | 'Admin' | 'Resident' | null;
  active: boolean;
  isSuperAdmin: boolean;
  currentLevel: AssuranceLevel;
  nextLevel: AssuranceLevel;
  hasVerifiedTotp: boolean;
  verifiedTotpFactorId: string | null;
  issuedAt: number | null;
  expiresAt: number | null;
}

interface UserProfileRow {
  user_id: string;
  email: string | null;
  name: string | null;
  type: 'super_admin' | 'admin' | 'resident' | null;
  status: 'active' | 'inactive' | null;
}

/**
 * Reads the Supabase SSR session from cookies, validates the auth user with
 * Supabase, then reads the trusted role/active state from public.users using
 * the server-only service-role client.
 *
 * Never trusts user_metadata, app_metadata supplied by the browser, email
 * input, localStorage or frontend state for authorization.
 */
export const getSuperAdminAuthState = cache(async (): Promise<SuperAdminAuthState | null> => {
  await connection();
  try {
    const supabase = await createSupabaseServerAuthClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) return null;

    const {
      data: { session },
    } = await supabase.auth.getSession();

    const [{ data: aalData }, { data: factorsData }] = await Promise.all([
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      supabase.auth.mfa.listFactors(),
    ]);

    const admin = getSupabaseAdminClient();
    const { data: profileData, error: profileError } = await admin
      .from('users')
      .select('user_id, email, name, type, status')
      .eq('user_id', user.id)
      .maybeSingle();

    if (profileError) {
      console.error('[super-admin/auth] profile lookup failed:', profileError.message);
      return null;
    }

    const profile = profileData as UserProfileRow | null;
    const verifiedTotpFactorId = factorsData?.totp?.[0]?.id ?? null;
    const authEmail = (user.email || '').toLowerCase();
    const role =
      profile?.type === 'super_admin'
        ? 'SuperAdmin'
        : profile?.type === 'admin'
          ? 'Admin'
          : profile?.type === 'resident'
            ? 'Resident'
            : null;
    const active = profile?.status === 'active';

    return {
      userId: user.id,
      email: (profile?.email || authEmail).toLowerCase(),
      name: profile?.name || authEmail || 'Super Admin',
      role,
      active,
      isSuperAdmin: profile?.type === 'super_admin' && active,
      currentLevel: (aalData?.currentLevel as AssuranceLevel) ?? null,
      nextLevel: (aalData?.nextLevel as AssuranceLevel) ?? null,
      hasVerifiedTotp: Boolean(verifiedTotpFactorId),
      verifiedTotpFactorId,
      issuedAt: session?.expires_at ? session.expires_at - 3600 : null,
      expiresAt: session?.expires_at ?? null,
    };
  } catch (error) {
    console.error(
      '[super-admin/auth] session verification failed:',
      error instanceof Error ? error.message : 'unknown error'
    );
    return null;
  }
});

/**
 * Full Super Admin session: valid Supabase auth user + active SuperAdmin role
 * in public.users + MFA assurance level aal2 (TOTP verified).
 */
export async function getSuperAdminSession(): Promise<SuperAdminSession | null> {
  const state = await getSuperAdminAuthState();
  if (!state) return null;
  if (!state.isSuperAdmin) return null;
  if (state.currentLevel !== 'aal2') return null;

  return {
    userId: state.userId,
    name: state.name,
    email: state.email,
    role: 'SUPER_ADMIN',
    aal: 'aal2',
    issuedAt: state.issuedAt,
    expiresAt: state.expiresAt,
  };
}

export async function requireSuperAdminSession(): Promise<SuperAdminSession> {
  const session = await getSuperAdminSession();
  if (!session) {
    throw new Error('UNAUTHORIZED');
  }
  return session;
}

export function isSuperAdminAuthConfigured(): boolean {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  return Boolean(url && secret);
}

// ---------------------------------------------------------------------------
// In-process rate limiter for authentication endpoints. Supabase also applies
// its own OTP/email rate limits. For multi-instance deployments, replace this
// with a shared store (for example Redis/Upstash).
// ---------------------------------------------------------------------------
const rateLimitBuckets = new Map<string, number[]>();

export function checkAuthRateLimit(key: string, maxRequests = 10, windowMs = 60_000): boolean {
  const now = Date.now();
  const timestamps = (rateLimitBuckets.get(key) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxRequests) {
    rateLimitBuckets.set(key, timestamps);
    return false;
  }
  timestamps.push(now);
  rateLimitBuckets.set(key, timestamps);
  return true;
}
