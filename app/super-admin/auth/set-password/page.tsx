import { redirect } from 'next/navigation';
import { getSuperAdminAuthState } from '@/lib/super-admin/auth';
import { verifyPendingInvitationForUser } from '@/lib/super-admin/invitations';
import { SetPasswordClient } from './SetPasswordClient';

export const instant = false;

export default async function SuperAdminSetPasswordPage() {
  const state = await getSuperAdminAuthState();

  if (!state || !state.isSuperAdmin) {
    redirect('/super-admin/login');
  }

  if (state.currentLevel === 'aal2') {
    redirect('/super-admin/dashboard');
  }

  // Only a pending invitation bound to this OTP-verified auth user can set
  // the initial password. No client-side flag is trusted.
  const pending = await verifyPendingInvitationForUser(state.userId, state.email);
  if (!pending) {
    if (state.hasVerifiedTotp) redirect('/super-admin/auth/verify-mfa');
    redirect('/super-admin/auth/setup-mfa');
  }

  return <SetPasswordClient email={state.email} />;
}
