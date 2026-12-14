  import Link from 'next/link';
  import { ShieldCheck, Building2, Users, ArrowRight } from 'lucide-react';

  export default function HomePage() {
    return (
      <div className="min-h-screen bg-[#F1F5F9] flex flex-col items-center justify-center p-6">
        <div className="max-w-3xl w-full space-y-8">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-[#2563EB] text-white mb-2">
              <Building2 className="w-6 h-6" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
              Society Maintenance Management System
            </h1>
            <p className="text-sm text-slate-600 max-w-xl mx-auto">
              Select your portal below to manage society configuration, billing, or resident services.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <Link
              href="/super-admin"
              className="group bg-white rounded-xl border border-slate-200 p-6 shadow-xs hover:shadow-md hover:border-[#2563EB] transition-all flex flex-col justify-between"
            >
              <div>
                <div className="w-10 h-10 rounded-lg bg-blue-50 text-[#2563EB] flex items-center justify-center mb-4">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <h2 className="text-base font-semibold text-slate-900">Super Admin</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Building setup, flat management, accounts, maintenance & interest rules, payment config, and audit logs.
                </p>
              </div>
              <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] group-hover:translate-x-0.5 transition-transform">
                Open Super Admin <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </Link>

            <Link
              href="/admin"
              className="group bg-white rounded-xl border border-slate-200 p-6 shadow-xs hover:shadow-md hover:border-slate-300 transition-all flex flex-col justify-between"
            >
              <div>
                <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center mb-4">
                  <Building2 className="w-5 h-5" />
                </div>
                <h2 className="text-base font-semibold text-slate-900">Society Admin</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Day-to-day billing, payment verification, notices, and society operations.
                </p>
              </div>
              <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 group-hover:translate-x-0.5 transition-transform">
                Open Society Admin <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </Link>

            <Link
              href="/resident"
              className="group bg-white rounded-xl border border-slate-200 p-6 shadow-xs hover:shadow-md hover:border-slate-300 transition-all flex flex-col justify-between"
            >
              <div>
                <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center mb-4">
                  <Users className="w-5 h-5" />
                </div>
                <h2 className="text-base font-semibold text-slate-900">Resident Portal</h2>
                <p className="text-xs text-slate-500 mt-1">
                  View maintenance bills, make payments, and download receipts.
                </p>
              </div>
              <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 group-hover:translate-x-0.5 transition-transform">
                Open Resident Portal <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </Link>
          </div>
        </div>
      </div>
    );
  }
