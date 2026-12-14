'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Building2,
  FileText,
  CheckCircle2,
  Banknote,
  History,
  AlertCircle,
  Receipt,
  MessageSquareWarning,
  Megaphone,
  BarChart3,
  UserCircle,
  LogOut,
  X,
} from 'lucide-react';

export interface AdminNavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

export interface AdminNavGroup {
  group: string;
  items: AdminNavItem[];
}

export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    group: 'Overview',
    items: [{ label: 'Home', href: '/admin/dashboard', icon: LayoutDashboard }],
  },
  {
    group: 'Society',
    items: [{ label: 'Flats & Residents', href: '/admin/flats-residents', icon: Building2 }],
  },
  {
    group: 'Bills & Payments',
    items: [
      { label: 'Monthly Bills', href: '/admin/billing', icon: FileText },
      { label: 'Verify Payments', href: '/admin/payment-verification', icon: CheckCircle2 },
      { label: 'Record Cash / Cheque', href: '/admin/offline-payments', icon: Banknote },
    ],
  },
  {
    group: 'Money & Dues',
    items: [
      { label: 'Payment History', href: '/admin/financial-history', icon: History },
      { label: 'Unpaid Dues', href: '/admin/outstanding-dues', icon: AlertCircle },
      { label: 'Society Expenses', href: '/admin/expenses', icon: Receipt },
    ],
  },
  {
    group: 'Residents & Notices',
    items: [
      { label: 'Resident Requests', href: '/admin/discrepancy-requests', icon: MessageSquareWarning },
      { label: 'Notices', href: '/admin/announcements', icon: Megaphone },
    ],
  },
  {
    group: 'Reports',
    items: [{ label: 'Reports', href: '/admin/reports', icon: BarChart3 }],
  },
  {
    group: 'Account',
    items: [{ label: 'My Account', href: '/admin/profile', icon: UserCircle }],
  },
];

export const ALL_ADMIN_NAV_ITEMS = ADMIN_NAV_GROUPS.flatMap((g) => g.items);

interface AdminPortalSidebarProps {
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function AdminPortalSidebar({
  collapsed,
  mobileOpen,
  onCloseMobile,
}: AdminPortalSidebarProps) {
  const pathname = usePathname();

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0F172A] text-slate-300">
      <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="w-9 h-9 rounded-lg bg-[#2563EB] flex items-center justify-center text-white shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">Anmol Ratan</p>
              <p className="text-[10px] font-semibold tracking-wider text-blue-400 uppercase">
                SOCIETY ADMIN
              </p>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1 text-slate-400 hover:text-white"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-4">
        {ADMIN_NAV_GROUPS.map((group) => (
          <div key={group.group} className="space-y-1">
            {!collapsed && (
              <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                {group.group}
              </p>
            )}
            {group.items.map((item) => {
              const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onCloseMobile}
                  title={collapsed ? item.label : undefined}
                  className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#2563EB] text-white'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="p-2.5 border-t border-slate-800 shrink-0">
        <Link
          href="/"
          onClick={onCloseMobile}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-800/80 hover:text-white transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Switch Portal</span>}
        </Link>
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative w-64 max-w-[80vw] h-full z-10">{sidebarContent}</aside>
        </div>
      )}
    </>
  );
}
