import { ReactNode, Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { getSuperAdminSession } from '@/lib/super-admin/auth';
import { SuperAdminShell } from '@/components/super-admin/SuperAdminShell';

export const instant = false;

async function SuperAdminAuthShell({ children }: { children: ReactNode }) {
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

export default function SuperAdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F1F5F9] flex flex-col items-center justify-center gap-3 text-slate-600">
          <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 shadow-sm flex items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-[#2563EB]" />
          </div>
          <p className="text-sm font-medium">Checking your session...</p>
        </div>
      }
    >
      <SuperAdminAuthShell>{children}</SuperAdminAuthShell>
    </Suspense>
  );
}
