import { Loader2 } from 'lucide-react';

export default function SuperAdminAuthLoading() {
  return (
    <div className="min-h-screen bg-[#F1F5F9] flex flex-col items-center justify-center gap-3 text-slate-600">
      <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 shadow-sm flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#2563EB]" />
      </div>
      <p className="text-sm font-medium">Securing your session...</p>
    </div>
  );
}
