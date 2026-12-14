'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { Flat, Wing } from '@/lib/super-admin/types';
import { formatINR } from '@/lib/super-admin/money';

export function BuildingSetupClient() {
  const [wings, setWings] = useState<Wing[]>([]);
  const [flats, setFlats] = useState<Flat[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/super-admin/building-setup')
      .then((r) => r.json())
      .then((data) => {
        setWings(data.wings || []);
        setFlats(data.flats || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="h-64 bg-white rounded-xl border border-slate-200 animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Building Setup"
        description="Registered building members and their monthly maintenance amounts. Adjust records and amounts from Flat Management."
        actions={
          <Link
            href="/super-admin/flat-management"
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-medium rounded-lg"
          >
            Adjust in Flat Management <ArrowRight className="w-4 h-4" />
          </Link>
        }
      />

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Building Members & Monthly Maintenance
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Wing</th>
                <th className="px-4 py-3">Room No</th>
                <th className="px-4 py-3">Member Name</th>
                <th className="px-4 py-3">Occupancy</th>
                <th className="px-4 py-3 text-right">Monthly Maintenance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {flats.map((f) => {
                const wing = wings.find((w) => w.id === f.wingId);
                const memberName = f.tenantName || f.ownerName || 'Vacant';
                return (
                  <tr key={f.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">{wing?.code || f.wingId}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{f.flatNumber}</td>
                    <td className="px-4 py-3 text-slate-700">{memberName}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={f.occupancyStatus} />
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-[#2563EB]">
                      {formatINR(f.monthlyMaintenancePaise ?? 280000)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
