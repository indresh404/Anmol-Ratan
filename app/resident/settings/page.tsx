"use client";

import { useEffect, useState } from "react";
import {
  User,
  Phone,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  ShieldCheck,
  Building2,
  AlertCircle,
} from "lucide-react";
import ResidentShell, {
  getResidentSession,
  setResidentSession,
} from "@/components/resident/ResidentShell";
import type { ResidentProfile, WingOption } from "@/components/resident/types";

export default function ResidentSettingsPage() {
  const [resident, setResident] = useState<ResidentProfile | null>(null);

  // Profile state
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editWing, setEditWing] = useState<WingOption>("A");
  const [editFlat, setEditFlat] = useState("");
  const [profileSaved, setProfileSaved] = useState(false);

  // Password state
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSaved, setPasswordSaved] = useState(false);

  useEffect(() => {
    const profile = getResidentSession();
    if (profile) {
      setResident(profile);
      setEditName(profile.name);
      setEditPhone(profile.phone);
      setEditWing(profile.wing);
      setEditFlat(profile.flatNumber);
    }
  }, []);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resident) return;

    const updated: ResidentProfile = {
      ...resident,
      name: editName.trim() || resident.name,
      phone: editPhone.trim() || resident.phone,
      wing: editWing,
      flatNumber: editFlat.trim().toUpperCase() || resident.flatNumber,
    };

    setResidentSession(updated);
    setResident(updated);
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2400);
  };

  // Password strength calculation (0 to 3)
  const getPasswordStrength = (pwd: string) => {
    if (!pwd) return 0;
    let score = 0;
    if (pwd.length >= 6) score += 1;
    if (pwd.length >= 8 && /[0-9]/.test(pwd)) score += 1;
    if (/[^A-Za-z0-9]/.test(pwd) || (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd))) {
      score += 1;
    }
    return score;
  };

  const strength = getPasswordStrength(newPassword);
  const strengthLabels = ["", "Weak", "Good", "Strong"];

  const handleSavePassword = (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);

    if (newPassword.length < 6) {
      setPasswordError("Password must be at least 6 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Passwords do not match.");
      return;
    }

    if (resident) {
      const updatedWithPassword = {
        ...resident,
        password: newPassword,
      } as ResidentProfile;
      setResidentSession(updatedWithPassword);
      setResident(updatedWithPassword);
    }

    setNewPassword("");
    setConfirmPassword("");
    setPasswordSaved(true);
    setTimeout(() => setPasswordSaved(false), 2600);
  };

  const initials = (editName || resident?.name || "R")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <ResidentShell>
      <div className="max-w-2xl mx-auto space-y-5 sm:space-y-6">
        {/* Page Header + Resident Identity Summary Card */}
        <section className="bg-[var(--bg-surface)] rounded-[20px] border border-[var(--border-subtle)] p-5 sm:p-6 shadow-2xs flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-[var(--accent-primary)] text-white font-semibold text-sm flex items-center justify-center shrink-0 shadow-xs">
              {initials}
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-semibold tracking-[-0.02em] text-[var(--text-primary)] truncate">
                {editName || "Resident Profile"}
              </h1>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums truncate">
                Wing {editWing} · Flat {editFlat || "—"} ·{" "}
                {editPhone || "No phone set"}
              </p>
            </div>
          </div>

          <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] shrink-0">
            <Building2 className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            <span>Verified Resident</span>
          </span>
        </section>

        {/* Card 1: Personal & Flat Details */}
        <form
          onSubmit={handleSaveProfile}
          className="bg-[var(--bg-surface)] rounded-[20px] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-4 shadow-2xs"
        >
          <div className="pb-3 border-b border-[var(--border-subtle)]">
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
              Personal &amp; Unit Details
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Update your contact information and society flat assignment
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Full Name */}
            <div>
              <label
                htmlFor="settings-name"
                className="block text-xs font-medium text-[var(--text-primary)] mb-1.5"
              >
                Full Name
              </label>
              <div className="relative">
                <User
                  className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.75}
                />
                <input
                  id="settings-name"
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Enter full name"
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)]/45 text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent-primary)] transition-colors"
                />
              </div>
            </div>

            {/* Phone Number */}
            <div>
              <label
                htmlFor="settings-phone"
                className="block text-xs font-medium text-[var(--text-primary)] mb-1.5"
              >
                Phone Number
              </label>
              <div className="relative">
                <Phone
                  className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.75}
                />
                <input
                  id="settings-phone"
                  type="tel"
                  required
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="Enter mobile number"
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)]/45 text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent-primary)] transition-colors tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Wing & Flat Number */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                Wing
              </label>
              <div
                role="group"
                aria-label="Select Wing"
                className="grid grid-cols-3 gap-2"
              >
                {(["A", "B", "C"] as WingOption[]).map((w) => {
                  const active = editWing === w;
                  return (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setEditWing(w)}
                      aria-pressed={active}
                      className={`min-h-[44px] text-sm font-semibold rounded-xl border transition-all duration-150 active:scale-[0.96] cursor-pointer ${
                        active
                          ? "bg-[var(--accent-primary)] text-white border-[var(--accent-primary)] shadow-2xs"
                          : "bg-[var(--bg-primary)]/45 text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-primary)]"
                      }`}
                    >
                      Wing {w}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="settings-flat"
                className="block text-xs font-medium text-[var(--text-primary)] mb-1.5"
              >
                Flat Number
              </label>
              <input
                id="settings-flat"
                type="text"
                required
                value={editFlat}
                onChange={(e) => setEditFlat(e.target.value)}
                placeholder="e.g. 104"
                className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)]/45 text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent-primary)] transition-colors tabular-nums uppercase"
              />
            </div>
          </div>

          {/* Profile Save Footer */}
          <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
            <button
              type="submit"
              className="w-full sm:w-auto min-h-[42px] px-5 py-2.5 rounded-xl bg-[var(--accent-primary)] text-white text-xs sm:text-sm font-semibold shadow-2xs hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer"
            >
              Save Profile Changes
            </button>

            {profileSaved && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Profile details updated</span>
              </span>
            )}
          </div>
        </form>

        {/* Card 2: Set / Update Account Password */}
        <form
          onSubmit={handleSavePassword}
          className="bg-[var(--bg-surface)] rounded-[20px] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-4 shadow-2xs"
        >
          <div className="pb-3 border-b border-[var(--border-subtle)] flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className="w-4 h-4 text-[var(--accent-primary)]"
                  strokeWidth={2}
                />
                <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                  Set Password
                </h2>
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Create or update a login password for your resident portal
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* New Password */}
            <div>
              <label
                htmlFor="settings-new-password"
                className="block text-xs font-medium text-[var(--text-primary)] mb-1.5"
              >
                New Password
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.75}
                />
                <input
                  id="settings-new-password"
                  type={showNewPassword ? "text" : "password"}
                  required
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (passwordError) setPasswordError(null);
                  }}
                  placeholder="Min. 6 characters"
                  autoComplete="new-password"
                  className="w-full min-h-[44px] pl-10 pr-10 py-2.5 text-base sm:text-sm rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)]/45 text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent-primary)] transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  aria-label={
                    showNewPassword ? "Hide new password" : "Show new password"
                  }
                  className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  {showNewPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>

              {/* Password Strength Indicator */}
              {newPassword.length > 0 && (
                <div className="mt-2 space-y-1">
                  <div className="grid grid-cols-3 gap-1.5">
                    {[1, 2, 3].map((level) => (
                      <span
                        key={level}
                        className={`h-1 rounded-full transition-colors duration-200 ${
                          strength >= level
                            ? strength === 1
                              ? "bg-red-500"
                              : strength === 2
                              ? "bg-amber-500"
                              : "bg-emerald-500"
                            : "bg-[var(--border-subtle)]"
                        }`}
                      />
                    ))}
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Strength:{" "}
                    <span className="font-semibold text-[var(--text-primary)]">
                      {strengthLabels[strength]}
                    </span>
                  </p>
                </div>
              )}
            </div>

            {/* Confirm Password */}
            <div>
              <label
                htmlFor="settings-confirm-password"
                className="block text-xs font-medium text-[var(--text-primary)] mb-1.5"
              >
                Confirm Password
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.75}
                />
                <input
                  id="settings-confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  required
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (passwordError) setPasswordError(null);
                  }}
                  placeholder="Re-enter password"
                  autoComplete="new-password"
                  className="w-full min-h-[44px] pl-10 pr-10 py-2.5 text-base sm:text-sm rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)]/45 text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent-primary)] transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={
                    showConfirmPassword
                      ? "Hide confirm password"
                      : "Show confirm password"
                  }
                  className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Inline Error Feedback */}
          {passwordError && (
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{passwordError}</span>
            </div>
          )}

          {/* Password Save Footer */}
          <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
            <button
              type="submit"
              className="w-full sm:w-auto min-h-[42px] px-5 py-2.5 rounded-xl bg-[var(--text-primary)] text-[var(--bg-surface)] text-xs sm:text-sm font-semibold hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer"
            >
              Update Password
            </button>

            {passwordSaved && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Password updated successfully</span>
              </span>
            )}
          </div>
        </form>
      </div>
    </ResidentShell>
  );
}