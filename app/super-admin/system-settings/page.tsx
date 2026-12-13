import { redirect } from 'next/navigation';
import { getSuperAdminSession } from '@/lib/super-admin/auth';
import { SystemSettingsClient } from './SystemSettingsClient';

export const instant = false;

export default async function SystemSettingsPage() {
  const session = await getSuperAdminSession();
  if (!session) redirect('/super-admin/login');
  return <SystemSettingsClient />;
}
