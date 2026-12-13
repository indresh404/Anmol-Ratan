import { redirect } from 'next/navigation';
import { getSuperAdminSession } from '@/lib/super-admin/auth';
import { FlatManagementClient } from './FlatManagementClient';

export const instant = false;

export default async function FlatManagementPage() {
  const session = await getSuperAdminSession();
  if (!session) redirect('/super-admin/login');
  return <FlatManagementClient />;
}
