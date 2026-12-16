import { ReactNode, Suspense } from 'react';
import { getAdminSession } from '@/lib/admin/auth';
import { AdminPortalShell } from '@/components/admin/AdminPortalShell';

async function AdminAuthShell({ children }: { children: ReactNode }) {
  const session = await getAdminSession();

  return (
    <AdminPortalShell
      authenticated={Boolean(session)}
      initialName={session?.name || ''}
      initialEmail={session?.email || ''}
    >
      {children}
    </AdminPortalShell>
  );
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F1F5F9]" />}>
      <AdminAuthShell>{children}</AdminAuthShell>
    </Suspense>
  );
}
