import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { cookies } from 'next/headers';

export type UserRole = 'RESIDENT' | 'ADMIN' | 'SUPER_ADMIN';

export interface AuthUser {
  id: string;
  email: string;
  phone?: string;
  name: string;
  role: UserRole;
  wing?: 'A' | 'B' | 'C';
  flatNumber?: string;
  passwordHash: string;
  active: boolean;
  createdAt: string;
}

export interface JwtPayload {
  sub: string;
  role: UserRole;
  name: string;
  email: string;
  wing?: 'A' | 'B' | 'C';
  flatNumber?: string;
  iat: number;
  exp: number;
}

export interface RefreshSessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  rememberMe: boolean;
  expiresAt: number;
  revoked: boolean;
  createdAt: number;
  userAgent?: string;
}

export const ACCESS_COOKIE = 'ar_access_token';
export const REFRESH_COOKIE = 'ar_refresh_token';
const ACCESS_TTL_SEC = 15 * 60; // 15 minutes
const REFRESH_REMEMBER_SEC = 30 * 24 * 60 * 60; // 30 days
const REFRESH_SHORT_SEC = 12 * 60 * 60; // 12 hours

const DATA_DIR = path.join(process.cwd(), '.data');
const USERS_FILE = path.join(DATA_DIR, 'auth-users.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'auth-sessions.json');

function getJwtSecret(): string {
  return process.env.JWT_SECRET || process.env.SUPER_ADMIN_SESSION_SECRET || 'dev-jwt-secret-change-in-production';
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

// ---------------------------------------------------------------------------
// Password Hashing (scrypt + timingSafeEqual)
// ---------------------------------------------------------------------------
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, key] = storedHash.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

// ---------------------------------------------------------------------------
// User Store
// ---------------------------------------------------------------------------
export function readUsers(): AuthUser[] {
  ensureDataDir();
  if (!fs.existsSync(USERS_FILE)) {
    const seed: AuthUser[] = [
      {
        id: 'usr_super_admin',
        email: process.env.SUPER_ADMIN_EMAIL || 'superadmin@anmolratan.local',
        name: 'Super Admin',
        role: 'SUPER_ADMIN',
        passwordHash: hashPassword(process.env.SUPER_ADMIN_PASSWORD || 'SuperAdmin@123'),
        active: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'usr_admin_1',
        email: 'admin@anmolratan.local',
        name: 'Society Admin',
        role: 'ADMIN',
        passwordHash: hashPassword('Admin@123'),
        active: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'usr_resident_1',
        email: 'resident@anmolratan.local',
        phone: '9876543210',
        name: 'Aarav Patel',
        role: 'RESIDENT',
        wing: 'A',
        flatNumber: '101',
        passwordHash: hashPassword('Resident@123'),
        active: true,
        createdAt: new Date().toISOString(),
      },
    ];
    fs.writeFileSync(USERS_FILE, JSON.stringify(seed, null, 2));
    return seed;
  }
  return JSON.parse(fs.readFileSync(USERS_FILE, 'utf-8')) as AuthUser[];
}

export function writeUsers(users: AuthUser[]) {
  ensureDataDir();
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
}

export function findUserByIdentifier(identifier: string): AuthUser | undefined {
  const norm = identifier.trim().toLowerCase();
  return readUsers().find(
    (u) => u.email.toLowerCase() === norm || (u.phone && u.phone.toLowerCase() === norm)
  );
}

// ---------------------------------------------------------------------------
// Refresh Session Store
// ---------------------------------------------------------------------------
export function readSessions(): RefreshSessionRecord[] {
  ensureDataDir();
  if (!fs.existsSync(SESSIONS_FILE)) {
    fs.writeFileSync(SESSIONS_FILE, '[]');
    return [];
  }
  return JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf-8')) as RefreshSessionRecord[];
}

export function writeSessions(sessions: RefreshSessionRecord[]) {
  ensureDataDir();
  fs.writeFileSync(SESSIONS_FILE, JSON.stringify(sessions, null, 2));
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// ---------------------------------------------------------------------------
// JWT (HS256)
// ---------------------------------------------------------------------------
export function signJwt(user: AuthUser): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const payloadObj: JwtPayload = {
    sub: user.id,
    role: user.role,
    name: user.name,
    email: user.email,
    wing: user.wing,
    flatNumber: user.flatNumber,
    iat: now,
    exp: now + ACCESS_TTL_SEC,
  };
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getJwtSecret())
    .update(`${header}.${payload}`)
    .digest('base64url');
  return `${header}.${payload}.${sig}`;
}

