"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowBigUp, ArrowUpRight } from "lucide-react";
import ResidentShell, { getResidentSession } from "@/components/resident/ResidentShell";
import {
  CURRENT_MAINTENANCE_BILLS,
  INITIAL_COMPLAINTS,
  PENDING_MAINTENANCE_BILLS,
  type ResidentComplaint,
  type ResidentProfile,
} from "@/components/resident/types";

export default function ResidentDashboardPage() {
  const [resident, setResident] = useState<ResidentProfile | null>(null);
  const [complaints, setComplaints] = useState<ResidentComplaint[]>(INITIAL_COMPLAINTS);

  useEffect(() => {
    setResident(getResidentSession());
  }, []);

  const handleToggleUpvote = (id: string) => {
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
  };

  const sortedComplaints = [...complaints].sort((a, b) => b.upvotes - a.upvotes);
  const currentDueBill = CURRENT_MAINTENANCE_BILLS.find((b) => b.status !== "Paid");
  const totalPendingAmount = PENDING_MAINTENANCE_BILLS.reduce(
    (sum, b) => sum + b.amount,
    0
  );

  return (
    <ResidentShell>
      <div className="space-y-5">
        {/* Welcome Bento Card */}
        <section className="bg-[var(--bg-surface)] rounded-[20px] border border-[var(--border-subtle)] p-5 sm:p-6">
          <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--accent-primary)]">
            Resident Overview
          </p>
          <h1 className="text-lg sm:text-xl font-semibold tracking-[-0.02em] text-[var(--text-primary)] mt-1">
            {resident?.name ?? "Resident"}
          </h1>
          {resident && (
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 tabular-nums">
              Wing {resident.wing} · Flat {resident.flatNumber} · {resident.phone}
            </p>
          )}
        </section>

        {/* Summary Metric Cards (Bento Grid) */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-[var(--bg-surface)] rounded-[18px] border border-[var(--border-subtle)] p-5 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                Current Maintenance
              </p>
              <p className="text-2xl font-semibold tracking-[-0.02em] text-[var(--text-primary)] mt-1.5 tabular-nums">
                ₹{currentDueBill ? currentDueBill.amount.toLocaleString("en-IN") : "0"}
              </p>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                {currentDueBill
                  ? `Due by ${currentDueBill.dueDate}`
                  : "All current bills paid"}
              </p>
            </div>
            <Link
              href="/resident/current-maintenance"
              className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-primary)] hover:opacity-80 transition-opacity"
            >
              <span>View Current</span>
              <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.75} />
            </Link>
          </div>

          <div className="bg-[var(--bg-surface)] rounded-[18px] border border-[var(--border-subtle)] p-5 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                Pending Maintenance
              </p>
              <p className="text-2xl font-semibold tracking-[-0.02em] text-[var(--text-primary)] mt-1.5 tabular-nums">
                ₹{totalPendingAmount.toLocaleString("en-IN")}
              </p>
              <p className="text-xs text-[var(--text-secondary)] mt-1 tabular-nums">
                {PENDING_MAINTENANCE_BILLS.length} pending{" "}
                {PENDING_MAINTENANCE_BILLS.length === 1 ? "bill" : "bills"}
              </p>
            </div>
            <Link
              href="/resident/pending-maintenance"
              className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-primary)] hover:opacity-80 transition-opacity"
            >
              <span>View Pending</span>
              <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.75} />
            </Link>
          </div>
        </section>

        {/* Resident Complaints Feed (Sorted by Most Upvoted) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
              Resident Complaints
            </h2>
            <span className="text-xs text-[var(--text-secondary)]">
              Most upvoted first
            </span>
          </div>

          <div className="space-y-3">
            {sortedComplaints.map((item) => {
              const initials = item.authorName
                .split(" ")
                .map((n) => n[0])
                .join("")
                .slice(0, 2)
                .toUpperCase();

              return (
                <article
                  key={item.id}
                  className="bg-[var(--bg-surface)] rounded-[18px] border border-[var(--border-subtle)] p-4 sm:p-5 space-y-3"
                >
                  {/* Author Header */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-primary)] flex items-center justify-center shrink-0">
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                          {item.authorName}
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                          Wing {item.wing} · Flat {item.flatNumber} · {item.createdAt}
                        </p>
                      </div>
                    </div>

                    <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-[var(--text-secondary)] shrink-0">
                      {item.category}
                    </span>
                  </div>

                  {/* Complaint Content */}
                  <div className="space-y-1.5">
                    <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                      {item.title}
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                      {item.message}
                    </p>
                  </div>

                  {/* Optional Complaint Image */}
                  {item.imageUrl && (
                    <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)]">
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        className="w-full h-48 sm:h-56 object-cover"
                        loading="lazy"
                      />
                    </div>
                  )}

                  {/* Upvote Action */}
                  <div className="pt-1 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => handleToggleUpvote(item.id)}
                      aria-pressed={item.upvotedByMe}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all duration-[180ms] active:scale-[0.96] cursor-pointer tabular-nums ${
                        item.upvotedByMe
                          ? "bg-[var(--accent-primary)] text-white border-[var(--accent-primary)]"
                          : "bg-[var(--bg-primary)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <ArrowBigUp
                        className={`w-4 h-4 ${item.upvotedByMe ? "fill-current" : ""}`}
                        strokeWidth={1.75}
                      />
                      <span>Upvote</span>
                      <span>·</span>
                      <span>{item.upvotes}</span>
                    </button>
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
