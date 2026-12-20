"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bike,
  Building2,
  Car,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Home,
  KeyRound,
  Loader2,
  LogOut,
  Phone,
  ShieldCheck,
  User,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { isPlausiblePhoneInput } from "@/lib/resident/phone";
import type { ResidentProfile, WingOption } from "./types";

interface WingRoomItem {
  id: string;
  wing: string;
  room_number: string;
  bhk: string;
  occupied_owner?: boolean;
  occupied_tenant?: boolean;
}

interface ResidentAuthProps {
  onAuthSuccess: (profile: ResidentProfile) => void;
}

type AuthStep = "loading" | "auth" | "onboarding";

const ONBOARDING_STEPS = [
  { id: 1, label: "Full Name" },
  { id: 2, label: "Phone Number" },
  { id: 3, label: "Select Wing" },
  { id: 4, label: "Owner / Tenant" },
  { id: 5, label: "Select Flat" },
  { id: 6, label: "Vehicle Counts" },
] as const;

const inputClass =
  "w-full pl-10 pr-3.5 py-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:border-[#2563EB] transition shadow-xs";

export default function ResidentAuth({ onAuthSuccess }: ResidentAuthProps) {
  const [step, setStep] = useState<AuthStep>("loading");
  const [wizardStep, setWizardStep] = useState(1);
  const [sessionRefreshKey, setSessionRefreshKey] = useState(0);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isAuthSubmitting, setIsAuthSubmitting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [authView, setAuthView] = useState<"signin" | "register">("signin");
  const [authPhone, setAuthPhone] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authConfirmPassword, setAuthConfirmPassword] = useState("");
  const [showAuthPassword, setShowAuthPassword] = useState(false);

  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [wing, setWing] = useState<WingOption | "">("");
  const [roomNumber, setRoomNumber] = useState("");
  const [occupancyType, setOccupancyType] = useState<"Owner" | "Tenant" | null>(
    null
  );
  const [twoWheelerCount, setTwoWheelerCount] = useState("0");
  const [fourWheelerCount, setFourWheelerCount] = useState("0");
  const [registrationSubmitted, setRegistrationSubmitted] = useState(false);
  const [wingsRooms, setWingsRooms] = useState<WingRoomItem[]>([]);
  const initializedRef = useRef(false);
  const onboardingStartedRef = useRef(false);
  const registrationSubmittedRef = useRef(false);
  const onAuthSuccessRef = useRef(onAuthSuccess);
  onAuthSuccessRef.current = onAuthSuccess;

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
        const currentMapping = data.roomMapping?.rooms
          ? data.roomMapping
          : data.pendingRoomMapping;

        if (
          data.user?.profile_completed &&
          currentMapping?.rooms?.wing &&
          currentMapping?.rooms?.room_number
        ) {
          // Don't kick the user out while they are actively filling the form.
          if (onboardingStartedRef.current) {
            return;
          }
          onAuthSuccessRef.current({
            name: data.user.name,
            phone: data.user.phone,
            wing: currentMapping.rooms.wing as WingOption,
            flatNumber: currentMapping.rooms.room_number,
            authMethod: "Google",
            approved: data.roomMapping?.approved === true,
            occupancyType: currentMapping.occupancy_type as
              | "Owner"
              | "Tenant"
              | undefined,
            email: data.user.email,
            twoWheelerCount: Number(data.user?.two_wheeler_count ?? 0),
            fourWheelerCount: Number(data.user?.four_wheeler_count ?? 0),
          });
          return;
        }

        if (!onboardingStartedRef.current) {
          setEmail(data.user?.email || session.user.email || "");
          setName(data.user?.name || session.user.user_metadata?.full_name || "");
          setPhone(data.user?.phone || "");
          setTwoWheelerCount(String(data.user?.two_wheeler_count ?? 0));
          setFourWheelerCount(String(data.user?.four_wheeler_count ?? 0));

          if (currentMapping?.rooms?.wing && currentMapping?.rooms?.room_number) {
            setWing(currentMapping.rooms.wing as WingOption);
            setRoomNumber(currentMapping.rooms.room_number);
            setOccupancyType(
              (currentMapping.occupancy_type as "Owner" | "Tenant") || null
            );
          } else {
            setWing("");
            setRoomNumber("");
            setOccupancyType(null);
          }
          setWizardStep(1);
        }
        onboardingStartedRef.current = true;
        setStep("onboarding");
      } catch {
        if (mounted) {
          setErrorMsg("Unable to verify your Google session. Please try again.");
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
  }, [sessionRefreshKey]);

  useEffect(() => {
    if (!accessToken || step !== "onboarding" || !registrationSubmitted) return;
    let active = true;
    let inFlight = false;

    const interval = setInterval(() => {
      if (!active || document.visibilityState !== "visible" || inFlight) return;
      inFlight = true;
      fetch("/api/resident/registration-status", {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      })
        .then(async (res) => ({ ok: res.ok, data: await res.json() }))
        .then(({ ok, data }) => {
          if (!active || !ok || !registrationSubmittedRef.current) return;
          if (data?.status === "Approved") {
            clearInterval(interval);
            onAuthSuccess({
              name: name || "Resident",
              phone: phone || "",
              wing: (wing as WingOption) || "A",
              flatNumber: roomNumber || "101",
              authMethod: "Google",
              approved: true,
              occupancyType: occupancyType || undefined,
              email,
              twoWheelerCount: Number(twoWheelerCount || 0),
              fourWheelerCount: Number(fourWheelerCount || 0),
            });
          } else if (data?.status === "Rejected") {
            clearInterval(interval);
            setErrorMsg(
              data.rejection_reason
                ? `Your registration request was rejected: ${data.rejection_reason}`
                : "Your registration request was rejected by the Admin."
            );
          }
        })
        .catch(() => {})
        .finally(() => {
          inFlight = false;
        });
    }, 4000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [
    accessToken,
    step,
    registrationSubmitted,
    name,
    phone,
    wing,
    roomNumber,
    occupancyType,
    email,
    twoWheelerCount,
    fourWheelerCount,
    onAuthSuccess,
  ]);

  const availableWings = useMemo(
    () => Array.from(new Set(wingsRooms.map((r) => r.wing))).sort(),
    [wingsRooms]
  );

  const availableRoomsForWing = useMemo(
    () =>
      wingsRooms.filter((r) => {
        if (r.wing !== wing) return false;
        const selectedIsCurrent = false;
        if (selectedIsCurrent) return true;
        if (!occupancyType) return !(r.occupied_owner && r.occupied_tenant);
        if (occupancyType === "Owner") return !r.occupied_owner;
        return !r.occupied_tenant;
      }),
    [wingsRooms, wing, occupancyType]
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
    registrationSubmittedRef.current = false;
    setRegistrationSubmitted(false);
    setAccessToken(null);
    setStep("auth");
  };

  const switchAuthView = (view: "signin" | "register") => {
    setAuthView(view);
    setAuthPassword("");
    setAuthConfirmPassword("");
    setShowAuthPassword(false);
    setErrorMsg(null);
  };

  const handlePhoneSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAuthSubmitting || isGoogleLoading) return;
    setErrorMsg(null);

    if (!isPlausiblePhoneInput(authPhone)) {
      setErrorMsg("Please enter a valid 10-digit phone number.");
      return;
    }
    if (!authPassword) {
      setErrorMsg("Please enter your password.");
      return;
    }

    setIsAuthSubmitting(true);
    try {
      const res = await fetch("/api/resident/auth/phone-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: authPhone.trim(), password: authPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Invalid phone number or password.");
        return;
      }
      setAuthPassword("");
      setStep("loading");
      setSessionRefreshKey((key) => key + 1);
    } catch {
      setErrorMsg("Unable to sign in right now. Please try again.");
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const handlePhoneRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAuthSubmitting || isGoogleLoading) return;
    setErrorMsg(null);

    if (!isPlausiblePhoneInput(authPhone)) {
      setErrorMsg("Please enter a valid 10-digit phone number.");
      return;
    }
    if (authPassword.length < 8) {
      setErrorMsg("Please set a password with at least 8 characters.");
      return;
    }
    if (authPassword !== authConfirmPassword) {
      setErrorMsg("Passwords do not match. Please re-enter them.");
      return;
    }

    setIsAuthSubmitting(true);
    try {
      const res = await fetch("/api/resident/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: authPhone.trim(), password: authPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Unable to create your resident account.");
        return;
      }
      setAuthPassword("");
      setAuthConfirmPassword("");
      setStep("loading");
      setSessionRefreshKey((key) => key + 1);
    } catch {
      setErrorMsg("Unable to register right now. Please try again.");
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const handleNextStep = () => {
    setErrorMsg(null);

    if (wizardStep === 1 && name.trim().length < 2) {
      setErrorMsg("Please enter your full name.");
      return;
    }
    if (wizardStep === 2 && !isPlausiblePhoneInput(phone)) {
      setErrorMsg("Please enter a valid 10-digit phone number.");
      return;
    }
    if (wizardStep === 3 && !wing) {
      setErrorMsg("Please select your wing.");
      return;
    }
    if (wizardStep === 4 && !occupancyType) {
      setErrorMsg("Please choose whether you are the Owner or a Tenant.");
      return;
    }
    if (
      wizardStep === 5 &&
      (!roomNumber ||
        !availableRoomsForWing.some((room) => room.room_number === roomNumber))
    ) {
      setErrorMsg("Please select your flat / room number.");
      return;
    }
    if (wizardStep === 6) {
      const two = Number(twoWheelerCount);
      const four = Number(fourWheelerCount);
      if (!Number.isInteger(two) || two < 0 || two > 50) {
        setErrorMsg("Enter a valid two-wheeler count between 0 and 50.");
        return;
      }
      if (!Number.isInteger(four) || four < 0 || four > 50) {
        setErrorMsg("Enter a valid four-wheeler count between 0 and 50.");
        return;
      }
    }

    setWizardStep((prev) => Math.min(ONBOARDING_STEPS.length, prev + 1));
  };

  const handleOnboardingSubmit = async () => {
    if (isSubmitting || !accessToken) return;
    setErrorMsg(null);

    if (wizardStep !== ONBOARDING_STEPS.length) {
      handleNextStep();
      return;
    }
    if (!wing || !roomNumber) {
      setErrorMsg("Please select your wing and flat / room again.");
      return;
    }
    if (!occupancyType) {
      setErrorMsg("Please choose whether you are the Owner or a Tenant.");
      return;
    }
    const two = Number(twoWheelerCount);
    const four = Number(fourWheelerCount);
    if (!Number.isInteger(two) || two < 0 || two > 50) {
      setErrorMsg("Enter a valid two-wheeler count between 0 and 50.");
      return;
    }
    if (!Number.isInteger(four) || four < 0 || four > 50) {
      setErrorMsg("Enter a valid four-wheeler count between 0 and 50.");
      return;
    }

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
          two_wheeler_count: two,
          four_wheeler_count: four,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to save resident profile.");
        return;
      }

      registrationSubmittedRef.current = true;
      setRegistrationSubmitted(true);
      onAuthSuccess({
        name: data.user.name,
        phone: data.user.phone,
        wing: data.pendingRoomMapping.rooms.wing as WingOption,
        flatNumber: data.pendingRoomMapping.rooms.room_number,
        authMethod: "Google",
        approved: data.pendingRoomMapping.approved === true,
        occupancyType: data.pendingRoomMapping.occupancy_type as "Owner" | "Tenant",
        email: data.user.email,
        twoWheelerCount: Number(data.user.two_wheeler_count ?? two),
        fourWheelerCount: Number(data.user.four_wheeler_count ?? four),
      });
    } catch {
      setErrorMsg("Unable to complete registration. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const progressPercent = (wizardStep / ONBOARDING_STEPS.length) * 100;

  return (
    <div
      className="min-h-screen bg-[#F1F5F9] text-slate-900 flex flex-col justify-center py-8 px-4 sm:px-6 lg:px-8"
      style={{ colorScheme: "light" }}
    >
      <div className="mx-auto w-full max-w-lg">
        <div className="flex flex-col items-center text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#2563EB] flex items-center justify-center shadow-lg shadow-blue-600/20">
            <Building2 className="w-6 h-6 text-white" />
          </div>
          <h2 className="mt-4 text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Anmol Ratan Resident Portal
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 max-w-md">
            {step === "onboarding"
              ? `Step ${wizardStep} of ${ONBOARDING_STEPS.length}: ${
                  ONBOARDING_STEPS[wizardStep - 1].label
                }`
              : "Sign in or register with your phone number to continue"}
          </p>
        </div>

        <div className="mt-6 w-full">
          <div className="bg-white py-6 px-5 sm:py-8 sm:px-8 shadow-xl shadow-slate-200/70 rounded-2xl border border-slate-200">
            {errorMsg && (
              <div
                role="alert"
                className="mb-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {step === "loading" && (
              <div className="flex flex-col items-center justify-center py-10 gap-3">
                <Loader2 className="w-6 h-6 animate-spin text-[#2563EB]" />
                <p className="text-sm text-slate-600">
                  Checking your session...
                </p>
              </div>
            )}

            {step === "auth" && (
              <div className="space-y-5">
                <div className="rounded-xl bg-[#DBEAFE] border border-blue-200 px-4 py-3 text-xs text-blue-900 flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#1D4ED8]" />
                  <span>
                    Only society residents should register here. Your profile
                    will be reviewed by the society admin before dashboard
                    features are unlocked.
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => switchAuthView("signin")}
                    className={`rounded-lg px-3 py-2 text-sm font-semibold transition cursor-pointer ${
                      authView === "signin"
                        ? "bg-white text-[#1D4ED8] shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => switchAuthView("register")}
                    className={`rounded-lg px-3 py-2 text-sm font-semibold transition cursor-pointer ${
                      authView === "register"
                        ? "bg-white text-[#1D4ED8] shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Register with Phone
                  </button>
                </div>

                {authView === "signin" ? (
                  <form onSubmit={handlePhoneSignIn} className="space-y-4">
                    <div>
                      <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                        Phone Number <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="tel"
                          required
                          inputMode="numeric"
                          autoComplete="tel"
                          maxLength={10}
                          value={authPhone}
                          onChange={(e) => setAuthPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                          placeholder="e.g. 9876543210"
                          className={inputClass}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                        Password <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type={showAuthPassword ? "text" : "password"}
                          required
                          autoComplete="current-password"
                          value={authPassword}
                          onChange={(e) => setAuthPassword(e.target.value)}
                          placeholder="Enter your password"
                          className={`${inputClass} pr-11`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowAuthPassword((visible) => !visible)}
                          aria-label={showAuthPassword ? "Hide password" : "Show password"}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showAuthPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={isAuthSubmitting || isGoogleLoading}
                      className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-60 transition cursor-pointer"
                    >
                      {isAuthSubmitting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <KeyRound className="w-4 h-4" />
                      )}
                      Sign In with Phone
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handlePhoneRegister} className="space-y-4">
                    <div>
                      <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                        Phone Number <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="tel"
                          required
                          inputMode="numeric"
                          autoComplete="tel"
                          maxLength={10}
                          value={authPhone}
                          onChange={(e) => setAuthPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                          placeholder="e.g. 9876543210"
                          className={inputClass}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                          Set Password <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type={showAuthPassword ? "text" : "password"}
                            required
                            minLength={8}
                            autoComplete="new-password"
                            value={authPassword}
                            onChange={(e) => setAuthPassword(e.target.value)}
                            placeholder="At least 8 characters"
                            className={`${inputClass} pr-10`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowAuthPassword((visible) => !visible)}
                            aria-label={showAuthPassword ? "Hide password" : "Show password"}
                            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                          >
                            {showAuthPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                          Confirm Password <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type={showAuthPassword ? "text" : "password"}
                            required
                            minLength={8}
                            autoComplete="new-password"
                            value={authConfirmPassword}
                            onChange={(e) => setAuthConfirmPassword(e.target.value)}
                            placeholder="Re-enter password"
                            className={inputClass}
                          />
                        </div>
                      </div>
                    </div>
                    <p className="text-xs text-slate-500">
                      After creating your account, you will fill basic details
                      including your flat, owner/tenant status, and two-wheeler
                      and four-wheeler counts.
                    </p>
                    <button
                      type="submit"
                      disabled={isAuthSubmitting || isGoogleLoading}
                      className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-60 transition cursor-pointer"
                    >
                      {isAuthSubmitting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ArrowRight className="w-4 h-4" />
                      )}
                      Create Account & Continue
                    </button>
                  </form>
                )}

                <div className="flex items-center gap-3">
                  <div className="h-px flex-1 bg-slate-200" />
                  <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                    or
                  </span>
                  <div className="h-px flex-1 bg-slate-200" />
                </div>

                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={isGoogleLoading || isAuthSubmitting}
                  className="w-full flex items-center justify-center gap-3 px-4 py-3 border border-slate-300 rounded-xl shadow-xs bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#2563EB] disabled:opacity-60 transition cursor-pointer"
                >
                  {isGoogleLoading ? (
                    <Loader2 className="w-5 h-5 animate-spin text-[#2563EB]" />
                  ) : (
                    <svg
                      className="w-5 h-5"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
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

                <p className="text-xs text-center text-slate-600 leading-relaxed">
                  Register with your phone number and password, or continue with
                  Google. After sign-in you will complete the resident profile
                  details for admin approval.
                </p>
              </div>
            )}

            {step === "onboarding" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (wizardStep < ONBOARDING_STEPS.length) {
                    handleNextStep();
                  }
                }}
                className="space-y-5"
              >
                {/* Step pills + progress bar */}
                <div>
                  <div className="flex items-center justify-between text-xs font-medium text-slate-600 mb-2">
                    <span>
                      Step {wizardStep} of {ONBOARDING_STEPS.length}
                    </span>
                    <span>{Math.round(progressPercent)}% complete</span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#2563EB] rounded-full transition-all duration-300"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {ONBOARDING_STEPS.map((item) => {
                      const done = item.id < wizardStep;
                      const active = item.id === wizardStep;
                      return (
                        <span
                          key={item.id}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            done
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : active
                              ? "bg-[#DBEAFE] text-[#1D4ED8] border border-blue-200"
                              : "bg-slate-100 text-slate-500 border border-slate-200"
                          }`}
                        >
                          {done && <Check className="w-2.5 h-2.5" />}
                          {item.label}
                        </span>
                      );
                    })}
                  </div>
                </div>

                {email && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700 flex items-center justify-between gap-2">
                    <span className="truncate">
                      Signed in as <strong className="text-slate-900">{email}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 shrink-0 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Switch
                    </button>
                  </div>
                )}

                {/* Step 1: Full Name */}
                {wizardStep === 1 && (
                  <div>
                    <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                      Full Name <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        autoFocus
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Enter your full name"
                        className={inputClass}
                      />
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500">
                      Use the name you want shown to the society admin on your
                      resident record.
                    </p>
                  </div>
                )}

                {/* Step 2: Phone Number */}
                {wizardStep === 2 && (
                  <div>
                    <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                      Phone Number <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="tel"
                        required
                        autoFocus
                        inputMode="tel"
                        autoComplete="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="e.g. 9876543210"
                        className={inputClass}
                      />
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500">
                      Enter a valid 10-digit mobile number so the admin can
                      contact you if needed.
                    </p>
                  </div>
                )}

                {/* Step 3: Wing Selection */}
                {wizardStep === 3 && (
                  <div>
                    <label className="block text-sm font-semibold text-slate-800 mb-2">
                      Select your Wing <span className="text-red-500">*</span>
                    </label>
                    {availableWings.length === 0 ? (
                      <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800">
                        No wings or rooms are configured yet. Please contact the
                        society admin.
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 gap-2.5">
                        {availableWings.map((w) => (
                          <button
                            key={w}
                            type="button"
                            onClick={() => {
                              setErrorMsg(null);
                              setWing(w as WingOption);
                              setRoomNumber("");
                            }}
                            aria-pressed={wing === w}
                            className={`py-3 px-3 rounded-xl border text-sm font-semibold transition cursor-pointer ${
                              wing === w
                                ? "border-[#2563EB] bg-[#DBEAFE] text-[#1D4ED8]"
                                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            Wing {w}
                          </button>
                        ))}
                      </div>
                    )}
                    <p className="mt-2 text-xs text-slate-500">
                      Choose the wing where your flat is located.
                    </p>
                  </div>
                )}

                {/* Step 4: Owner or Tenant */}
                {wizardStep === 4 && (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-semibold text-slate-800 mb-2">
                        Are you the Owner or a Tenant?{" "}
                        <span className="text-red-500">*</span>
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                        {(["Owner", "Tenant"] as const).map((type) => (
                          <button
                            key={type}
                            type="button"
                            onClick={() => {
                              setErrorMsg(null);
                              setOccupancyType(type);
                              setRoomNumber("");
                            }}
                            aria-pressed={occupancyType === type}
                            className={`flex items-center justify-center gap-2 py-3.5 px-3 rounded-xl border text-sm font-semibold transition cursor-pointer ${
                              occupancyType === type
                                ? "border-[#2563EB] bg-[#DBEAFE] text-[#1D4ED8]"
                                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            <KeyRound className="w-4 h-4" />
                            {type}
                          </button>
                        ))}
                      </div>
                      <p className="mt-2 text-xs text-slate-500">
                        Select this first so we can show only available flats for you.
                      </p>
                    </div>
                  </div>
                )}

                {/* Step 5: Flat / Room Selection */}
                {wizardStep === 5 && (
                  <div>
                    <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                      Select your Flat / Room in Wing {wing || "-"}{" "}
                      <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <Home className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <select
                        required
                        value={roomNumber}
                        onChange={(e) => setRoomNumber(e.target.value)}
                        className={`${inputClass} appearance-none`}
                      >
                        <option value="" disabled>
                          Select room / flat
                        </option>
                        {availableRoomsForWing.map((r) => {
                          const occupiedForSelected =
                            occupancyType === "Owner"
                              ? r.occupied_owner
                              : occupancyType === "Tenant"
                                ? r.occupied_tenant
                                : r.occupied_owner && r.occupied_tenant;
                          return (
                            <option
                              key={r.id}
                              value={r.room_number}
                              disabled={Boolean(occupiedForSelected)}
                            >
                              Flat {r.room_number} ({r.bhk})
                              {occupiedForSelected ? " — Occupied" : ""}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                    {availableRoomsForWing.length === 0 ? (
                      <p className="mt-2 text-xs text-amber-700">
                        No available rooms in Wing {wing} for {occupancyType || "this occupancy type"}. Go back and choose another wing.
                      </p>
                    ) : (
                      <p className="mt-2 text-xs text-slate-500">
                        Only available flats for your selected wing and occupancy are shown.
                      </p>
                    )}
                  </div>
                )}

                {/* Step 6: Vehicle Counts */}
                {wizardStep === 6 && (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                        Vehicle Counts <span className="text-red-500">*</span>
                      </label>
                      <p className="text-xs text-slate-500 mb-3">
                        Enter how many two-wheelers and four-wheelers are kept by
                        your flat. These counts are saved with your resident
                        details and shown to the Admin and Super Admin before
                        approval.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="resident-two-wheeler-count"
                            className="block text-xs font-semibold text-slate-700 mb-1.5"
                          >
                            Two-Wheeler Count
                          </label>
                          <div className="relative">
                            <Bike className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              id="resident-two-wheeler-count"
                              type="number"
                              min={0}
                              max={50}
                              step={1}
                              required
                              inputMode="numeric"
                              value={twoWheelerCount}
                              onChange={(e) => setTwoWheelerCount(e.target.value)}
                              className={inputClass}
                            />
                          </div>
                          <p className="mt-1 text-[11px] text-slate-500">
                            Enter 0 if there are no two-wheelers.
                          </p>
                        </div>
                        <div>
                          <label
                            htmlFor="resident-four-wheeler-count"
                            className="block text-xs font-semibold text-slate-700 mb-1.5"
                          >
                            Four-Wheeler Count
                          </label>
                          <div className="relative">
                            <Car className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              id="resident-four-wheeler-count"
                              type="number"
                              min={0}
                              max={50}
                              step={1}
                              required
                              inputMode="numeric"
                              value={fourWheelerCount}
                              onChange={(e) => setFourWheelerCount(e.target.value)}
                              className={inputClass}
                            />
                          </div>
                          <p className="mt-1 text-[11px] text-slate-500">
                            Enter 0 if there are no four-wheelers.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#DBEAFE] border border-blue-200 px-4 py-3 text-xs text-blue-900 flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#1D4ED8]" />
                      <span>
                        These vehicle counts are used for vehicle maintenance
                        charges once your flat registration is approved.
                      </span>
                    </div>
                  </div>
                )}

                {/* Navigation Buttons */}
                <div className="flex items-center gap-3 pt-2">
                  {wizardStep > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setWizardStep((prev) => Math.max(1, prev - 1));
                      }}
                      className="flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 transition cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      Back
                    </button>
                  )}

                  {wizardStep < ONBOARDING_STEPS.length ? (
                    <button
                      type="button"
                      onClick={handleNextStep}
                      disabled={
                        (wizardStep === 3 &&
                          availableWings.length === 0) ||
                        (wizardStep === 4 &&
                          availableRoomsForWing.length === 0)
                      }
                      className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold shadow-sm disabled:opacity-60 disabled:cursor-not-allowed transition cursor-pointer"
                    >
                      <span>Next</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        void handleOnboardingSubmit();
                      }}
                      disabled={isSubmitting || !occupancyType}
                      className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold shadow-sm disabled:opacity-60 disabled:cursor-not-allowed transition cursor-pointer"
                    >
                      {isSubmitting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          <Check className="w-4 h-4" />
                          <span>Submit for Approval</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>

          <p className="mt-4 text-center text-xs text-slate-500">
            Need help? Contact your society admin for registration assistance.
          </p>
        </div>
      </div>
    </div>
  );
}
