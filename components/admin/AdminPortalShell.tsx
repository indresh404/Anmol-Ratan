'use client';

import { ReactNode, useState } from 'react';
import { usePathname } from 'next/navigation';
import { AdminPortalSidebar } from './AdminPortalSidebar';
import { AdminPortalHeader } from './AdminPortalHeader';
import { ADMIN_PROFILE } from '@/lib/admin/mockData';

export function AdminPortalShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  if (pathname === '/admin/login') {
    return <>{children}</>;
  }

  function handleToggleSidebar() {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileOpen((v) => !v);
    } else {
      setCollapsed((v) => !v);
    }
  }

  return (
    <div className="min-h-screen bg-[#F1F5F9] text-slate-900 flex">
      <AdminPortalSidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div className="flex-1 flex flex-col min-w-0">
        <AdminPortalHeader
          userName={ADMIN_PROFILE.name}
          userEmail={ADMIN_PROFILE.email}
          onToggleSidebar={handleToggleSidebar}
        />
        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
