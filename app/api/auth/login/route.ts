import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  checkRateLimit,
  createRefreshSession,
  findUserByIdentifier,
  getCookieOptions,
  signJwt,
  verifyPassword,
} from '@/lib/auth';

const loginSchema = z.object({
  identifier: z.string().min(3),
  password: z.string().min(6),
  rememberMe: z.boolean().optional().default(false),
});

export async function POST(req: Request) {
  try {
    const ip = req.headers.get('x-forwarded-for') || 'local';
    if (!checkRateLimit(`login:${ip}`, 15, 60_000)) {
      return NextResponse.json(
        { error: 'Too many login attempts. Please try again in a minute.' },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please enter a valid email/phone and password.' },
        { status: 400 }
      );
    }

    const { identifier, password, rememberMe } = parsed.data;
    const user = findUserByIdentifier(identifier);
    if (!user || !user.active || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json(
        { error: 'Invalid credentials.' },
        { status: 401 }
      );
    }

    const accessToken = signJwt(user);
    const { rawToken: refreshToken, ttlSec } = createRefreshSession(
      user.id,
      rememberMe,
      req.headers.get('user-agent') || undefined
    );

    const res = NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        wing: user.wing,
        flatNumber: user.flatNumber,
      },
    });

    res.cookies.set(ACCESS_COOKIE, accessToken, getCookieOptions(true, 15 * 60));
    res.cookies.set(REFRESH_COOKIE, refreshToken, getCookieOptions(rememberMe, ttlSec));
    return res;
  } catch {
    return NextResponse.json({ error: 'Authentication failed.' }, { status: 500 });
  }
}
