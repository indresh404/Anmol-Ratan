import { redirect } from 'next/navigation';
import { getSuperAdminSession } from '@/lib/super-admin/auth';
import { FinancialControlsClient } from './FinancialControlsClient';

export const instant = false;

export default async function FinancialControlsPage() {
  const session = await getSuperAdminSession();
  if (!session) redirect('/super-admin/login');
  return <FinancialControlsClient />;
}
