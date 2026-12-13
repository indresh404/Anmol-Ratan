import { redirect } from 'next/navigation';
import { getSuperAdminSession } from '@/lib/super-admin/auth';
import { AuditLogsClient } from './AuditLogsClient';

export const instant = false;

export default async function AuditLogsPage() {
  const session = await getSuperAdminSession();
  if (!session) redirect('/super-admin/login');
  return <AuditLogsClient />;
}
