'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { Flat } from '@/lib/super-admin/types';
import { formatINR } from '@/lib/super-admin/money';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

interface PaymentFlat extends Flat {
  paymentRows: {
    month: number;
    status: string;
    maintenanceAmountPaise: number;
    latePenaltyPaise: number;
    dueDate: string;
  }[];
}

export function FinancialControlsClient() {
  const [flats, setFlats] = useState<PaymentFlat[]>([]);
  const [loading, setLoading] = useState(true);
  const [year, setYear] = useState(new Date().getFullYear());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  async function fetchData(targetYear: number) {
    const response = await fetch(`/api/super-admin/flats?year=${targetYear}`, { cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not load yearly payment status.');
    return data as { flats: PaymentFlat[] };
  }

  async function loadData(nextYear = year) {
    setLoading(true);
    setError('');
    try {
      const data = await fetchData(nextYear);
      setFlats(data.flats || []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Network error while loading payments.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetchData(year)
      .then((data) => {
        if (active) setFlats(data.flats || []);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Network error while loading payments.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [year]);

  async function toggleMonth(room: PaymentFlat, monthIndex: number) {
    const key = `${room.id}-${monthIndex}`;
    setBusy(key);
    setError('');
    setToast('');
    try {
      const response = await fetch('/api/super-admin/flats', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity: 'toggle_month_payment', id: room.id, monthIndex, year }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not update payment status.');
      setToast(`${room.flatNumber} · ${MONTHS[monthIndex]} ${year} marked ${room.yearlyPayments?.[monthIndex] ? 'unpaid' : 'paid'}.`);
      await loadData();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Network error while updating payment.');
    } finally {
      setBusy(null);
    }
  }

  const currentYear = new Date().getFullYear();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Yearly Payment Status"
        description="Record or reverse monthly maintenance payments. Payments are stored per room, month, and year."
        actions={
          <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
            Billing year
            <select value={year} onChange={(event) => { setLoading(true); setYear(Number(event.target.value)); }} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900">
              {Array.from({ length: 11 }, (_, index) => currentYear - 5 + index).map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </label>
        }
      />

      {error && <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle className="h-4 w-4 shrink-0" />{error}</div>}
      {toast && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{toast}</div>}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading payment status...</div>
        ) : flats.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">No rooms are configured. Add rooms before recording payments.</div>
        ) : (
          <table className="w-full min-w-[1050px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
              <tr>
                <th className="px-3 py-3">Wing</th>
                <th className="px-3 py-3">Room</th>
                <th className="px-3 py-3">Member</th>
                <th className="px-3 py-3 text-right">Monthly fee</th>
                {MONTHS.map((month) => <th key={month} className="px-2 py-3 text-center">{month}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {flats.map((flat) => (
                <tr key={flat.id} className="hover:bg-slate-50">
                  <td className="px-3 py-3 font-medium text-slate-900">{flat.wingId}</td>
                  <td className="px-3 py-3 font-semibold text-slate-900">{flat.flatNumber}</td>
                  <td className="px-3 py-3 text-slate-700">{[flat.ownerName, flat.tenantName].filter(Boolean).join(', ') || 'Vacant'}</td>
                  <td className="px-3 py-3 text-right text-slate-700">{formatINR(Number(flat.monthlyMaintenancePaise || 0))}</td>
                  {MONTHS.map((month, monthIndex) => {
                    const paid = Boolean(flat.yearlyPayments?.[monthIndex]);
                    const payment = flat.paymentRows?.find((row) => row.month === monthIndex + 1);
                    const isBusy = busy === `${flat.id}-${monthIndex}`;
                    const penaltyHint = payment?.latePenaltyPaise
                      ? ` · penalty ${formatINR(payment.latePenaltyPaise)}`
                      : '';
                    return (
                      <td key={month} className="px-1.5 py-2 text-center">
                        <button
                          type="button"
                          title={payment ? `${payment.dueDate}${penaltyHint}` : `Monthly amount ${formatINR(Number(flat.monthlyMaintenancePaise || 0))}`}
                          onClick={() => toggleMonth(flat as PaymentFlat, monthIndex)}
                          disabled={isBusy}
                          className={`inline-flex min-w-[55px] items-center justify-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                            paid
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                          }`}
                        >
                          {isBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : paid ? 'Paid' : 'Unpaid'}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="text-xs text-slate-500">Marking a month Paid records the room fee plus any configured one-time late penalty when payment is recorded after its due day. Clicking a paid month reverses the payment status.</p>
    </div>
  );
}
