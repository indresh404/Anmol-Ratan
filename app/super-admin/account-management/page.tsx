import { redirect } from 'next/navigation';
import { getSuperAdminSession } from '@/lib/super-admin/auth';
import { AccountManagementClient } from './AccountManagementClient';

export const instant = false;

export default async function AccountManagementPage() {
  const session = await getSuperAdminSession();
  if (!session) redirect('/super-admin/login');
  return <AccountManagementClient />;
}
