import { redirect } from 'next/navigation';
import { getSuperAdminSession } from '@/lib/super-admin/auth';
import { PaymentConfigClient } from './PaymentConfigClient';

export const instant = false;

export default async function PaymentConfigurationPage() {
  const session = await getSuperAdminSession();
  if (!session) redirect('/super-admin/login');
  return <PaymentConfigClient />;
}
