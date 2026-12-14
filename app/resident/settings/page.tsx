"use client";

import { useEffect, useState } from "react";
import { User, Phone } from "lucide-react";
import ResidentShell, {
  getResidentSession,
  setResidentSession,
} from "@/components/resident/ResidentShell";
import type { ResidentProfile, WingOption } from "@/components/resident/types";

export default function ResidentSettingsPage() {
  const [resident, setResident] = useState<ResidentProfile | null>(null);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editWing, setEditWing] = useState<WingOption>("A");
  const [editFlat, setEditFlat] = useState("");
  const [savedNotice, setSavedNotice] = useState(false);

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

  const handleSave = (e: React.FormEvent) => {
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
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  return (
    <ResidentShell>
      <div className="space-y-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Settings</h2>
          <p className="text-sm text-slate-500">
            Manage your resident profile and flat details
          </p>
        </div>

        <form
          onSubmit={handleSave}
          className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4 max-w-lg"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Full Name
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 text-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Phone Number
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                required
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Wing
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(["A", "B", "C"] as WingOption[]).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setEditWing(w)}
                    className={`py-2 text-sm font-semibold rounded-xl border transition-colors cursor-pointer ${
                      editWing === w
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Flat Number
              </label>
              <input
                type="text"
                required
                value={editFlat}
                onChange={(e) => setEditFlat(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 text-slate-900"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Save Changes
            </button>
            {savedNotice && (
              <span className="text-xs font-medium text-emerald-600">
                Profile updated
              </span>
            )}
          </div>
        </form>
      </div>
    </ResidentShell>
  );
}
