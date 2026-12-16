import { NextRequest, NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { recordSuperAdminAction } from '@/lib/super-admin/database';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

const MONTH_LABELS = [
  { month: 6, label: 'June', offset: 0 },
  { month: 7, label: 'July', offset: 0 },
  { month: 8, label: 'Aug', offset: 0 },
  { month: 9, label: 'Sept', offset: 0 },
  { month: 10, label: 'Oct', offset: 0 },
  { month: 11, label: 'Nov', offset: 0 },
  { month: 12, label: 'Dec', offset: 0 },
  { month: 1, label: 'Jan', offset: 1 },
  { month: 2, label: 'Feb', offset: 1 },
  { month: 3, label: 'Mar', offset: 1 },
  { month: 4, label: 'Apr', offset: 1 },
  { month: 5, label: 'May', offset: 1 },
];

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = String(d.getFullYear()).slice(-2);
  return `${dd}.${mm}.${yy}`;
}

export async function GET(request: NextRequest) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const startYearParam = Number(request.nextUrl.searchParams.get('startYear'));
    const now = new Date();
    const defaultStartYear = now.getMonth() + 1 >= 6 ? now.getFullYear() : now.getFullYear() - 1;
    const startYear =
      Number.isInteger(startYearParam) && startYearParam >= 2000 && startYearParam <= 2100
        ? startYearParam
        : defaultStartYear;
    const endYear = startYear + 1;

    const admin = getSupabaseAdminClient();
    const [flatsRes, assignmentsRes, usersRes, billsRes, paymentsRes] = await Promise.all([
      admin.from('flats').select('flat_id, wing, room_no').order('wing').order('room_no'),
      admin
        .from('flat_assignments')
        .select('flat_id, resident_id, approval_status, ended_at')
        .eq('approval_status', 'Approved')
        .is('ended_at', null),
      admin.from('users').select('user_id, name, email'),
      admin
        .from('maintenance_bills')
        .select('bill_id, flat_id, billing_month, billing_year, total_amount, status')
        .in('billing_year', [startYear, endYear]),
      admin
        .from('payments')
        .select('payment_id, bill_id, amount, payment_mode, verification_status, paid_at, created_at')
        .eq('verification_status', 'Approved')
        .order('paid_at', { ascending: false }),
    ]);

    for (const res of [flatsRes, assignmentsRes, usersRes, billsRes, paymentsRes]) {
      if (res.error) throw new Error(res.error.message);
    }

    const userMap = new Map(
      (usersRes.data ?? []).map((u) => [u.user_id, u.name || u.email || 'Resident'])
    );
    const flatResidentMap = new Map<string, string>();
    for (const a of assignmentsRes.data ?? []) {
      flatResidentMap.set(String(a.flat_id), userMap.get(a.resident_id) ?? 'Resident');
    }

    const latestPaymentByBill = new Map<
      string,
      { amount: number; payment_mode: string; paid_at: string }
    >();
    for (const p of paymentsRes.data ?? []) {
      const key = String(p.bill_id);
      if (!latestPaymentByBill.has(key)) {
        latestPaymentByBill.set(key, {
          amount: Number(p.amount ?? 0),
          payment_mode: p.payment_mode ?? 'Transfer',
          paid_at: p.paid_at || p.created_at,
        });
      }
    }

    const billsByFlat = new Map<
      string,
      Array<{
        bill_id: number;
        billing_month: number;
        billing_year: number;
        total_amount: number;
        status: string;
      }>
    >();
    for (const b of billsRes.data ?? []) {
      const key = String(b.flat_id);
      const list = billsByFlat.get(key) ?? [];
      list.push({
        bill_id: Number(b.bill_id),
        billing_month: b.billing_month,
        billing_year: b.billing_year,
        total_amount: Number(b.total_amount ?? 0),
        status: b.status,
      });
      billsByFlat.set(key, list);
    }

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(`Maintenance ${startYear}-${String(endYear).slice(-2)}`);

    const headers = [
      'Flat No.',
      'Name',
      ...MONTH_LABELS.map((m) => `${m.label} ${String(startYear + m.offset).slice(-2)}`),
      'Month of Maintenance',
      'Amount in Rs.',
      'Date of Payment',
      'Mode of Pmt.',
      `Maintenance receivable till 31.05.${String(endYear).slice(-2)}`,
    ];

    const headerRow = sheet.addRow(headers);
    headerRow.font = { bold: true, size: 10 };
    headerRow.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    headerRow.height = 36;
    headerRow.eachCell((cell) => {
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
    });

    const nextMonthLabel = `June ${String(endYear).slice(-2)}`;

    for (const flat of flatsRes.data ?? []) {
      const flatKey = String(flat.flat_id);
      const flatLabel = flat.wing ? `${flat.wing}-${flat.room_no}` : flat.room_no;
      const residentName = flatResidentMap.get(flatKey) ?? '-';
      const flatBills = billsByFlat.get(flatKey) ?? [];

      const monthCells: string[] = [];
      let receivable = 0;
      let latestPaid: { amount: number; payment_mode: string; paid_at: string } | null = null;

      for (const m of MONTH_LABELS) {
        const yr = startYear + m.offset;
        const bill = flatBills.find((b) => b.billing_month === m.month && b.billing_year === yr);
        if (!bill) {
          monthCells.push('');
        } else if (bill.status === 'Paid') {
          monthCells.push('Yes');
          const pmt = latestPaymentByBill.get(String(bill.bill_id));
          if (pmt && (!latestPaid || new Date(pmt.paid_at) > new Date(latestPaid.paid_at))) {
            latestPaid = pmt;
          }
        } else {
          monthCells.push('-');
          receivable += bill.total_amount;
        }
      }

      const rowValues = [
        flatLabel,
        residentName,
        ...monthCells,
        nextMonthLabel,
        latestPaid ? latestPaid.amount : '',
        latestPaid ? formatShortDate(latestPaid.paid_at) : '',
        latestPaid ? latestPaid.payment_mode : '',
        receivable > 0 ? receivable : '-',
      ];

      const row = sheet.addRow(rowValues);
      row.alignment = { horizontal: 'center', vertical: 'middle' };
      row.getCell(1).font = { bold: true };
      row.getCell(2).alignment = { horizontal: 'left', vertical: 'middle' };

      if (latestPaid) {
        for (const colIdx of [16, 17, 18]) {
          row.getCell(colIdx).fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFFFC000' },
          };
        }
      }

      row.eachCell((cell) => {
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' },
        };
      });
    }

    sheet.columns.forEach((col, idx) => {
      if (idx === 0) col.width = 12;
      else if (idx === 1) col.width = 22;
      else if (idx >= 2 && idx <= 13) col.width = 9;
      else if (idx === 14) col.width = 18;
      else if (idx === 15) col.width = 14;
      else if (idx === 16) col.width = 15;
      else if (idx === 17) col.width = 14;
      else col.width = 24;
    });

    const buffer = await workbook.xlsx.writeBuffer();

    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      'YEARLY_EXPORT_DOWNLOADED',
      startYear,
      { startYear, endYear }
    );

    return new NextResponse(Buffer.from(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="maintenance-yearly-${startYear}-${endYear}.xlsx"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to generate Excel export.' },
      { status: 500 }
    );
  }
}
