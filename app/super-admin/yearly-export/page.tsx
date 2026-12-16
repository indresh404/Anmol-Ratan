import { redirect } from 'next/navigation';
import { getSuperAdminSession } from '@/lib/super-admin/auth';
import { YearlyExportClient } from './YearlyExportClient';

export const instant = false;

export default async function YearlyExportPage() {
  const session = await getSuperAdminSession();
  if (!session) redirect('/super-admin/login');
  return <YearlyExportClient />;
}
