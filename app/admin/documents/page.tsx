import { redirect } from 'next/navigation';
import { getAdminSession } from '@/lib/admin/auth';
import { DocumentManagementClient } from '@/components/documents/DocumentManagementClient';

export const instant = false;

export default async function AdminDocumentsPage() {
  const session = await getAdminSession();
  if (!session) {
    redirect('/admin/login');
  }
  return <DocumentManagementClient canManage={false} />;
}
