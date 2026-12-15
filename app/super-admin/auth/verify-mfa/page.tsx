import { redirect } from 'next/navigation';
import { getSuperAdminAuthState } from '@/lib/super-admin/auth';
import { VerifyMfaClient } from './VerifyMfaClient';

export const instant = false;

export default async function SuperAdminVerifyMfaPage() {
  const state = await getSuperAdminAuthState();

  if (!state || !state.isSuperAdmin) {
    redirect('/super-admin/login');
  }
  if (state.currentLevel === 'aal2') {
    redirect('/super-admin/dashboard');
  }
  if (!state.hasVerifiedTotp) {
    redirect('/super-admin/auth/setup-mfa');
  }

  return <VerifyMfaClient email={state.email} />;
}
