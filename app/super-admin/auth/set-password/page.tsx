import { redirect } from 'next/navigation';
import { getSuperAdminAuthState } from '@/lib/super-admin/auth';
import { getPendingSuperAdmin } from '@/lib/super-admin/accounts';
import { SetPasswordClient } from './SetPasswordClient';

export const instant = false;

export default async function SuperAdminSetPasswordPage() {
  const state = await getSuperAdminAuthState();

  if (!state || state.role !== 'SuperAdmin') {
    redirect('/super-admin/login');
  }

  // Only an inactive SuperAdmin who just verified the email OTP can set the
  // initial password. Active accounts go straight to password + MFA.
  if (state.active) {
    if (state.currentLevel === 'aal2') redirect('/super-admin/dashboard');
    if (state.hasVerifiedTotp) redirect('/super-admin/auth/verify-mfa');
    redirect('/super-admin/auth/setup-mfa');
  }

  const pending = await getPendingSuperAdmin(state.email);
  if (!pending || pending.profile.id !== state.userId) {
    redirect('/super-admin/login');
  }

  return <SetPasswordClient email={state.email} />;
}
