import { redirect } from 'next/navigation';
import { getSuperAdminSession } from '@/lib/super-admin/auth';
import { PaymentsClient } from './PaymentsClient';

export const instant = false;

export default async function SuperAdminPaymentsPage() {
  const session = await getSuperAdminSession();
  if (!session) redirect('/super-admin/login');
  return <PaymentsClient />;
}
