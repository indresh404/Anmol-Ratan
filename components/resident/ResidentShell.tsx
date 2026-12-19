"use client";

import { useState, useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  Home,
  Clock,
  Plus,
  Activity,
  User,
  LogOut,
  X,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import type { ResidentProfile } from "./types";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { isPhoneRegistrationEmail } from "@/lib/resident/phone";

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

const LEFT_NAV_ITEMS: NavItem[] = [
  { href: "/resident/dashboard", label: "Home", icon: Home },
  { href: "/resident/pending-maintenance", label: "Pending", icon: Clock },
];

const RIGHT_NAV_ITEMS: NavItem[] = [
  { href: "/resident/current-maintenance", label: "Current", icon: Activity },
  { href: "/resident/settings", label: "Profile", icon: User },
];

const ALL_NAV_ITEMS: NavItem[] = [...LEFT_NAV_ITEMS, ...RIGHT_NAV_ITEMS];

export default function ResidentShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [resident, setResident] = useState<ResidentProfile | null>(null);
  const [residentReady, setResidentReady] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Post Complain Modal state
  const [complainOpen, setComplainOpen] = useState(false);
  const [isClosingModal, setIsClosingModal] = useState(false);
  const [complainTitle, setComplainTitle] = useState("");
  const [complainDetails, setComplainDetails] = useState("");
  const [complainSubmitted, setComplainSubmitted] = useState(false);

  const closeComplainModal = () => {
    if (isClosingModal) return;
    setIsClosingModal(true);
    setTimeout(() => {
      setIsClosingModal(false);
      setComplainOpen(false);
    }, 180);
  };

  useEffect(() => {
    let active = true;
    const local = getResidentSession();
    if (local) {
      setResident((current) => current ?? local);
    }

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
          });
          const data = res.ok ? await res.json() : null;
          if (!active) return;

          if (res.ok && data?.user?.profile_completed) {
            const mapping = data.roomMapping?.rooms
              ? data.roomMapping
              : data.pendingRoomMapping;
            const profile: ResidentProfile = {
              name: data.user.name || "",
              phone: data.user.phone || "",
              wing: (mapping?.rooms?.wing as ResidentProfile["wing"]) || "",
              flatNumber: mapping?.rooms?.room_number || "",
              authMethod: isPhoneRegistrationEmail(data.user.email) ? "Phone" : "Google",
              approved: data.roomMapping?.approved === true,
              occupancyType: mapping?.occupancy_type,
              email: data.user.email,
              twoWheelerCount: Number(data.user.two_wheeler_count ?? 0),
              fourWheelerCount: Number(data.user.four_wheeler_count ?? 0),
            };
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
          const normalized: ResidentProfile = {
            ...localProfile,
            approved:
              typeof localProfile.approved === "boolean"
                ? localProfile.approved
                : true,
          };
          setResident(normalized);
        } else {
          router.replace("/resident");
        }
      } catch {
        if (!active) return;
        const localProfile = getResidentSession();
        if (localProfile) {
          setResident({
            ...localProfile,
            approved:
              typeof localProfile.approved === "boolean"
                ? localProfile.approved
                : true,
          });
        } else {
          clearResidentSession();
          router.replace("/resident");
        }
      } finally {
        if (active) setResidentReady(true);
      }
    }

    loadResident();
    return () => {
      active = false;
    };
  }, [router]);

  // While waiting for approval, poll quietly so the dashboard unlocks as soon
  // as the admin approves the resident.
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
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!active) return;

        if (data?.roomMapping?.rooms && data.roomMapping.approved === true) {
          const profile: ResidentProfile = {
            name: data.user.name,
            phone: data.user.phone || "",
            wing: data.roomMapping.rooms.wing,
            flatNumber: data.roomMapping.rooms.room_number,
            authMethod: isPhoneRegistrationEmail(data.user.email) ? "Phone" : "Google",
            approved: true,
            occupancyType: data.roomMapping.occupancy_type,
            email: data.user.email,
            twoWheelerCount: Number(data.user.two_wheeler_count ?? 0),
            fourWheelerCount: Number(data.user.four_wheeler_count ?? 0),
          };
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

  // Unapproved residents get exactly one page: their profile. Keep them there
  // until a Super Admin approves the room request.
  useEffect(() => {
    if (!resident || resident.approved) return;
    if (pathname !== "/resident/settings") {
      router.replace("/resident/settings");
    }
  }, [resident, pathname, router]);

  // Lock background scroll & support Escape key when modal is open
  useEffect(() => {
    if (!complainOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setComplainOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [complainOpen]);

  // Lock background scroll & support Escape key for the sign-out confirmation.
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

  const handleComplainSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSubject = complainTitle.trim();
    const cleanDescription = complainDetails.trim();
    if (cleanSubject.length < 3 || cleanDescription.length < 5) return;
    try {
      const supabase = getSupabaseBrowserClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) return;
      const res = await fetch("/api/resident/complaints", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "create",
          subject: cleanSubject,
          description: cleanDescription,
        }),
      });
      if (!res.ok) return;
    } catch {
      return;
    }

    setComplainSubmitted(true);
    setTimeout(() => {
      setComplainSubmitted(false);
      setComplainTitle("");
      setComplainDetails("");
      setComplainOpen(false);
      if (pathname === "/resident/dashboard") router.refresh();
    }, 1200);
  };

  const isApproved = resident?.approved === true;
  const unitLabel = !resident
    ? "Loading resident profile…"
    : resident.wing && resident.flatNumber
      ? `Wing ${resident.wing} · Flat ${resident.flatNumber}`
      : "Room approval pending";
  const profileNavItem: NavItem = {
    href: "/resident/settings",
    label: "Profile",
    icon: User,
  };
  const visibleNavItems = isApproved ? ALL_NAV_ITEMS : [profileNavItem];

  const isRouteActive = (href: string) =>
    pathname === href || pathname?.startsWith(`${href}/`);

  const renderMobileNavItem = (item: NavItem) => {
    const Icon = item.icon;
    const isActive = isRouteActive(item.href);

    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={isActive ? "page" : undefined}
        className={`group relative flex flex-col items-center justify-center gap-1 h-[48px] px-1 rounded-full transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.93] select-none ${
          isActive
            ? "bg-white/[0.12] text-white font-semibold ring-1 ring-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]"
            : "text-slate-400/90 font-medium hover:text-slate-200 hover:bg-white/[0.05]"
        }`}
      >
        {/* Top Accent Pill Indicator */}
        <span
          aria-hidden="true"
          className={`absolute top-1 w-4 h-[2.5px] rounded-full transition-all duration-200 ${
            isActive
              ? "bg-[var(--accent-primary)] opacity-100 scale-x-100"
              : "bg-transparent opacity-0 scale-x-50"
          }`}
        />

        <Icon
          className={`w-[18px] h-[18px] shrink-0 transition-all duration-200 ${
            isActive
              ? "text-[var(--accent-primary)] scale-105"
              : "text-slate-400 group-hover:text-slate-200"
          }`}
          strokeWidth={isActive ? 2.25 : 1.75}
        />

        <span
          className={`text-[10px] tracking-[0.01em] leading-none truncate max-w-full transition-colors ${
            isActive ? "text-white" : "text-slate-400 group-hover:text-slate-200"
          }`}
        >
          {item.label}
        </span>
      </Link>
    );
  };

  const renderDesktopNavItem = (item: NavItem) => {
    const Icon = item.icon;
    const isActive = isRouteActive(item.href);

    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={isActive ? "page" : undefined}
        className={`group relative flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[13px] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] select-none ${
          isActive
            ? "bg-white/[0.11] text-white font-semibold ring-1 ring-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]"
            : "text-slate-400 font-medium hover:text-white hover:bg-white/[0.05]"
        }`}
      >
        <span className="flex items-center gap-3 min-w-0">
          <Icon
            className={`w-[18px] h-[18px] shrink-0 transition-colors ${
              isActive
                ? "text-[var(--accent-primary)]"
                : "text-slate-400 group-hover:text-slate-200"
            }`}
            strokeWidth={isActive ? 2.2 : 1.75}
          />
          <span className="truncate">{item.label}</span>
        </span>
        {isActive && (
          <span
            aria-hidden="true"
            className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)] shrink-0"
          />
        )}
      </Link>
    );
  };

  return (
    <div className="min-h-[100dvh] bg-[var(--bg-primary)] text-[var(--text-primary)] flex flex-col md:flex-row font-sans antialiased">
      {/* Dark Desktop Left Sidebar (Web View >= 768px) */}
      <aside
        aria-label="Sidebar Navigation"
        className="hidden md:flex md:flex-col md:fixed md:inset-y-0 md:left-0 md:w-64 z-30 bg-[#0F172A] border-r border-white/10 px-4 py-5 justify-between text-white"
      >
        <div className="space-y-6">
          {/* Brand / Portal Identity */}
          <div className="flex items-center gap-3 px-1.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--accent-primary)] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Building2 className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold tracking-[-0.02em] text-white leading-tight truncate">
                Resident Portal
              </p>
              <p className="text-[11px] text-slate-400 tabular-nums truncate mt-0.5">
                {unitLabel}
              </p>
            </div>
          </div>

          {/* Primary Action CTA */}
          {isApproved && (
            <button
              type="button"
              onClick={() => setComplainOpen(true)}
              className="w-full min-h-[42px] px-4 py-2.5 rounded-xl bg-[var(--accent-primary)] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 shadow-xs hover:opacity-95 active:scale-[0.98] transition-all duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={2.25} />
              <span>Post Complain</span>
            </button>
          )}

          {/* Navigation Links */}
          <nav aria-label="Primary Navigation" className="space-y-1.5">
            {visibleNavItems.map(renderDesktopNavItem)}
          </nav>
        </div>

        {/* Dark Sidebar Footer / Resident Session & Sign Out */}
        <div className="pt-4 border-t border-white/10 space-y-2.5">
          <div className="px-3 py-2.5 rounded-xl bg-white/[0.04] border border-white/10">
            <p className="text-xs font-semibold text-white truncate">
              {resident?.name ?? "Resident"}
            </p>
            <p className="text-[11px] text-slate-400 tabular-nums truncate mt-0.5">
              {unitLabel}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setLogoutOpen(true)}
            aria-label="Sign Out"
            className="w-full min-h-[38px] px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-white/[0.06] active:scale-[0.98] border border-white/10 inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Minimal Top Header (< 768px) */}
      <header className="md:hidden sticky top-0 z-30 bg-[var(--bg-surface)]/85 backdrop-blur-md border-b border-[var(--border-subtle)] pt-[env(safe-area-inset-top)]">
        <div className="px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[var(--accent-primary)] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Building2 className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold tracking-[-0.02em] text-[var(--text-primary)] leading-tight truncate">
                Resident Portal
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] tabular-nums truncate">
                {unitLabel}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setLogoutOpen(true)}
            aria-label="Sign Out"
            className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-full text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-primary)] active:scale-[0.96] border border-[var(--border-subtle)] transition-all shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      {/* Main Content Area (Keeps your existing light/theme surface) */}
      <div className="flex-1 md:pl-64 flex flex-col min-w-0">
        <main
          key={pathname}
          className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 pb-[calc(100px+env(safe-area-inset-bottom))] md:pb-10 animate-page-enter"
        >
          {!resident && !residentReady ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-24 rounded-[20px] border border-slate-200 bg-white" />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="h-28 rounded-[20px] border border-slate-200 bg-white" />
                <div className="h-28 rounded-[20px] border border-slate-200 bg-white" />
                <div className="h-28 rounded-[20px] border border-slate-200 bg-white" />
              </div>
              <div className="h-56 rounded-[20px] border border-slate-200 bg-white" />
            </div>
          ) : !resident ? (
            <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-[var(--text-secondary)]">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-primary)]" />
              <p className="text-sm font-medium">Loading your resident profile...</p>
            </div>
          ) : !isApproved && pathname !== "/resident/settings" ? (
            <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-[var(--text-secondary)]">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-primary)]" />
              <p className="text-sm font-medium">Redirecting to your profile...</p>
            </div>
          ) : (
            children
          )}
        </main>
      </div>

      {/* Dark Mobile Floating Pill-Shaped Capsule Navigation Bar (< 768px) */}
      <nav
        aria-label="Mobile Primary Navigation"
        className="md:hidden fixed left-1/2 -translate-x-1/2 z-40 bottom-[calc(14px+env(safe-area-inset-bottom))] w-[calc(100%-24px)] max-w-[400px] rounded-full border border-white/12 bg-[#0F172A]/95 backdrop-blur-xl shadow-[0_14px_34px_-4px_rgba(15,23,42,0.42),inset_0_1px_0_rgba(255,255,255,0.08)] p-1.5"
      >
        {isApproved ? (
          <div className="grid grid-cols-5 items-center gap-1">
            {LEFT_NAV_ITEMS.map(renderMobileNavItem)}

            {/* Primary Center CTA: Elevated Circle Post Button */}
            <div className="flex items-center justify-center">
              <button
                type="button"
                onClick={() => setComplainOpen(true)}
                aria-label="Post Complain"
                title="Post Complain"
                className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[var(--accent-primary)] text-white ring-4 ring-[#0F172A] shadow-[0_4px_14px_-2px_var(--accent-primary)] hover:opacity-95 active:scale-[0.91] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0 cursor-pointer"
              >
                <Plus className="w-5 h-5" strokeWidth={2.4} />
              </button>
            </div>

            {RIGHT_NAV_ITEMS.map(renderMobileNavItem)}
          </div>
        ) : (
          <div className="flex items-center justify-center px-2">
            {renderMobileNavItem(profileNavItem)}
          </div>
        )}
      </nav>

      {/* Post Complain Responsive Bottom-Sheet / Modal */}
      {isApproved && complainOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="complain-modal-title"
          className={`fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 ${
            isClosingModal ? "animate-backdrop-out" : "animate-backdrop-in"
          }`}
          onClick={closeComplainModal}
        >
          <div
            className={`w-full sm:max-w-md max-h-[90dvh] overflow-y-auto bg-[var(--bg-surface)] rounded-t-3xl sm:rounded-2xl border-t sm:border border-[var(--border-subtle)] px-5 pt-3 pb-[calc(20px+env(safe-area-inset-bottom))] sm:p-6 shadow-2xl ${
              isClosingModal ? "animate-modal-out" : "animate-modal-in"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mobile Sheet Grab Handle */}
            <div
              aria-hidden="true"
              className="sm:hidden w-9 h-1 rounded-full bg-[var(--border-subtle)] mx-auto mb-3"
            />

            <div className="flex items-center justify-between mb-4">
              <div>
                <h3
                  id="complain-modal-title"
                  className="text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)]"
                >
                  Post Complain
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
                  {unitLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setComplainOpen(false)}
                aria-label="Close modal"
                className="w-9 h-9 inline-flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-primary)] active:scale-95 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {complainSubmitted ? (
              <div className="py-10 text-center space-y-2">
                <CheckCircle2 className="w-10 h-10 text-[var(--accent-primary)] mx-auto" />
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Complaint Submitted
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Your request has been logged for review.
                </p>
              </div>
            ) : (
              <form onSubmit={handleComplainSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="complain-subject"
                    className="block text-xs font-medium text-[var(--text-primary)] mb-1.5"
                  >
                    Subject
                  </label>
                  <input
                    id="complain-subject"
                    type="text"
                    required
                    minLength={3}
                    maxLength={140}
                    value={complainTitle}
                    onChange={(e) => setComplainTitle(e.target.value)}
                    placeholder="Brief title of the issue"
                    className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)]/40 text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent-primary)] transition-colors"
                  />
                </div>

                <div>
                  <label
                    htmlFor="complain-details"
                    className="block text-xs font-medium text-[var(--text-primary)] mb-1.5"
                  >
                    Description
                  </label>
                  <textarea
                    id="complain-details"
                    required
                    minLength={5}
                    maxLength={2000}
                    rows={4}
                    value={complainDetails}
                    onChange={(e) => setComplainDetails(e.target.value)}
                    placeholder="Describe the issue clearly..."
                    className="w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)]/40 text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent-primary)] transition-colors resize-none"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[46px] py-2.5 px-4 rounded-xl bg-[var(--accent-primary)] text-white text-sm font-semibold hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer"
                >
                  Submit Complaint
                </button>
              </form>
            )}
          </div>
        </div>
      )}
      {/* Sign Out Confirmation */}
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

            <h3
              id="logout-modal-title"
              className="mt-4 text-center text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)]"
            >
              Sign out of Resident Portal?
            </h3>
            <p className="mt-2 text-center text-sm leading-relaxed text-[var(--text-secondary)]">
              You will need to sign in again to view your profile, maintenance
              details and society updates.
            </p>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setLogoutOpen(false)}
                disabled={isLoggingOut}
                className="min-h-[44px] rounded-xl border border-[var(--border-subtle)] px-4 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-primary)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleLogout}
                disabled={isLoggingOut}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isLoggingOut ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Signing out…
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