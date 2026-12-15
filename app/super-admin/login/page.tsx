import { redirect } from 'next/navigation';
import { getSuperAdminAuthState } from '@/lib/super-admin/auth';
import { LoginClient } from './LoginClient';

export const instant = false;

export default async function SuperAdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ setup?: string; activated?: string; denied?: string }>;
}) {
  const state = await getSuperAdminAuthState();

  if (state?.isSuperAdmin) {
    if (state.currentLevel === 'aal2') redirect('/super-admin/dashboard');
    if (state.hasVerifiedTotp) redirect('/super-admin/auth/verify-mfa');
    redirect('/super-admin/auth/setup-mfa');
  }

  const params = await searchParams;
  const notice =
    params.setup === 'complete'
      ? 'Password set successfully. Sign in with your email and password, then enroll your authenticator app.'
      : params.activated === '1'
        ? 'Account activated. Sign in with your email and password.'
        : '';

  const initialError =
    params.denied === '1'
      ? 'This email is not authorized for Super Admin access. Only invited Super Admin emails can sign in.'
      : '';

  return <LoginClient initialNotice={notice} initialError={initialError} />;
}
