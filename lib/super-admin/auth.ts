import crypto from 'crypto';
import { cookies } from 'next/headers';
import { connection } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

export interface SuperAdminSession {
  userId: string;
  name: string;
  email: string;
  role: 'SUPER_ADMIN';
  issuedAt: number;
  expiresAt: number;
}

/**
 * The cookie only stores an opaque, HMAC-signed session id (the Supabase user
 * id). It never stores a role, password or Supabase token. Every request
 * re-reads the trusted role from public.user_roles via the service-role client
 * and verifies the account is still active.
 */
const COOKIE_NAME = 'sa_session';
const DEFAULT_TTL_HOURS = 8;

interface SessionClaims {
  sub: string;
  iat: number;
  exp: number;
  v: 2;
}

interface UserProfileRow {
  name?: string | null;
  full_name?: string | null;
  email?: string | null;
  user_type?: string | null;
  active?: boolean | null;
  status?: string | null;
}

function getSecret(): string {
  const secret = process.env.SUPER_ADMIN_SESSION_SECRET || process.env.JWT_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'SUPER_ADMIN_SESSION_SECRET is not configured. Refusing to issue Super Admin sessions.'
    );
  }
  // Development-only fallback so `next dev` works without extra setup.
  return 'dev-only-anmol-ratan-super-admin-session-secret';
}

function getTtlSeconds(): number {
  const hours = Number(process.env.SUPER_ADMIN_SESSION_TTL_HOURS || DEFAULT_TTL_HOURS);
  if (!Number.isFinite(hours) || hours <= 0) return DEFAULT_TTL_HOURS * 60 * 60;
  return Math.min(hours, 24) * 60 * 60;
}

function signPayload(payloadB64: string): string {
  return crypto.createHmac('sha256', getSecret()).update(payloadB64).digest('base64url');
}

export function createSessionToken(userId: string): { token: string; maxAgeSeconds: number } {
  const now = Date.now();
  const maxAgeSeconds = getTtlSeconds();
  const claims: SessionClaims = {
    sub: userId,
    iat: now,
    exp: now + maxAgeSeconds * 1000,
    v: 2,
  };
  const payloadB64 = Buffer.from(JSON.stringify(claims), 'utf-8').toString('base64url');
  return { token: `${payloadB64}.${signPayload(payloadB64)}`, maxAgeSeconds };
}

function verifySessionToken(token: string | undefined): SessionClaims | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  let expectedSig: string;
  try {
    expectedSig = signPayload(payloadB64);
  } catch {
    return null;
  }
  if (sig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as SessionClaims;
    if (parsed.v !== 2) return null;
    if (!parsed.sub || typeof parsed.sub !== 'string') return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getSuperAdminCookieName(): string {
  return COOKIE_NAME;
}

export function getSuperAdminCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: maxAgeSeconds,
  };
}

/**
 * Returns the verified Super Admin session or null.
 *
 * A valid cookie is only the first half of the check; the trusted role and
 * active state are always re-read from the database. A deactivated or
 * demoted account therefore loses access immediately, even with a cookie.
 */
export async function getSuperAdminSession(): Promise<SuperAdminSession | null> {
  await connection();
  const cookieStore = await cookies();
  const claims = verifySessionToken(cookieStore.get(COOKIE_NAME)?.value);
  if (!claims) return null;

  try {
    const admin = getSupabaseAdminClient();

    const { data: profileData } = await admin
      .from('users')
      .select('name, full_name, email, user_type, active, status')
      .eq('id', claims.sub)
      .maybeSingle();

    const profile = profileData as UserProfileRow | null;
    if (!profile) return null;

    // Trusted role comes from the database, never from a cookie or the client.
    if (profile.user_type !== 'SuperAdmin') return null;

    const isActive =
      typeof profile.active === 'boolean' ? profile.active : profile.status === 'ACTIVE';
    if (!isActive) return null;

    const email = (profile.email || '').toLowerCase();
    const name = profile.full_name || profile.name || email || 'Super Admin';

    return {
      userId: claims.sub,
      name,
      email,
      role: 'SUPER_ADMIN',
      issuedAt: claims.iat,
      expiresAt: claims.exp,
    };
  } catch (error) {
    console.error(
      '[super-admin/auth] session verification failed:',
      error instanceof Error ? error.message : 'unknown error'
    );
    return null;
  }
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
// Simple in-process rate limiter for authentication endpoints.
// For multi-instance deployments put this in Redis/Upstash instead.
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
