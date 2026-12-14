"use client";

import { useState } from "react";
import { CheckCircle2, CreditCard } from "lucide-react";
import ResidentShell from "@/components/resident/ResidentShell";
import {
  CURRENT_MAINTENANCE_BILLS,
  type MaintenanceBill,
} from "@/components/resident/types";

export default function CurrentMaintenancePage() {
  const [bills, setBills] = useState<MaintenanceBill[]>(CURRENT_MAINTENANCE_BILLS);

  const handlePayBill = (billId: string) => {
    setBills((prev) =>
      prev.map((b) =>
        b.id === billId ? { ...b, status: "Paid", paidOn: "14 Dec 2026" } : b
      )
    );
  };

  return (
    <ResidentShell>
      <div className="space-y-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Current Maintenance
          </h2>
          <p className="text-sm text-slate-500">
            Monthly maintenance bills for your flat
          </p>
        </div>

        <div className="space-y-4">
          {bills.map((bill) => (
            <div
              key={bill.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    {bill.month}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {bill.status === "Paid"
                      ? `Paid on ${bill.paidOn}`
                      : `Due by ${bill.dueDate}`}
                  </p>
                </div>
                <span
                  className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                    bill.status === "Paid"
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {bill.status}
                </span>
              </div>

              <div className="border-t border-slate-100 pt-3 space-y-2">
                {bill.breakdown.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="text-slate-600">{item.label}</span>
                    <span className="font-medium text-slate-900">
                      ₹{item.amount.toLocaleString("en-IN")}
                    </span>
                  </div>
                ))}
              </div>

              <div className="border-t border-slate-100 pt-3 flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">
                  Total: ₹{bill.amount.toLocaleString("en-IN")}
                </span>
                {bill.status !== "Paid" ? (
                  <button
                    type="button"
                    onClick={() => handlePayBill(bill.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    Pay Now
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" />
                    Paid
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </ResidentShell>
  );
}
