import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  checkRateLimit,
  getCookieOptions,
  readUsers,
  revokeRefreshToken,
  rotateRefreshSession,
  verifyJwt,
} from '@/lib/auth';

export async function GET(req: Request) {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(ACCESS_COOKIE)?.value;
  const payload = verifyJwt(accessToken);

  if (payload) {
    const user = readUsers().find((u) => u.id === payload.sub && u.active);
    if (user) {
      return NextResponse.json({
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
    }
  }

  // Access token missing or expired -> attempt refresh-token rotation
  const ip = req.headers.get('x-forwarded-for') || 'local';
  if (!checkRateLimit(`refresh:${ip}`, 30, 60_000)) {
    return NextResponse.json({ error: 'Rate limit exceeded.' }, { status: 429 });
  }

  const refreshToken = cookieStore.get(REFRESH_COOKIE)?.value;
  if (!refreshToken) {
    return NextResponse.json({ user: null }, { status: 200 });
  }

  const rotated = rotateRefreshSession(refreshToken);
  if (!rotated) {
    const res = NextResponse.json({ user: null, error: 'Session expired.' }, { status: 200 });
    res.cookies.delete(ACCESS_COOKIE);
    res.cookies.delete(REFRESH_COOKIE);
    return res;
  }

  const res = NextResponse.json({
    user: {
      id: rotated.user.id,
      name: rotated.user.name,
      email: rotated.user.email,
      phone: rotated.user.phone,
      role: rotated.user.role,
      wing: rotated.user.wing,
      flatNumber: rotated.user.flatNumber,
    },
  });

  res.cookies.set(ACCESS_COOKIE, rotated.accessToken, getCookieOptions(true, 15 * 60));
  res.cookies.set(
    REFRESH_COOKIE,
    rotated.newRefreshToken,
    getCookieOptions(rotated.rememberMe, rotated.ttlSec)
  );
  return res;
}

export async function DELETE() {
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get(REFRESH_COOKIE)?.value;
  revokeRefreshToken(refreshToken);

  const res = NextResponse.json({ ok: true });
  res.cookies.delete(ACCESS_COOKIE);
  res.cookies.delete(REFRESH_COOKIE);
  return res;
}
