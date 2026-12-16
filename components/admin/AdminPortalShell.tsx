'use client';

import { ReactNode, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { AdminPortalSidebar } from './AdminPortalSidebar';
import { AdminPortalHeader } from './AdminPortalHeader';

export function AdminPortalShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userName, setUserName] = useState('Committee Member');
  const [userEmail, setUserEmail] = useState('');

  useEffect(() => {
    if (pathname === '/admin/login') return;
    let active = true;
    fetch('/api/admin/profile', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.profile) return;
        setUserName(data.profile.name || 'Committee Member');
        setUserEmail(data.profile.email || '');
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pathname]);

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
          userName={userName}
          userEmail={userEmail}
          onToggleSidebar={handleToggleSidebar}
        />
        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
