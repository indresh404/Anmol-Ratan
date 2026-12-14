'use client';

import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { Flat, Wing } from '@/lib/super-admin/types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function FinancialControlsClient() {
  const [wings, setWings] = useState<Wing[]>([]);
  const [flats, setFlats] = useState<Flat[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadData() {
    setLoading(true);
    const res = await fetch('/api/super-admin/flats');
    const data = await res.json();
    setWings(data.wings || []);
    setFlats(data.flats || []);
    setLoading(false);
  }

  useEffect(() => {
    loadData();
  }, []);

  async function toggleMonth(flatId: string, monthIndex: number) {
    await fetch('/api/super-admin/flats', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entity: 'toggle_month_payment', id: flatId, monthIndex }),
    });
    loadData();
  }

  if (loading) {
    return <div className="h-64 bg-white rounded-xl border border-slate-200 animate-pulse" />;
  }

  const currentYear = new Date().getFullYear();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financial Controls"
        description={`Member payment status for ${currentYear} (Jan – Dec). Click any month cell to toggle Yes / No.`}
      />

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
            <tr>
              <th className="px-3 py-3">Wing</th>
              <th className="px-3 py-3">Room No</th>
              <th className="px-3 py-3">Member Name</th>
              {MONTHS.map((m) => (
                <th key={m} className="px-2 py-3 text-center">
                  {m}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {flats.map((f) => {
              const wing = wings.find((w) => w.id === f.wingId);
              const memberName = f.tenantName || f.ownerName || 'Vacant';
              const payments = f.yearlyPayments && f.yearlyPayments.length === 12 ? f.yearlyPayments : Array(12).fill(false);

              return (
                <tr key={f.id} className="hover:bg-slate-50">
                  <td className="px-3 py-3 font-medium text-slate-900">{wing?.code || f.wingId}</td>
                  <td className="px-3 py-3 font-semibold text-slate-900">{f.flatNumber}</td>
                  <td className="px-3 py-3 text-slate-700 whitespace-nowrap">{memberName}</td>
                  {payments.map((paid, idx) => (
                    <td key={idx} className="px-1.5 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => toggleMonth(f.id, idx)}
                        className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                          paid
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                            : 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100'
                        }`}
                      >
                        {paid ? 'Yes' : 'No'}
                      </button>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
