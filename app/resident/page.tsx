"use client";

import { useRouter } from "next/navigation";
import ResidentAuth from "@/components/resident/ResidentAuth";
import { setResidentSession } from "@/components/resident/ResidentShell";
import type { ResidentProfile } from "@/components/resident/types";

export default function ResidentPage() {
  const router = useRouter();

  const handleAuthSuccess = (profile: ResidentProfile) => {
    setResidentSession(profile);
    router.push(
      profile.approved ? "/resident/dashboard" : "/resident/settings"
    );
  };

  return <ResidentAuth onAuthSuccess={handleAuthSuccess} />;
}
