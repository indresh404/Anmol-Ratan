import { redirect } from 'next/navigation';
import { getSuperAdminSession } from '@/lib/super-admin/auth';
import { BuildingSetupClient } from './BuildingSetupClient';

export const instant = false;

export default async function BuildingSetupPage() {
  const session = await getSuperAdminSession();
  if (!session) redirect('/super-admin/login');
  return <BuildingSetupClient />;
}
