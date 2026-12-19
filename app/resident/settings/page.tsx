"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock3,
  Home,
  KeyRound,
  Loader2,
  Phone,
  ShieldCheck,
  User,
} from "lucide-react";
import ResidentShell, {
  getResidentSession,
  setResidentSession,
} from "@/components/resident/ResidentShell";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { isPhoneRegistrationEmail } from "@/lib/resident/phone";
import type { ResidentProfile, WingOption } from "@/components/resident/types";

interface RoomOption {
  id: string;
  wing: string;
  room_number: string;
  bhk: string;
  occupied_owner?: boolean;
  occupied_tenant?: boolean;
}

const inputClass =
  "w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:border-[#2563EB] transition-colors";

export default function ResidentSettingsPage() {
  const [resident, setResident] = useState<ResidentProfile | null>(null);
  const [rooms, setRooms] = useState<RoomOption[]>([]);
  const [email, setEmail] = useState("");

  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editWing, setEditWing] = useState<WingOption | "">("");
  const [editRoom, setEditRoom] = useState("");
  const [editOccupancy, setEditOccupancy] = useState<"Owner" | "Tenant" | "">("");
  const [editTwoWheeler, setEditTwoWheeler] = useState("0");
  const [editFourWheeler, setEditFourWheeler] = useState("0");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let active = true;

    async function load() {
      const local = getResidentSession();
      if (local && active) {
        setResident(local);
        setEmail(local.email || "");
        setEditName(local.name || "");
        setEditPhone(local.phone || "");
        setEditWing(local.wing || "");
        setEditRoom(local.flatNumber || "");
        setEditOccupancy(local.occupancyType || "");
        setEditTwoWheeler(String(local.twoWheelerCount ?? 0));
        setEditFourWheeler(String(local.fourWheelerCount ?? 0));
      }

      try {
        const supabase = getSupabaseBrowserClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (session) {
          const res = await fetch("/api/resident/profile", {
            headers: { Authorization: `Bearer ${session.access_token}` },
          });
          const data = res.ok ? await res.json() : null;
          if (!active) return;

          if (res.ok && data?.user) {
            const mapping = data.roomMapping?.rooms
              ? data.roomMapping
              : data.pendingRoomMapping;
            const profile: ResidentProfile = {
              name: data.user.name || "",
              phone: data.user.phone || "",
              wing: (mapping?.rooms?.wing ||
                local?.wing ||
                "") as ResidentProfile["wing"],
              flatNumber: mapping?.rooms?.room_number || "",
              authMethod: "Google",
              approved: data.roomMapping?.approved === true,
              occupancyType: mapping?.occupancy_type as
                | "Owner"
                | "Tenant"
                | undefined,
              email: data.user.email,
              twoWheelerCount: Number(data.user.two_wheeler_count ?? 0),
              fourWheelerCount: Number(data.user.four_wheeler_count ?? 0),
            };
            setResidentSession(profile);
            setResident(profile);
            setEmail(data.user.email || "");
            setEditName(profile.name);
            setEditPhone(profile.phone);
            setEditWing(profile.wing);
            setEditRoom(profile.flatNumber);
            setEditOccupancy(profile.occupancyType || "");
            setEditTwoWheeler(String(profile.twoWheelerCount ?? 0));
            setEditFourWheeler(String(profile.fourWheelerCount ?? 0));
          }

          if (Array.isArray(data?.wingsRooms)) {
            setRooms(data.wingsRooms);
          }
        }
      } catch {
        // Local session is still usable as a fallback.
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, []);

  const availableWings = useMemo(() => {
    const fromRooms = Array.from(new Set(rooms.map((r) => r.wing))).sort();
    return (fromRooms.length > 0
      ? fromRooms
      : ["A", "B", "C"]) as WingOption[];
  }, [rooms]);

  const availableRoomsForWing = useMemo(
    () =>
      rooms.filter((r) => {
        if (r.wing !== editWing) return false;
        const isOwnRoom =
          resident?.wing === r.wing && resident?.flatNumber === r.room_number;
        if (isOwnRoom) return true;
        if (!editOccupancy) return !(r.occupied_owner && r.occupied_tenant);
        if (editOccupancy === "Owner") return !r.occupied_owner;
        return !r.occupied_tenant;
      }),
    [rooms, editWing, editOccupancy, resident?.wing, resident?.flatNumber]
  );

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setError("");
    setSuccess("");

    if (editName.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }
    if (!/^[0-9]{10}$/.test(editPhone.trim())) {
      setError("Please enter a valid 10-digit phone number.");
      return;
    }
    if (!editWing) {
      setError("Please select your wing.");
      return;
    }
    if (!editRoom) {
      setError("Please select your flat / room.");
      return;
    }
    if (!editOccupancy) {
      setError("Please select whether you are the Owner or a Tenant.");
      return;
    }
    const twoWheelers = Number(editTwoWheeler);
    const fourWheelers = Number(editFourWheeler);
    if (!Number.isInteger(twoWheelers) || twoWheelers < 0 || twoWheelers > 50) {
      setError("Enter a valid two-wheeler count between 0 and 50.");
      return;
    }
    if (!Number.isInteger(fourWheelers) || fourWheelers < 0 || fourWheelers > 50) {
      setError("Enter a valid four-wheeler count between 0 and 50.");
      return;
    }

    setSaving(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        // Legacy local-only session fallback.
        if (!resident) {
          setError("Please sign in again to save your profile.");
          return;
        }
        const legacyUpdated: ResidentProfile = {
          ...resident,
          name: editName.trim(),
          phone: editPhone.trim(),
          wing: editWing,
          flatNumber: editRoom,
          occupancyType: editOccupancy,
          twoWheelerCount: twoWheelers,
          fourWheelerCount: fourWheelers,
        };
        setResidentSession(legacyUpdated);
        setResident(legacyUpdated);
        setSuccess("Profile details updated.");
        return;
      }

      const res = await fetch("/api/resident/profile", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          name: editName.trim(),
          phone: editPhone.trim(),
          wing: editWing,
          room_number: editRoom,
          occupancy_type: editOccupancy,
          two_wheeler_count: twoWheelers,
          four_wheeler_count: fourWheelers,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not save your profile. Please try again.");
        return;
      }

      const mapping = data.roomMapping?.rooms
        ? data.roomMapping
        : data.pendingRoomMapping;
      const updated: ResidentProfile = {
        name: data.user.name,
        phone: data.user.phone || "",
        wing: (mapping?.rooms?.wing || editWing) as ResidentProfile["wing"],
        flatNumber: mapping?.rooms?.room_number || editRoom,
        authMethod: "Google",
        approved: data.roomMapping?.approved === true,
        occupancyType: (mapping?.occupancy_type || editOccupancy) as
          | "Owner"
          | "Tenant",
        email: data.user.email,
        twoWheelerCount: Number(data.user.two_wheeler_count ?? twoWheelers),
        fourWheelerCount: Number(data.user.four_wheeler_count ?? fourWheelers),
      };
      setResidentSession(updated);
      setResident(updated);
      setEditName(updated.name);
      setEditPhone(updated.phone);
      setEditWing(updated.wing);
      setEditRoom(updated.flatNumber);
      setEditOccupancy(updated.occupancyType || editOccupancy);
      setEditTwoWheeler(String(updated.twoWheelerCount ?? twoWheelers));
      setEditFourWheeler(String(updated.fourWheelerCount ?? fourWheelers));
      setSuccess(
        updated.approved
          ? "Profile details updated."
          : "Profile changes saved. Your profile is pending admin approval."
      );
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const initials = (editName || resident?.name || "R")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const isApproved = resident?.approved === true;

  return (
    <ResidentShell>
      <div
        className="max-w-2xl mx-auto space-y-5 sm:space-y-6 text-slate-900"
        style={{ colorScheme: "light" }}
      >
        {/* Page Header + Resident Identity Summary Card */}
        <section className="bg-white rounded-[20px] border border-slate-200 p-5 sm:p-6 shadow-xs flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-[#2563EB] text-white font-semibold text-sm flex items-center justify-center shrink-0 shadow-xs">
              {initials}
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-semibold tracking-[-0.02em] text-slate-900 truncate">
                {editName || "Resident Profile"}
              </h1>
              <p className="text-xs text-slate-600 mt-0.5 tabular-nums truncate">
                {editWing ? `Wing ${editWing} • ` : ""}
                {editRoom ? `Flat ${editRoom}` : "No flat selected"}
                {editPhone ? ` • ${editPhone}` : ""}
              </p>
              {email && !isPhoneRegistrationEmail(email) && (
                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                  {email}
                </p>
              )}
            </div>
          </div>

          <span
            className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium shrink-0 ${
              isApproved
                ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                : "bg-amber-50 border-amber-200 text-amber-700"
            }`}
          >
            {isApproved ? (
              <>
                <ShieldCheck className="w-3.5 h-3.5" />
                Approved Resident
              </>
            ) : (
              <>
                <Clock3 className="w-3.5 h-3.5" />
                Pending Approval
              </>
            )}
          </span>
        </section>

        {!isApproved && !loading && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800 flex items-start gap-2">
            <Clock3 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {isApproved
                ? "Your account is approved. Flat and occupancy are locked; you can update contact details and vehicle counts."
                : "Your profile is waiting for admin approval. You can edit your details while pending approval."}
            </span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-sm font-medium text-red-700"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Card: Personal & Flat Details */}
        <form
          onSubmit={handleSaveProfile}
          className="bg-white rounded-[20px] border border-slate-200 p-5 sm:p-6 space-y-4 shadow-xs"
        >
          <div className="pb-3 border-b border-slate-200">
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-slate-900">
              Edit Profile
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Update your contact information and society flat assignment
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Full Name */}
            <div>
              <label
                htmlFor="settings-name"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Full Name <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="settings-name"
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Enter full name"
                  className={`${inputClass} pl-10`}
                />
              </div>
            </div>

            {/* Phone Number */}
            <div>
              <label
                htmlFor="settings-phone"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Phone Number <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="settings-phone"
                  type="tel"
                  required
                  inputMode="numeric"
                  maxLength={10}
                  value={editPhone}
                  onChange={(e) => {
                    const next = e.target.value.replace(/\D/g, "").slice(0, 10);
                    setEditPhone(next);
                  }}
                  placeholder="Enter 10-digit mobile number"
                  className={`${inputClass} pl-10 tabular-nums`}
                />
              </div>
            </div>
          </div>

          {/* Wing & Flat */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Wing <span className="text-red-500">*</span>
              </label>
              <div
                role="group"
                aria-label="Select Wing"
                className="grid grid-cols-3 gap-2"
              >
                {availableWings.map((w) => {
                  const active = editWing === w;
                  return (
                    <button
                      key={w}
                      type="button"
                      onClick={() => {
                        setError("");
                        setSuccess("");
                        setEditWing(w);
                        setEditRoom("");
                      }}
                      aria-pressed={active}
                      className={`min-h-[44px] text-sm font-semibold rounded-xl border transition-all duration-150 active:scale-[0.97] cursor-pointer ${
                        active
                          ? "bg-[#2563EB] text-white border-[#2563EB] shadow-xs"
                          : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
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
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Flat / Room <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Home className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  id="settings-flat"
                  required
                  value={editRoom}
                  onChange={(e) => setEditRoom(e.target.value)}
                  className={`${inputClass} pl-10`}
                >
                  <option value="" disabled>
                    Select flat / room
                  </option>
                  {availableRoomsForWing.length > 0 ? (
                    availableRoomsForWing.map((room) => (
                      <option key={room.id} value={room.room_number}>
                        Flat {room.room_number} ({room.bhk})
                      </option>
                    ))
                  ) : (
                    editRoom && (
                      <option value={editRoom}>Flat {editRoom}</option>
                    )
                  )}
                </select>
              </div>
            </div>
          </div>

          {/* Owner / Tenant */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              I am the <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-2 gap-3 max-w-sm">
              {(["Owner", "Tenant"] as const).map((type) => {
                const active = editOccupancy === type;
                return (
                  <button
                    key={type}
                    type="button"
                    disabled={isApproved}
                    onClick={() => {
                      if (isApproved) return;
                      setError("");
                      setSuccess("");
                      setEditOccupancy(type);
                    }}
                    aria-pressed={active}
                    className={`min-h-[44px] inline-flex items-center justify-center gap-2 text-sm font-semibold rounded-xl border transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:cursor-not-allowed disabled:opacity-70 ${
                      active
                        ? "bg-[#DBEAFE] text-[#1D4ED8] border-[#2563EB]"
                        : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <KeyRound className="w-4 h-4" />
                    {type}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Vehicle Counts */}
          <div>
            <p className="block text-xs font-medium text-slate-700 mb-1.5">
              Vehicle Counts <span className="text-red-500">*</span>
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="settings-two-wheelers"
                  className="block text-xs font-medium text-slate-600 mb-1.5"
                >
                  Two-Wheeler Count
                </label>
                <input
                  id="settings-two-wheelers"
                  type="number"
                  required
                  min={0}
                  max={50}
                  step={1}
                  inputMode="numeric"
                  value={editTwoWheeler}
                  onChange={(e) => {
                    setError("");
                    setSuccess("");
                    setEditTwoWheeler(e.target.value);
                  }}
                  className={inputClass}
                />
              </div>
              <div>
                <label
                  htmlFor="settings-four-wheelers"
                  className="block text-xs font-medium text-slate-600 mb-1.5"
                >
                  Four-Wheeler Count
                </label>
                <input
                  id="settings-four-wheelers"
                  type="number"
                  required
                  min={0}
                  max={50}
                  step={1}
                  inputMode="numeric"
                  value={editFourWheeler}
                  onChange={(e) => {
                    setError("");
                    setSuccess("");
                    setEditFourWheeler(e.target.value);
                  }}
                  className={inputClass}
                />
              </div>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500">
              These counts are stored with your resident details and are visible
              to the Admin and Super Admin.
            </p>
          </div>

          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <button
              type="submit"
              disabled={saving || loading}
              className="w-full sm:w-auto min-h-[42px] px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-semibold shadow-xs transition-all cursor-pointer inline-flex items-center justify-center gap-2"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {saving ? "Saving..." : "Save Profile"}
            </button>

            {success && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{success}</span>
              </span>
            )}
          </div>
        </form>

        <div className="flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-4 py-3 text-xs text-slate-600">
          <Building2 className="w-4 h-4 text-[#2563EB] shrink-0" />
          <span>
            You can sign in to the resident portal using your phone number and
            password, or with Google if you signed up using Google.
          </span>
        </div>
      </div>
    </ResidentShell>
  );
}
