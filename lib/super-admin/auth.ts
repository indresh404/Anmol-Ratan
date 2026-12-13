import crypto from 'crypto';
import { cookies } from 'next/headers';
import { connection } from 'next/server';

export interface SuperAdminSession {
  userId: string;
  name: string;
  email: string;
  role: 'SUPER_ADMIN';
  issuedAt: number;
  expiresAt: number;
}

const COOKIE_NAME = 'sa_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours

function getSecret(): string {
  return process.env.SUPER_ADMIN_SESSION_SECRET || 'local-dev-super-admin-secret-change-in-prod';
}

function signPayload(payloadB64: string): string {
  return crypto.createHmac('sha256', getSecret()).update(payloadB64).digest('base64url');
}

export function createSessionToken(user: { userId: string; name: string; email: string }): string {
  const now = Date.now();
  const session: SuperAdminSession = {
    userId: user.userId,
    name: user.name,
    email: user.email,
    role: 'SUPER_ADMIN',
    issuedAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(session), 'utf-8').toString('base64url');
  const signature = signPayload(payloadB64);
  return `${payloadB64}.${signature}`;
}

export function verifySessionToken(token: string | undefined): SuperAdminSession | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expectedSig = signPayload(payloadB64);
  if (sig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as SuperAdminSession;
    if (parsed.role !== 'SUPER_ADMIN') return null;
    if (Date.now() > parsed.expiresAt) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getSuperAdminSession(): Promise<SuperAdminSession | null> {
  await connection();
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export async function requireSuperAdminSession(): Promise<SuperAdminSession> {
  const session = await getSuperAdminSession();
  if (!session) {
    throw new Error('UNAUTHORIZED');
  }
  return session;
}

export function getSuperAdminCookieName(): string {
  return COOKIE_NAME;
}

export function verifySuperAdminCredentials(email: string, password: string): { userId: string; name: string; email: string } | null {
  const expectedEmail = process.env.SUPER_ADMIN_EMAIL || 'superadmin@anmolratan.local';
  const expectedPassword = process.env.SUPER_ADMIN_PASSWORD || 'SuperAdmin@2026!';
  if (email.trim().toLowerCase() === expectedEmail.toLowerCase() && password === expectedPassword) {
    return {
      userId: 'SA-001',
      name: 'Rajesh Sharma (Super Admin)',
      email: expectedEmail,
    };
  }
  return null;
}