export function verifyJwt(token: string | undefined): JwtPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getJwtSecret())
    .update(`${header}.${payload}`)
    .digest('base64url');
  if (sig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) return null;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as JwtPayload;
    if (decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Session Creation, Rotation & Revocation
// ---------------------------------------------------------------------------
export function createRefreshSession(
  userId: string,
  rememberMe: boolean,
  userAgent?: string
): { rawToken: string; ttlSec: number } {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const ttlSec = rememberMe ? REFRESH_REMEMBER_SEC : REFRESH_SHORT_SEC;
  const sessions = readSessions();
  sessions.push({
    id: crypto.randomUUID(),
    userId,
    tokenHash: hashToken(rawToken),
    rememberMe,
    expiresAt: Date.now() + ttlSec * 1000,
    revoked: false,
    createdAt: Date.now(),
    userAgent,
  });
  writeSessions(sessions);
  return { rawToken, ttlSec };
}

export function rotateRefreshSession(rawToken: string): {
  user: AuthUser;
  accessToken: string;
  newRefreshToken: string;
  rememberMe: boolean;
  ttlSec: number;
} | null {
  const tokenHash = hashToken(rawToken);
  const sessions = readSessions();
  const idx = sessions.findIndex((s) => s.tokenHash === tokenHash);
  if (idx === -1) return null;

  const existing = sessions[idx];
  // Reuse detection: if already revoked, revoke ALL sessions for this user
  if (existing.revoked) {
    writeSessions(
      sessions.map((s) => (s.userId === existing.userId ? { ...s, revoked: true } : s))
    );
    return null;
  }

  if (Date.now() > existing.expiresAt) {
    sessions[idx].revoked = true;
    writeSessions(sessions);
    return null;
  }

  const user = readUsers().find((u) => u.id === existing.userId && u.active);
  if (!user) return null;

  // Revoke old refresh token
  sessions[idx].revoked = true;
  const newRawToken = crypto.randomBytes(32).toString('base64url');
  const ttlSec = existing.rememberMe ? REFRESH_REMEMBER_SEC : REFRESH_SHORT_SEC;
  sessions.push({
    id: crypto.randomUUID(),
    userId: user.id,
    tokenHash: hashToken(newRawToken),
    rememberMe: existing.rememberMe,
    expiresAt: Date.now() + ttlSec * 1000,
    revoked: false,
    createdAt: Date.now(),
    userAgent: existing.userAgent,
  });
  writeSessions(sessions);

  return {
    user,
    accessToken: signJwt(user),
    newRefreshToken: newRawToken,
    rememberMe: existing.rememberMe,
    ttlSec,
  };
}

export function revokeRefreshToken(rawToken: string | undefined) {
  if (!rawToken) return;
  const tokenHash = hashToken(rawToken);
  const sessions = readSessions();
  let changed = false;
  for (const s of sessions) {
    if (s.tokenHash === tokenHash && !s.revoked) {
      s.revoked = true;
      changed = true;
    }
  }
  if (changed) writeSessions(sessions);
}

export function revokeUserSessions(userId: string) {
  const sessions = readSessions();
  writeSessions(sessions.map((s) => (s.userId === userId ? { ...s, revoked: true } : s)));
}

// ---------------------------------------------------------------------------
// Rate Limiter (Sliding Window)
// ---------------------------------------------------------------------------
const rateLimitMap = new Map<string, number[]>();

export function checkRateLimit(key: string, maxRequests = 15, windowMs = 60_000): boolean {
  const now = Date.now();
  const timestamps = (rateLimitMap.get(key) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxRequests) return false;
  timestamps.push(now);
  rateLimitMap.set(key, timestamps);
  return true;
}

// ---------------------------------------------------------------------------
// Server-Side RBAC Helper
// ---------------------------------------------------------------------------
export async function requireAuth(allowedRoles?: UserRole[]): Promise<JwtPayload> {
  const cookieStore = await cookies();
  const access = verifyJwt(cookieStore.get(ACCESS_COOKIE)?.value);
  if (!access) {
    throw new Error('UNAUTHORIZED');
  }
  if (allowedRoles && !allowedRoles.includes(access.role)) {
    throw new Error('FORBIDDEN');
  }
  return access;
}

export function getCookieOptions(rememberMe: boolean, ttlSec: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    ...(rememberMe ? { maxAge: ttlSec } : {}),
  };
}
