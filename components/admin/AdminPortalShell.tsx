'use client';

import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { AdminPortalSidebar } from './AdminPortalSidebar';
import { AdminPortalHeader } from './AdminPortalHeader';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';

interface AdminProfile {
  name: string;
  email: string;
}

export function AdminPortalShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profile, setProfile] = useState<AdminProfile | null>(null);
  const [authError, setAuthError] = useState('');
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    if (pathname === '/admin/login') {
      setChecking(false);
      return;
    }

    let active = true;
    setProfile(null);
    setAuthError('');
    async function verifySession() {
      try {
        const supabase = getSupabaseBrowserClient();
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          router.replace('/admin/login');
          return;
        }
        const response = await fetch('/api/admin/session', {
          headers: { Authorization: `Bearer ${session.access_token}` },
          cache: 'no-store',
        });
        const data = await response.json();
        if (!response.ok) {
          await supabase.auth.signOut();
          router.replace('/admin/login');
          return;
        }
        if (active) setProfile(data.user as AdminProfile);
      } catch (error) {
        if (active) {
          setAuthError(error instanceof Error ? error.message : 'Could not verify admin session.');
        }
      } finally {
        if (active) setChecking(false);
      }
    }
    setChecking(true);
    verifySession();
    return () => {
      active = false;
    };
  }, [pathname, router]);

  if (pathname === '/admin/login') return <>{children}</>;

  async function handleSignOut() {
    await getSupabaseBrowserClient().auth.signOut();
    router.replace('/admin/login');
  }

  if (checking || !profile) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#F1F5F9] text-slate-600">
        {authError ? (
          <p role="alert" className="max-w-md px-4 text-center text-sm text-red-700">{authError}</p>
        ) : (
          <>
            <Loader2 className="h-6 w-6 animate-spin text-[#2563EB]" />
            <p className="text-sm font-medium">Verifying admin access...</p>
          </>
        )}
      </div>
    );
  }

  function handleToggleSidebar() {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileOpen((value) => !value);
    } else {
      setCollapsed((value) => !value);
    }
  }

  return (
    <div className="min-h-screen bg-[#F1F5F9] text-slate-900 flex">
      <AdminPortalSidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onSignOut={handleSignOut}
      />
      <div className="flex-1 flex flex-col min-w-0">
        <AdminPortalHeader
          userName={profile.name}
          userEmail={profile.email}
          onToggleSidebar={handleToggleSidebar}
          onSignOut={handleSignOut}
        />
        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
