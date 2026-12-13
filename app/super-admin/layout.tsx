import { ReactNode, Suspense } from 'react';
import { getSuperAdminSession } from '@/lib/super-admin/auth';
import { SuperAdminShell } from '@/components/super-admin/SuperAdminShell';

export const instant = false;

async function SuperAdminAuthShell({ children }: { children: ReactNode }) {
  const session = await getSuperAdminSession();

  return (
    <SuperAdminShell
      userName={session?.name || 'Super Admin'}
      userEmail={session?.email || 'superadmin@anmolratan.local'}
    >
      {children}
    </SuperAdminShell>
  );
}

export default function SuperAdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F1F5F9]" />}>
      <SuperAdminAuthShell>{children}</SuperAdminAuthShell>
    </Suspense>
  );
}
