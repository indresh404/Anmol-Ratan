'use client';

import { ReactNode, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AdminPortalSidebar } from './AdminPortalSidebar';
import { AdminPortalHeader } from './AdminPortalHeader';

interface AdminPortalShellProps {
  children: ReactNode;
  authenticated: boolean;
  initialName: string;
  initialEmail: string;
}

export function AdminPortalShell({
  children,
  authenticated,
  initialName,
  initialEmail,
}: AdminPortalShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const isLoginPage = pathname === '/admin/login';

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      const res = await fetch('/api/admin/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
      });
      if (res.ok) {
        router.push('/admin/login');
        router.refresh();
      }
    } finally {
      setLoggingOut(false);
    }
  }

  useEffect(() => {
    if (!isLoginPage && !authenticated) {
      router.replace('/admin/login');
    }
  }, [isLoginPage, authenticated, router]);

  if (isLoginPage) {
    return <>{children}</>;
  }

  // Never render protected Admin content if unauthenticated (prevents dashboard flash)
  if (!authenticated) {
    return <div className="min-h-screen bg-[#F1F5F9]" />;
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
        onLogout={handleLogout}
        loggingOut={loggingOut}
      />
      <div className="flex-1 flex flex-col min-w-0">
        <AdminPortalHeader
          userName={initialName || 'Committee Member'}
          userEmail={initialEmail}
          onToggleSidebar={handleToggleSidebar}
          onLogout={handleLogout}
          loggingOut={loggingOut}
        />
        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
