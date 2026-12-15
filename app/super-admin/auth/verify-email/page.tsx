import { redirect } from 'next/navigation';
import { isPendingSuperAdminEmail } from '@/lib/super-admin/email-otp';
import { VerifyEmailClient } from './VerifyEmailClient';

export const instant = false;

export default async function SuperAdminVerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  const params = await searchParams;
  const email = (params.email || '').trim().toLowerCase();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    redirect('/super-admin/login');
  }

  // Only a live pending invitation bound to a matching auth user may see the
  // OTP form. Any other email is sent back to login and never receives a code.
  let eligible = false;
  try {
    eligible = await isPendingSuperAdminEmail(email);
  } catch {
    eligible = false;
  }

  if (!eligible) {
    redirect('/super-admin/login?denied=1');
  }

  return <VerifyEmailClient email={email} />;
}
