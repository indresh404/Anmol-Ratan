import { NextResponse } from 'next/server';
import { getSuperAdminAuthState } from '@/lib/super-admin/auth';

/**
 * Returns the server-verified authentication state for the current cookie
 * session. Never exposes tokens, secrets or metadata.
 */
export async function GET() {
  const state = await getSuperAdminAuthState();

  if (!state || !state.isSuperAdmin) {
    return NextResponse.json(
      {
        authenticated: false,
        superAdmin: false,
        aal2: false,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return NextResponse.json(
    {
      authenticated: true,
      superAdmin: true,
      active: true,
      aal2: state.currentLevel === 'aal2',
      currentLevel: state.currentLevel,
      nextLevel: state.nextLevel,
      hasVerifiedTotp: state.hasVerifiedTotp,
      mfaRequired: state.nextLevel === 'aal2' && state.currentLevel !== 'aal2',
      user: {
        id: state.userId,
        email: state.email,
        name: state.name,
      },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
