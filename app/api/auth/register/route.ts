import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  checkRateLimit,
  createRefreshSession,
  findUserByIdentifier,
  getCookieOptions,
  hashPassword,
  readUsers,
  signJwt,
  writeUsers,
  type AuthUser,
} from '@/lib/auth';

const registerSchema = z.object({
  name: z.string().min(2).max(80),
  phone: z.string().min(8).max(20),
  email: z.string().email().optional(),
  password: z.string().min(6),
  wing: z.enum(['A', 'B', 'C']),
  flatNumber: z.string().min(1).max(10),
  rememberMe: z.boolean().optional().default(true),
});

export async function POST(req: Request) {
  try {
    const ip = req.headers.get('x-forwarded-for') || 'local';
    if (!checkRateLimit(`register:${ip}`, 10, 60_000)) {
      return NextResponse.json(
        { error: 'Too many registration attempts. Please try again later.' },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please fill in all required fields.' },
        { status: 400 }
      );
    }

    const { name, phone, email, password, wing, flatNumber, rememberMe } = parsed.data;
    const normalizedEmail = (email || `${phone.replace(/\D/g, '')}@resident.local`).toLowerCase();

    if (findUserByIdentifier(phone) || findUserByIdentifier(normalizedEmail)) {
      return NextResponse.json(
        { error: 'An account with this phone or email already exists.' },
        { status: 409 }
      );
    }

    const newUser: AuthUser = {
      id: `usr_${crypto.randomUUID()}`,
      name: name.trim(),
      phone: phone.trim(),
      email: normalizedEmail,
      role: 'RESIDENT',
      wing,
      flatNumber: flatNumber.trim().toUpperCase(),
      passwordHash: hashPassword(password),
      active: true,
      createdAt: new Date().toISOString(),
    };

    const users = readUsers();
    users.push(newUser);
    writeUsers(users);

    const accessToken = signJwt(newUser);
    const { rawToken: refreshToken, ttlSec } = createRefreshSession(
      newUser.id,
      rememberMe,
      req.headers.get('user-agent') || undefined
    );

    const res = NextResponse.json(
      {
        user: {
          id: newUser.id,
          name: newUser.name,
          email: newUser.email,
          phone: newUser.phone,
          role: newUser.role,
          wing: newUser.wing,
          flatNumber: newUser.flatNumber,
        },
      },
      { status: 201 }
    );

    res.cookies.set(ACCESS_COOKIE, accessToken, getCookieOptions(true, 15 * 60));
    res.cookies.set(REFRESH_COOKIE, refreshToken, getCookieOptions(rememberMe, ttlSec));
    return res;
  } catch {
    return NextResponse.json({ error: 'Registration failed.' }, { status: 500 });
  }
}
