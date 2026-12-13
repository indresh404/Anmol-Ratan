import { redirect } from 'next/navigation';
import { getSuperAdminSession } from '@/lib/super-admin/auth';
import { InterestSettingsClient } from './InterestSettingsClient';

export const instant = false;

export default async function InterestSettingsPage() {
  const session = await getSuperAdminSession();
  if (!session) redirect('/super-admin/login');
  return <InterestSettingsClient />;
}
