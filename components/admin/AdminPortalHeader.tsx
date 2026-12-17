'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { Menu, Bell, ChevronDown, User, ChevronRight, LogOut } from 'lucide-react';
import { ALL_ADMIN_NAV_ITEMS } from './AdminPortalSidebar';

interface AdminPortalHeaderProps {
  userName: string;
  userEmail: string;
  onToggleSidebar: () => void;
  onLogout: () => void;
  loggingOut?: boolean;
}

export function AdminPortalHeader({
  userName,
  userEmail,
  onToggleSidebar,
  onLogout,
  loggingOut = false,
}: AdminPortalHeaderProps) {
  const pathname = usePathname();
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const currentNav = ALL_ADMIN_NAV_ITEMS.find(
    (item) => pathname === item.href || pathname?.startsWith(`${item.href}/`)
  );
  const pageTitle = currentNav?.label || 'Society Admin';

  return (
    <header className="h-16 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between sticky top-0 z-30">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
          aria-label="Toggle sidebar"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <nav className="flex items-center gap-1.5 text-xs text-slate-500">
            <Link href="/admin/dashboard" className="hover:text-[#2563EB]">
              Society Admin
            </Link>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-slate-700 font-medium truncate">{pageTitle}</span>
          </nav>
          <h2 className="text-sm font-semibold text-slate-900 truncate">{pageTitle}</h2>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Link
          href="/admin/payments"
          className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100"
          title="Payments Awaiting Verification"
        >
          <Bell className="w-5 h-5" />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#2563EB]" />
        </Link>

        <div className="relative">
          <button
            type="button"
            onClick={() => setDropdownOpen((v) => !v)}
            className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <div className="w-8 h-8 rounded-full bg-[#2563EB] text-white flex items-center justify-center text-xs font-semibold">
              {userName.charAt(0).toUpperCase()}
            </div>
            <div className="hidden sm:block text-left">
              <p className="text-xs font-semibold text-slate-900 leading-tight">{userName}</p>
              <p className="text-[11px] text-slate-500 leading-tight">{userEmail}</p>
            </div>
            <ChevronDown className="w-4 h-4 text-slate-400" />
          </button>

          {dropdownOpen && (
            <div className="absolute right-0 mt-2 w-52 bg-white rounded-xl border border-slate-200 shadow-lg py-1.5 z-40">
              <div className="px-3 py-2 border-b border-slate-100">
                <p className="text-xs font-semibold text-slate-900">{userName}</p>
                <p className="text-[11px] text-slate-500 truncate">{userEmail}</p>
              </div>
              <Link
                href="/admin/profile"
                onClick={() => setDropdownOpen(false)}
                className="flex items-center gap-2 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50"
              >
                <User className="w-3.5 h-3.5" />
                Profile & Settings
              </Link>
              <button
                type="button"
                disabled={loggingOut}
                onClick={() => {
                  setDropdownOpen(false);
                  onLogout();
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                {loggingOut ? 'Signing Out...' : 'Sign Out'}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
