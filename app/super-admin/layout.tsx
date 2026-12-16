import { ReactNode } from 'react';
import { getSuperAdminSession } from '@/lib/super-admin/auth';
import { SuperAdminShell } from '@/components/super-admin/SuperAdminShell';

export const instant = false;

export default async function SuperAdminLayout({ children }: { children: ReactNode }) {
  const session = await getSuperAdminSession();

  return (
    <SuperAdminShell
      userName={session?.name || 'Super Admin'}
      userEmail={session?.email || ''}
      authenticated={Boolean(session)}
    >
      {children}
    </SuperAdminShell>
  );
}
