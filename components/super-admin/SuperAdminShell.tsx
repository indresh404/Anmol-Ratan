'use client';

import { ReactNode, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AdminSidebar } from './AdminSidebar';
import { AdminHeader } from './AdminHeader';

interface SuperAdminShellProps {
  children: ReactNode;
  userName: string;
  userEmail: string;
}

export function SuperAdminShell({ children, userName, userEmail }: SuperAdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const PUBLIC_PATHS = [
    '/super-admin/login',
    '/super-admin/setup-password',
    '/super-admin/forgot-password',
    '/super-admin/reset-password',
  ];

  if (PUBLIC_PATHS.includes(pathname)) {
    return <>{children}</>;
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
