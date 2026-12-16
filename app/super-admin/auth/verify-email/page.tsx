import { redirect } from 'next/navigation';
import { isPendingSuperAdminEmail } from '@/lib/super-admin/accounts';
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
