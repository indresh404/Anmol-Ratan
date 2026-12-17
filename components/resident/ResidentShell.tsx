"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  Home,
  Clock,
  Activity,
  User,
  LogOut,
  Loader2,
} from "lucide-react";
import type { ResidentProfile } from "./types";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

const SESSION_KEY = "resident_profile";

export function getResidentSession(): ResidentProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as ResidentProfile) : null;
  } catch {
    return null;
  }
}

export function setResidentSession(profile: ResidentProfile) {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(profile));
}

export function clearResidentSession() {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(SESSION_KEY);
}

interface NavItem {
  href: string;
  label: string;
  icon: typeof Home;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/resident/dashboard", label: "Home", icon: Home },
  { href: "/resident/pending-maintenance", label: "Pending", icon: Clock },
  { href: "/resident/current-maintenance", label: "Current", icon: Activity },
  { href: "/resident/settings", label: "Profile", icon: User },
];

function profileFromApi(data: {
  user: { name?: string; phone?: string; email?: string };
  roomMapping?: { approved?: boolean; occupancy_type?: "Owner" | "Tenant"; rooms?: { wing?: string; room_number?: string } } | null;
  pendingRoomMapping?: { occupancy_type?: "Owner" | "Tenant"; rooms?: { wing?: string; room_number?: string } } | null;
}): ResidentProfile {
  const mapping = data.roomMapping?.rooms ? data.roomMapping : data.pendingRoomMapping;
  return {
    name: data.user.name || "",
    phone: data.user.phone || "",
    wing: mapping?.rooms?.wing || "",
    flatNumber: mapping?.rooms?.room_number || "",
    authMethod: "Google",
    approved: data.roomMapping?.approved === true,
    occupancyType: mapping?.occupancy_type,
    email: data.user.email,
  };
}

