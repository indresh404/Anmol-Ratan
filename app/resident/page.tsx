"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import ResidentAuth from "@/components/resident/ResidentAuth";
import { setResidentSession } from "@/components/resident/ResidentShell";
import type { ResidentProfile } from "@/components/resident/types";

export default function ResidentPage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        if (data?.user && data.user.role === "RESIDENT") {
          setResidentSession({
            name: data.user.name,
            phone: data.user.phone || "",
            wing: data.user.wing || "A",
            flatNumber: data.user.flatNumber || "101",
            authMethod: "Phone",
          });
          router.replace("/resident/dashboard");
        } else {
          setChecking(false);
        }
      })
      .catch(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  const handleAuthSuccess = (profile: ResidentProfile) => {
    setResidentSession(profile);
    router.push("/resident/dashboard");
  };

  if (checking) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
      </div>
    );
  }

  return <ResidentAuth onAuthSuccess={handleAuthSuccess} />;
}
