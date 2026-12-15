"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Building2,
  User,
  Phone,
  Home,
  ArrowRight,
  Loader2,
  LogOut,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { ResidentProfile, WingOption } from "./types";

interface WingRoomItem {
  id: string;
  wing: string;
  room_number: string;
  floor: number;
  bhk: string;
  is_occupied: boolean;
}

interface ResidentAuthProps {
  onAuthSuccess: (profile: ResidentProfile) => void;
}

type AuthStep = "loading" | "auth" | "onboarding";

export default function ResidentAuth({ onAuthSuccess }: ResidentAuthProps) {
  const [step, setStep] = useState<AuthStep>("loading");
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [wing, setWing] = useState("");
  const [roomNumber, setRoomNumber] = useState("");
  const [occupancyType, setOccupancyType] = useState<"Owner" | "Rent">("Owner");
  const [wingsRooms, setWingsRooms] = useState<WingRoomItem[]>([]);

  useEffect(() => {
    let mounted = true;
    const supabase = getSupabaseBrowserClient();

    async function syncSession() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!mounted) return;

        if (!session) {
          setStep("auth");
          return;
        }

        setAccessToken(session.access_token);
        const res = await fetch("/api/resident/profile", {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        });
        const data = await res.json();

        if (!mounted) return;

        if (!res.ok) {
          setErrorMsg(data.error || "Failed to load resident profile.");
          setStep("auth");
          return;
        }

        const rooms: WingRoomItem[] = data.wingsRooms ?? [];
        setWingsRooms(rooms);

        if (
          data.user?.profile_completed &&
          data.roomMapping?.wings_rooms?.wing &&
          data.roomMapping?.wings_rooms?.room_number
        ) {
          onAuthSuccess({
            name: data.user.name,
            phone: data.user.phone,
            wing: data.roomMapping.wings_rooms.wing as WingOption,
            flatNumber: data.roomMapping.wings_rooms.room_number,
            authMethod: "Google",
          });
          return;
        }

        // Always require Name, Phone, Wing, Room selection after Google Sign-In
        setEmail(data.user?.email || session.user.email || "");
        setName(data.user?.name || session.user.user_metadata?.full_name || "");
        setPhone(data.user?.phone || "");

        const uniqueWings = Array.from(new Set(rooms.map((r) => r.wing)));
        if (uniqueWings.length > 0) {
          const defaultWing = uniqueWings[0];
          setWing(defaultWing);
          const firstRoom = rooms.find((r) => r.wing === defaultWing);
          if (firstRoom) setRoomNumber(firstRoom.room_number);
        }

        setStep("onboarding");
      } catch {
        if (mounted) {
          setErrorMsg("Unable to verify Google session.");
          setStep("auth");
        }
      }
    }

    syncSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        syncSession();
      } else if (mounted) {
        setAccessToken(null);
        setStep("auth");
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [onAuthSuccess]);

  const availableWings = useMemo(
    () => Array.from(new Set(wingsRooms.map((r) => r.wing))).sort(),
    [wingsRooms]
  );

  const availableRoomsForWing = useMemo(
    () => wingsRooms.filter((r) => r.wing === wing),
    [wingsRooms, wing]
  );

  const handleGoogleSignIn = async () => {
    if (isGoogleLoading || isSubmitting) return;
    setErrorMsg(null);
    setIsGoogleLoading(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/resident`,
          queryParams: {
            prompt: "select_account",
          },
        },
      });
      if (error) {
        setErrorMsg(error.message);
        setIsGoogleLoading(false);
      }
    } catch {
      setErrorMsg("Failed to start Google sign-in.");
      setIsGoogleLoading(false);
    }
  };

  const handleSignOut = async () => {
    const supabase = getSupabaseBrowserClient();
    await supabase.auth.signOut();
    setAccessToken(null);
    setStep("auth");
  };

  const handleOnboardingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !accessToken) return;
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/resident/profile", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          wing,
          room_number: roomNumber,
          occupancy_type: occupancyType,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to save resident profile.");
        return;
      }

      onAuthSuccess({
        name: data.user.name,
        phone: data.user.phone,
        wing: data.roomMapping.wings_rooms.wing as WingOption,
        flatNumber: data.roomMapping.wings_rooms.room_number,
        authMethod: "Google",
      });
    } catch {
      setErrorMsg("Unable to complete registration. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md px-4">
        <div className="flex justify-center">
          <div className="w-12 h-12 rounded-2xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-600/20">
            <Building2 className="w-6 h-6 text-white" />
          </div>
        </div>
        <h2 className="mt-4 text-center text-2xl font-bold tracking-tight text-slate-900">
          Anmol Ratan Resident Portal
        </h2>
        <p className="mt-1.5 text-center text-sm text-slate-600">
          {step === "onboarding"
            ? "Complete your resident profile & select your flat"
            : "Sign in with Google to access your society portal"}
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4">
        <div className="bg-white py-8 px-6 shadow-xl shadow-slate-200/60 sm:rounded-2xl sm:px-10 border border-slate-100">
          {errorMsg && (
            <div className="mb-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
              {errorMsg}
            </div>
          )}

          {step === "loading" && (
            <div className="flex flex-col items-center justify-center py-10 gap-3">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
              <p className="text-sm text-slate-500">Checking your session...</p>
            </div>
          )}

          {step === "auth" && (
            <div className="space-y-5">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isGoogleLoading}
                className="w-full flex items-center justify-center gap-3 px-4 py-3 border border-slate-300 rounded-xl shadow-sm bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60 transition cursor-pointer"
              >
                {isGoogleLoading ? (
                  <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
                ) : (
                  <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                )}
                <span>Continue with Google</span>
              </button>

              <p className="text-xs text-center text-slate-500">
                Resident accounts use Google Sign-In. After signing in, you will
                enter your Name, Phone Number, and select your Wing &amp; Room.
              </p>
            </div>
          )}

          {step === "onboarding" && (
            <form onSubmit={handleOnboardingSubmit} className="space-y-4">
              {email && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-600 flex items-center justify-between">
                  <span>Signed in as <strong>{email}</strong></span>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Switch
                  </button>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Full Name *
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Phone Number *
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. 9876543210"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {availableWings.length === 0 ? (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800">
                  No Wings or Rooms have been configured yet by the SuperAdmin.
                  Please contact your society administrator.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Wing *
                    </label>
                    <select
                      required
                      value={wing}
                      onChange={(e) => {
                        const nextWing = e.target.value;
                        setWing(nextWing);
                        const first = wingsRooms.find((r) => r.wing === nextWing);
                        setRoomNumber(first ? first.room_number : "");
                      }}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      {availableWings.map((w) => (
                        <option key={w} value={w}>
                          Wing {w}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Room / Flat *
                    </label>
                    <div className="relative">
                      <Home className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <select
                        required
                        value={roomNumber}
                        onChange={(e) => setRoomNumber(e.target.value)}
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        {availableRoomsForWing.map((r) => (
                          <option key={r.id} value={r.room_number}>
                            {r.room_number} ({r.bhk})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Occupancy Type *
                </label>
                <div className="grid grid-cols-2 gap-3">
                  {(["Owner", "Rent"] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setOccupancyType(type)}
                      className={`py-2.5 px-3 rounded-xl border text-sm font-medium transition cursor-pointer ${
                        occupancyType === type
                          ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                          : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || availableWings.length === 0}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm disabled:opacity-60 transition cursor-pointer"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <span>Complete Registration</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
