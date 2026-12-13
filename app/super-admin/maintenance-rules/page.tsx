import { redirect } from 'next/navigation';
import { getSuperAdminSession } from '@/lib/super-admin/auth';
import { MaintenanceRulesClient } from './MaintenanceRulesClient';

export const instant = false;

export default async function MaintenanceRulesPage() {
  const session = await getSuperAdminSession();
  if (!session) redirect('/super-admin/login');
  return <MaintenanceRulesClient />;
}