export default function ResidentShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [resident, setResident] = useState<ResidentProfile | null>(null);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadResident() {
      try {
        const supabase = getSupabaseBrowserClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!active) return;

        if (session) {
          const res = await fetch("/api/resident/profile", {
            headers: { Authorization: `Bearer ${session.access_token}` },
            cache: "no-store",
          });
          const data = res.ok ? await res.json() : null;
          if (!active) return;

          if (res.ok && data?.user?.profile_completed) {
            const profile = profileFromApi(data);
            setResidentSession(profile);
            setResident(profile);
            return;
          }

          if (!data?.user?.profile_completed) {
            router.replace("/resident");
            return;
          }
        }

        const localProfile = getResidentSession();
        if (localProfile) {
          setResident(localProfile);
        } else {
          router.replace("/resident");
        }
      } catch {
        if (!active) return;
        const localProfile = getResidentSession();
        if (localProfile) setResident(localProfile);
        else router.replace("/resident");
      }
    }

    void loadResident();
    return () => {
      active = false;
    };
  }, [router]);

  // Poll quietly until a pending resident is approved.
  useEffect(() => {
    if (!resident || resident.approved) return;
    let active = true;

    async function checkApproval() {
      try {
        const supabase = getSupabaseBrowserClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session) return;

        const res = await fetch("/api/resident/profile", {
          headers: { Authorization: `Bearer ${session.access_token}` },
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!active) return;

        if (data?.roomMapping?.rooms && data.roomMapping.approved === true) {
          const profile = profileFromApi(data);
          setResidentSession(profile);
          setResident(profile);
        }
      } catch {
        // Ignore transient polling errors.
      }
    }

    const timer = window.setInterval(checkApproval, 15000);
    window.addEventListener("focus", checkApproval);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", checkApproval);
    };
  }, [resident]);

  useEffect(() => {
    if (!resident || resident.approved) return;
    if (pathname !== "/resident/settings") router.replace("/resident/settings");
  }, [resident, pathname, router]);

  useEffect(() => {
    if (!logoutOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isLoggingOut) setLogoutOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [logoutOpen, isLoggingOut]);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await getSupabaseBrowserClient().auth.signOut();
    } catch {
      // Ignore if there is no Supabase session.
    }
    clearResidentSession();
    setResident(null);
    setLogoutOpen(false);
    router.replace("/resident");
    router.refresh();
  };

  const isApproved = resident?.approved === true;
  const unitLabel = !resident
    ? "Loading resident profile..."
    : resident.wing && resident.flatNumber
      ? `Wing ${resident.wing} · Flat ${resident.flatNumber}`
      : "Flat approval pending";
  const visibleNavItems = isApproved ? NAV_ITEMS : NAV_ITEMS.filter((i) => i.href === "/resident/settings");
  const isRouteActive = (href: string) => pathname === href || pathname?.startsWith(`${href}/`);

  const renderNavItem = (item: NavItem, mobile = false) => {
    const Icon = item.icon;
    const isActive = isRouteActive(item.href);

    if (mobile) {
      return (
        <Link
          key={item.href}
          href={item.href}
          aria-current={isActive ? "page" : undefined}
          className={`group relative flex flex-col items-center justify-center gap-1 h-[48px] px-1 rounded-full transition-all ${
            isActive
              ? "bg-white/[0.12] text-white font-semibold ring-1 ring-white/15"
              : "text-slate-400 font-medium hover:text-slate-200"
          }`}
        >
          <Icon
            className={`w-[18px] h-[18px] ${isActive ? "text-[var(--accent-primary)]" : "text-slate-400"}`}
            strokeWidth={isActive ? 2.25 : 1.75}
          />
          <span className="text-[10px] leading-none">{item.label}</span>
        </Link>
      );
    }

    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={isActive ? "page" : undefined}
        className={`group relative flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[13px] transition-all ${
          isActive
            ? "bg-white/[0.11] text-white font-semibold ring-1 ring-white/15"
            : "text-slate-400 font-medium hover:text-white hover:bg-white/[0.05]"
        }`}
      >
        <span className="flex items-center gap-3 min-w-0">
          <Icon
            className={`w-[18px] h-[18px] shrink-0 ${isActive ? "text-[var(--accent-primary)]" : "text-slate-400"}`}
            strokeWidth={isActive ? 2.2 : 1.75}
          />
          <span className="truncate">{item.label}</span>
        </span>
        {isActive && <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)] shrink-0" />}
      </Link>
    );
  };

  return (
    <div className="min-h-[100dvh] bg-[var(--bg-primary)] text-[var(--text-primary)] flex flex-col md:flex-row font-sans antialiased">
      <aside className="hidden md:flex md:flex-col md:fixed md:inset-y-0 md:left-0 md:w-64 z-30 bg-[#0F172A] border-r border-white/10 px-4 py-5 justify-between text-white">
        <div className="space-y-6">
          <div className="flex items-center gap-3 px-1.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--accent-primary)] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Building2 className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold tracking-[-0.02em] text-white leading-tight truncate">
                Resident Portal
              </p>
              <p className="text-[11px] text-slate-400 truncate mt-0.5">{unitLabel}</p>
            </div>
          </div>

          <nav aria-label="Primary Navigation" className="space-y-1.5">
            {visibleNavItems.map((item) => renderNavItem(item))}
          </nav>
        </div>

        <div className="pt-4 border-t border-white/10 space-y-2.5">
          <div className="px-3 py-2.5 rounded-xl bg-white/[0.04] border border-white/10">
            <p className="text-xs font-semibold text-white truncate">{resident?.name ?? "Resident"}</p>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">{unitLabel}</p>
          </div>
          <button
            type="button"
            onClick={() => setLogoutOpen(true)}
            className="w-full min-h-[38px] px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-white/[0.06] border border-white/10 inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
            Sign Out
          </button>
        </div>
      </aside>

      <header className="md:hidden sticky top-0 z-30 bg-[var(--bg-surface)]/90 backdrop-blur-md border-b border-[var(--border-subtle)] pt-[env(safe-area-inset-top)]">
        <div className="px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[var(--accent-primary)] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Building2 className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold tracking-[-0.02em] text-[var(--text-primary)] leading-tight truncate">
                Resident Portal
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] truncate">{unitLabel}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLogoutOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-full text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] transition-all shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
            Sign Out
          </button>
        </div>
      </header>

      <div className="flex-1 md:pl-64 flex flex-col min-w-0">
        <main
          key={pathname}
          className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-10"
        >
          {!resident || (!isApproved && pathname !== "/resident/settings") ? (
            <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-[var(--text-secondary)]">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-primary)]" />
              <p className="text-sm font-medium">Loading your resident profile...</p>
            </div>
          ) : (
            children
          )}
        </main>
      </div>

      <nav
        aria-label="Mobile Primary Navigation"
        className="md:hidden fixed left-1/2 -translate-x-1/2 z-40 bottom-[calc(14px+env(safe-area-inset-bottom))] w-[calc(100%-24px)] max-w-[400px] rounded-full border border-white/10 bg-[#0F172A]/95 backdrop-blur-xl shadow-[0_14px_34px_-4px_rgba(15,23,42,0.42)] p-1.5"
      >
        <div className={`grid items-center gap-1 ${isApproved ? "grid-cols-4" : "grid-cols-1"}`}>
          {visibleNavItems.map((item) => renderNavItem(item, true))}
        </div>
      </nav>

      {logoutOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="logout-modal-title"
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            if (!isLoggingOut) setLogoutOpen(false);
          }}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
              <LogOut className="h-5 w-5" strokeWidth={2} />
            </div>
            <h3 id="logout-modal-title" className="mt-4 text-center text-base font-semibold text-[var(--text-primary)]">
              Sign out of Resident Portal?
            </h3>
            <p className="mt-2 text-center text-sm leading-relaxed text-[var(--text-secondary)]">
              You will need to sign in again to view your profile, maintenance bills and payment details.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setLogoutOpen(false)}
                disabled={isLoggingOut}
                className="min-h-[44px] rounded-xl border border-[var(--border-subtle)] px-4 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-primary)] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleLogout}
                disabled={isLoggingOut}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-70"
              >
                {isLoggingOut ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Signing out...
                  </>
                ) : (
                  "Sign Out"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
