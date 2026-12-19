import { redirect } from 'next/navigation';
import { getSuperAdminSession } from '@/lib/super-admin/auth';
import { DocumentManagementClient } from '@/components/documents/DocumentManagementClient';

export const instant = false;

export default async function SuperAdminDocumentsPage() {
  const session = await getSuperAdminSession();
  if (!session) {
    redirect('/super-admin/login');
  }
  return <DocumentManagementClient canManage />;
}
