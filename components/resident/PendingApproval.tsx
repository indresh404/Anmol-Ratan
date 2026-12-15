import Link from "next/link";
import { Clock3, Pencil, ShieldCheck } from "lucide-react";

export function PendingApprovalPanel({ name }: { name?: string }) {
  return (
    <section className="mx-auto max-w-xl">
      <div className="bg-white rounded-[22px] border border-slate-200 shadow-sm p-7 sm:p-9 text-center">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-[#DBEAFE] text-[#1D4ED8] flex items-center justify-center">
          <Clock3 className="w-8 h-8" strokeWidth={1.9} />
        </div>

        <span className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-amber-700">
          <ShieldCheck className="w-3.5 h-3.5" />
          Pending Approval
        </span>

        <h1 className="mt-4 text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-slate-900">
          Wait for Admin Approval
        </h1>

        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          {name ? `Hi ${name}, your` : "Your"} resident registration has been
          submitted successfully. Please wait until the society admin approves
          your profile. Dashboard features will unlock automatically after
          approval.
        </p>

        <div className="mt-6 flex justify-center">
          <Link
            href="/resident/settings"
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors"
          >
            <Pencil className="w-4 h-4" />
            Edit Profile
          </Link>
        </div>

        <p className="mt-4 text-xs text-slate-500">
          You can only edit your profile while waiting for approval.
        </p>
      </div>
    </section>
  );
}
