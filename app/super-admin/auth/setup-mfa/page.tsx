import { redirect } from 'next/navigation';
import { getSuperAdminAuthState } from '@/lib/super-admin/auth';
import { SetupMfaClient } from './SetupMfaClient';

export const instant = false;

export default async function SuperAdminSetupMfaPage() {
  const state = await getSuperAdminAuthState();

  if (!state || !state.isSuperAdmin) {
    redirect('/super-admin/login');
  }
  if (state.currentLevel === 'aal2') {
    redirect('/super-admin/dashboard');
  }
  if (state.hasVerifiedTotp) {
    redirect('/super-admin/auth/verify-mfa');
  }

  return <SetupMfaClient email={state.email} />;
}
