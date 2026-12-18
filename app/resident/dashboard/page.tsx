"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowBigUp,
  ArrowUpRight,
  Building2,
  Receipt,
  Clock,
  Flame,
} from "lucide-react";
import ResidentShell, {
  getResidentSession,
} from "@/components/resident/ResidentShell";
import {
  CURRENT_MAINTENANCE_BILLS,
  PENDING_MAINTENANCE_BILLS,
  type ResidentComplaint,
  type ResidentProfile,
} from "@/components/resident/types";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export default function ResidentDashboardPage() {
  const [resident, setResident] = useState<ResidentProfile | null>(null);
  const [complaints, setComplaints] = useState<
    (ResidentComplaint & { status?: "UNDER_REVIEW" | "RESOLVED" })[]
  >([]);
  const [animatingUpvoteId, setAnimatingUpvoteId] = useState<string | null>(
    null
  );
  const [burstUpvoteId, setBurstUpvoteId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const sessionProfile = getResidentSession();
        const supabase = getSupabaseBrowserClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (active) setResident(sessionProfile);
        const token = session?.access_token;
        if (!token) return;

        const res = await fetch("/api/resident/discrepancy-requests", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!active || !Array.isArray(data?.requests)) return;

        const mapped = data.requests.map(
          (r: {
            id: string;
            title?: string;
            category?: string;
            description?: string;
            status?: string;
            created_at?: string;
          }) => ({
            id: r.id,
            authorName: sessionProfile?.name || "You",
            wing: sessionProfile?.wing || "—",
            flatNumber: sessionProfile?.flatNumber || "—",
            category: r.category || "General",
            title: r.title || r.category || "Problem",
            message: r.description || "",
            createdAt: String(r.created_at || "").slice(0, 10),
            upvotes: 0,
            upvotedByMe: false,
            status: r.status === "RESOLVED" ? "RESOLVED" : "UNDER_REVIEW",
          })
        );
        setComplaints(mapped);
      } catch {
        // Keep empty state on fetch error
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const handleToggleUpvote = (id: string) => {
    const target = complaints.find((c) => c.id === id);
    const willUpvote = target ? !target.upvotedByMe : true;

    setAnimatingUpvoteId(id);
    if (willUpvote) {
      setBurstUpvoteId(id);
    }

    setComplaints((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const nextUpvoted = !c.upvotedByMe;
        return {
          ...c,
          upvotedByMe: nextUpvoted,
          upvotes: nextUpvoted ? c.upvotes + 1 : c.upvotes - 1,
        };
      })
    );

    setTimeout(() => {
      setAnimatingUpvoteId((prev) => (prev === id ? null : prev));
    }, 360);

    if (willUpvote) {
      setTimeout(() => {
        setBurstUpvoteId((prev) => (prev === id ? null : prev));
      }, 650);
    }
  };

  const sortedComplaints = [...complaints].sort((a, b) => b.upvotes - a.upvotes);
  const currentDueBill = CURRENT_MAINTENANCE_BILLS.find(
    (b) => b.status !== "Paid"
  );
  const totalPendingAmount = PENDING_MAINTENANCE_BILLS.reduce(
    (sum, b) => sum + b.amount,
    0
  );

  return (
    <ResidentShell>
      <style jsx global>{`
        @keyframes fadeSlideUp {
          from {
            opacity: 0;
            transform: translateY(10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @keyframes upvoteArrowSpring {
          0% {
            transform: translateY(0) scale(1);
          }
          35% {
            transform: translateY(-5px) scale(1.22);
          }
          70% {
            transform: translateY(1px) scale(0.95);
          }
          100% {
            transform: translateY(0) scale(1);
          }
        }

        @keyframes floatPlusOne {
          0% {
            opacity: 0;
            transform: translate(-50%, 2px) scale(0.8);
          }
          25% {
            opacity: 1;
            transform: translate(-50%, -8px) scale(1);
          }
          100% {
            opacity: 0;
            transform: translate(-50%, -22px) scale(0.95);
          }
        }

        @keyframes countPop {
          0% {
            opacity: 0.4;
            transform: translateY(4px);
          }
          100% {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .animate-upvote-arrow {
          animation: upvoteArrowSpring 360ms cubic-bezier(0.34, 1.56, 0.64, 1);
        }

        .animate-float-plus {
          animation: floatPlusOne 650ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }

        .animate-count-pop {
          animation: countPop 220ms cubic-bezier(0.22, 1, 0.36, 1);
        }
      `}</style>

      <div className="space-y-5 sm:space-y-6">
        {/* Welcome Bento Header Card */}
        <section
          style={{
            animation: "fadeSlideUp 280ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
          className="bg-[var(--bg-surface)] rounded-[22px] border border-[var(--border-subtle)] p-5 sm:p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[var(--accent-primary)]/10 border border-[var(--accent-primary)]/20 text-[var(--accent-primary)] flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" strokeWidth={1.85} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-primary)]">
                Resident Overview
              </p>
              <h1 className="text-lg sm:text-xl font-semibold tracking-[-0.02em] text-[var(--text-primary)] mt-0.5 truncate">
                {resident?.name ?? "Resident"}
              </h1>
              {resident && (
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums truncate">
                  Wing {resident.wing} · Flat {resident.flatNumber} ·{" "}
                  {resident.phone}
                </p>
              )}
            </div>
          </div>

          {resident && (
            <div className="inline-flex items-center gap-2 self-start sm:self-center px-3 py-1.5 rounded-full bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] tabular-nums shrink-0">
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)]"
              />
              <span>
                Unit {resident.wing}-{resident.flatNumber}
              </span>
            </div>
          )}
        </section>

        {/* Summary Metric Cards (Bento Grid) */}
        <section
          style={{
            animation: "fadeSlideUp 340ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
          className="grid grid-cols-1 sm:grid-cols-2 gap-4"
        >
          {/* Current Maintenance Card */}
          <Link
            href="/resident/current-maintenance"
            className="group bg-[var(--bg-surface)] rounded-[20px] border border-[var(--border-subtle)] hover:border-[var(--accent-primary)]/40 p-5 flex flex-col justify-between shadow-2xs hover:shadow-sm hover:-translate-y-0.5 active:scale-[0.99] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  Current Maintenance
                </p>
                <p className="text-2xl sm:text-[26px] font-semibold tracking-[-0.025em] text-[var(--text-primary)] mt-1.5 tabular-nums">
                  ₹
                  {currentDueBill
                    ? currentDueBill.amount.toLocaleString("en-IN")
                    : "0"}
                </p>
                <p className="text-xs text-[var(--text-secondary)] mt-1 tabular-nums">
                  {currentDueBill
                    ? `Due by ${currentDueBill.dueDate}`
                    : "All current bills paid"}
                </p>
              </div>

              <div className="w-9 h-9 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-[var(--text-secondary)] group-hover:text-[var(--accent-primary)] group-hover:border-[var(--accent-primary)]/30 flex items-center justify-center transition-colors shrink-0">
                <Receipt className="w-4 h-4" strokeWidth={1.85} />
              </div>
            </div>

            <div className="mt-5 pt-3 border-t border-[var(--border-subtle)]/70 flex items-center justify-between text-xs font-semibold text-[var(--accent-primary)]">
              <span>View Statement</span>
              <ArrowUpRight
                className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                strokeWidth={2}
              />
            </div>
          </Link>

          {/* Pending Maintenance Card */}
          <Link
            href="/resident/pending-maintenance"
            className="group bg-[var(--bg-surface)] rounded-[20px] border border-[var(--border-subtle)] hover:border-[var(--accent-primary)]/40 p-5 flex flex-col justify-between shadow-2xs hover:shadow-sm hover:-translate-y-0.5 active:scale-[0.99] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  Pending Maintenance
                </p>
                <p className="text-2xl sm:text-[26px] font-semibold tracking-[-0.025em] text-[var(--text-primary)] mt-1.5 tabular-nums">
                  ₹{totalPendingAmount.toLocaleString("en-IN")}
                </p>
                <p className="text-xs text-[var(--text-secondary)] mt-1 tabular-nums">
                  {PENDING_MAINTENANCE_BILLS.length} pending{" "}
                  {PENDING_MAINTENANCE_BILLS.length === 1 ? "bill" : "bills"}
                </p>
              </div>

              <div className="w-9 h-9 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-[var(--text-secondary)] group-hover:text-[var(--accent-primary)] group-hover:border-[var(--accent-primary)]/30 flex items-center justify-center transition-colors shrink-0">
                <Clock className="w-4 h-4" strokeWidth={1.85} />
              </div>
            </div>

            <div className="mt-5 pt-3 border-t border-[var(--border-subtle)]/70 flex items-center justify-between text-xs font-semibold text-[var(--accent-primary)]">
              <span>Inspect &amp; Pay</span>
              <ArrowUpRight
                className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                strokeWidth={2}
              />
            </div>
          </Link>
        </section>

        {/* Resident Complaints Feed (Sorted by Most Upvoted) */}
        <section
          style={{
            animation: "fadeSlideUp 400ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
          className="space-y-3.5"
        >
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                Community Issues
              </h2>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] tabular-nums">
                {sortedComplaints.length}
              </span>
            </div>

            <span className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)]">
              <Flame className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span>Top voted</span>
            </span>
          </div>

          <div className="space-y-3.5">
            {sortedComplaints.map((item, idx) => {
              const initials = item.authorName
                .split(" ")
                .map((n) => n[0])
                .join("")
                .slice(0, 2)
                .toUpperCase();

              const isAnimating = animatingUpvoteId === item.id;
              const isBursting = burstUpvoteId === item.id;

              return (
                <article
                  key={item.id}
                  className="bg-[var(--bg-surface)] rounded-[20px] border border-[var(--border-subtle)] hover:border-[var(--text-secondary)]/25 p-4 sm:p-5 space-y-3.5 shadow-2xs transition-all duration-200"
                >
                  {/* Author Header */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-primary)] flex items-center justify-center shrink-0">
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                            {item.authorName}
                          </p>
                          {idx === 0 && item.upvotes > 0 && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--accent-primary)]/10 text-[var(--accent-primary)] border border-[var(--accent-primary)]/20 shrink-0">
                              #1 Priority
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)] tabular-nums mt-0.5">
                          Wing {item.wing} · Flat {item.flatNumber} ·{" "}
                          {item.createdAt}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
                          item.status === "RESOLVED"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-amber-50 text-amber-700 border-amber-200"
                        }`}
                      >
                        {item.status === "RESOLVED" ? "Solved" : "Under Review"}
                      </span>
                      <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                        {item.category}
                      </span>
                    </div>
                  </div>

                  {/* Complaint Content */}
                  <div className="space-y-1.5">
                    <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                      {item.message}
                    </p>
                  </div>

                  {/* Optional Complaint Image */}
                  {item.imageUrl && (
                    <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-primary)]">
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        className="w-full h-48 sm:h-56 object-cover hover:scale-[1.015] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                        loading="lazy"
                      />
                    </div>
                  )}

                  {/* Interactive Upvote Pill with Spring Animation & +1 Burst */}
                  <div className="pt-1 flex items-center justify-between">
                    <div className="relative inline-flex items-center">
                      {/* Floating +1 Burst Micro-Badge */}
                      {isBursting && (
                        <span
                          aria-hidden="true"
                          className="animate-float-plus pointer-events-none absolute left-1/2 -top-1 text-[11px] font-bold text-[var(--accent-primary)] select-none"
                        >
                          +1
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => handleToggleUpvote(item.id)}
                        aria-pressed={item.upvotedByMe}
                        className={`group/btn inline-flex items-center gap-2 min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.92] cursor-pointer select-none tabular-nums ${
                          item.upvotedByMe
                            ? "bg-[var(--accent-primary)] text-white border-[var(--accent-primary)] shadow-[0_4px_14px_-3px_var(--accent-primary)]"
                            : "bg-[var(--bg-primary)]/80 text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)] hover:border-[var(--text-secondary)]/35 hover:bg-[var(--bg-primary)]"
                        }`}
                      >
                        <ArrowBigUp
                          className={`w-4 h-4 transition-transform duration-200 ${
                            item.upvotedByMe
                              ? "fill-current"
                              : "group-hover/btn:-translate-y-0.5"
                          } ${isAnimating ? "animate-upvote-arrow" : ""}`}
                          strokeWidth={2}
                        />
                        <span>{item.upvotedByMe ? "Upvoted" : "Upvote"}</span>
                        <span
                          className={`h-3.5 w-[1px] ${
                            item.upvotedByMe
                              ? "bg-white/30"
                              : "bg-[var(--border-subtle)]"
                          }`}
                        />
                        <span
                          key={item.upvotes}
                          className="animate-count-pop inline-block font-bold"
                        >
                          {item.upvotes}
                        </span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </ResidentShell>
  );
}