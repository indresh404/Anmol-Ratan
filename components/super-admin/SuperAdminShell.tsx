'use client';

import { ReactNode, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { AdminSidebar } from './AdminSidebar';
import { AdminHeader } from './AdminHeader';

interface SuperAdminShellProps {
  children: ReactNode;
  userName: string;
  userEmail: string;
  authenticated: boolean;
}

export function SuperAdminShell({
  children,
  userName,
  userEmail,
  authenticated,
}: SuperAdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const isAuthRoute =
    pathname === '/super-admin/login' || pathname.startsWith('/super-admin/auth/');

  if (isAuthRoute) {
    return <>{children}</>;
  }

  // No protected dashboard content is rendered until the cookie session is
  // fully verified server-side. This removes the dashboard flash before the
  // server redirect to /super-admin/login.
  if (!authenticated) {
    return (
      <div className="min-h-screen bg-[#F1F5F9] flex flex-col items-center justify-center gap-3 text-slate-600">
        <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 shadow-sm flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-[#2563EB]" />
        </div>
        <p className="text-sm font-medium">Checking your session...</p>
      </div>
    );
  }

  async function handleLogout() {
    await fetch('/api/super-admin/auth/logout', { method: 'POST' });
    router.push('/super-admin/login');
    router.refresh();
  }

  function handleToggleSidebar() {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileOpen((v) => !v);
    } else {
      setCollapsed((v) => !v);
    }
  }

  return (
    <div className="min-h-screen bg-[#F1F5F9] flex">
      <AdminSidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onLogout={handleLogout}
      />
      <div className="flex-1 flex flex-col min-w-0">
        <AdminHeader
          userName={userName}
          userEmail={userEmail}
          onToggleSidebar={handleToggleSidebar}
          onLogout={handleLogout}
        />
        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
