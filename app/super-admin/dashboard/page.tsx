import { redirect } from 'next/navigation';
import { getSuperAdminSession } from '@/lib/super-admin/auth';
import { DashboardClient } from './DashboardClient';

export const instant = false;

export default async function SuperAdminDashboardPage() {
  const session = await getSuperAdminSession();
  if (!session) {
    redirect('/super-admin/login');
  }
  return <DashboardClient />;
}
