import { ReactNode } from 'react';
import { AdminPortalShell } from '@/components/admin/AdminPortalShell';

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminPortalShell>{children}</AdminPortalShell>;
}
