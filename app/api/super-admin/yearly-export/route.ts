import { NextRequest, NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { recordSuperAdminAction } from '@/lib/super-admin/database';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const MAX_MONTHS = 60;

type CellStatus = 'Paid' | 'Partial' | 'Unpaid' | 'No Bill';

interface MonthColumn {
  year: number;
  month: number;
  key: string;
  label: string;
  full_label: string;
}

interface FlatRow {
  flat_id: number | string;
  wing: string;
  room_no: string;
}

interface AssignmentRow {
  flat_id: number | string;
  resident_id: string;
}

interface UserRow {
  user_id: string;
  name: string | null;
  email: string;
}

interface BillRow {
  bill_id: number | string;
  flat_id: number | string;
  billing_month: number;
  billing_year: number;
  total_amount: number | string;
  status: string;
}

interface PaymentRow {
  payment_id: number | string;
  bill_id: number | string;
  amount: number | string;
  payment_method: string | null;
  status: string;
  payment_date: string | null;
  submitted_at: string | null;
  verified_at: string | null;
  verified_by: string | null;
}

interface PaymentDetail {
  payment_id: number;
  amount: number;
  payment_date: string;
  payment_date_label: string;
  payment_mode: string;
  approved_by: string;
  verified_at: string | null;
}

interface MatrixCell {
  status: CellStatus;
  bill_id: number | null;
  total_amount: number;
  paid_amount: number;
  outstanding: number;
  paid_date: string | null;
  paid_date_label: string | null;
  approved_by_name: string | null;
  payment_mode: string | null;
  payment_details: PaymentDetail[];
  hover_text: string;
}

interface MatrixRow {
  flat_id: number;
  flat_label: string;
  resident_name: string;
  cells: Record<string, MatrixCell>;
  total_billed: number;
  total_paid: number;
  total_outstanding: number;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function formatMoney(value: number): string {
  return `₹${roundMoney(value).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDateLabel(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

function parseInteger(value: string | null, fallback: number): number {
  if (value === null || value.trim() === '') return fallback;
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : Number.NaN;
}

function buildMonthColumns(
  yearFrom: number,
  monthFrom: number,
  yearTo: number,
  monthTo: number
): MonthColumn[] {
  const start = yearFrom * 12 + monthFrom;
  const end = yearTo * 12 + monthTo;

  if (!Number.isInteger(start) || !Number.isInteger(end)) {
    throw new Error('Invalid year or month filter.');
  }
  if (start > end) {
    throw new Error('The From month must be before or equal to the To month.');
  }
  const totalMonths = end - start + 1;
  if (totalMonths > MAX_MONTHS) {
    throw new Error(`Please select a range of ${MAX_MONTHS} months or less.`);
  }

  const columns: MonthColumn[] = [];
  for (let index = start; index <= end; index += 1) {
    const year = Math.floor((index - 1) / 12);
    const month = ((index - 1) % 12) + 1;
    columns.push({
      year,
      month,
      key: monthKey(year, month),
      label: `${MONTH_SHORT[month - 1]} ${String(year).slice(-2)}`,
      full_label: `${MONTH_NAMES[month - 1]} ${year}`,
    });
  }
  return columns;
}

function columnLetter(columnNumber: number): string {
  let result = '';
  let n = columnNumber;
  while (n > 0) {
    const remainder = (n - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function applyThinBorder(cell: ExcelJS.Cell) {
  cell.border = {
    top: { style: 'thin', color: { argb: 'FFB7C3D0' } },
    left: { style: 'thin', color: { argb: 'FFB7C3D0' } },
    bottom: { style: 'thin', color: { argb: 'FFB7C3D0' } },
    right: { style: 'thin', color: { argb: 'FFB7C3D0' } },
  };
}

export async function GET(request: NextRequest) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const params = request.nextUrl.searchParams;
    const now = new Date();
    const financialYearStart =
      now.getMonth() + 1 >= 6 ? now.getFullYear() : now.getFullYear() - 1;
    const legacyStartYear = parseInteger(params.get('startYear'), Number.NaN);
    const hasNewFilters =
      params.has('yearFrom') ||
      params.has('monthFrom') ||
      params.has('yearTo') ||
      params.has('monthTo');

    const legacyValid =
      Number.isInteger(legacyStartYear) && legacyStartYear >= 2000 && legacyStartYear <= 2100;

    const yearFrom = hasNewFilters
      ? parseInteger(params.get('yearFrom'), financialYearStart)
      : legacyValid
        ? legacyStartYear
        : financialYearStart;
    const monthFrom = hasNewFilters ? parseInteger(params.get('monthFrom'), 6) : 6;
    const yearTo = hasNewFilters
      ? parseInteger(params.get('yearTo'), yearFrom + 1)
      : legacyValid
        ? legacyStartYear + 1
        : financialYearStart + 1;
    const monthTo = hasNewFilters ? parseInteger(params.get('monthTo'), 5) : 5;

    if (
      yearFrom < 2000 ||
      yearFrom > 2100 ||
      yearTo < 2000 ||
      yearTo > 2100 ||
      monthFrom < 1 ||
      monthFrom > 12 ||
      monthTo < 1 ||
      monthTo > 12
    ) {
      return NextResponse.json(
        { error: 'Please enter a valid year (2000–2100) and month.' },
        { status: 400 }
      );
    }

    const monthColumns = buildMonthColumns(yearFrom, monthFrom, yearTo, monthTo);
    const yearList = Array.from(
      { length: yearTo - yearFrom + 1 },
      (_, index) => yearFrom + index
    );

    const admin = getSupabaseAdminClient();
    const [flatsRes, assignmentsRes, usersRes, billsRes, paymentsRes] = await Promise.all([
      admin.from('flats').select('flat_id, wing, room_no').order('wing').order('room_no'),
      admin
        .from('flat_assignments')
        .select('flat_id, resident_id')
        .eq('approval_status', 'Approved')
        .is('ended_at', null),
      admin.from('users').select('user_id, name, email'),
      admin
        .from('maintenance_bills')
        .select('bill_id, flat_id, billing_month, billing_year, total_amount, status')
        .in('billing_year', yearList),
      admin
        .from('payments')
        .select(
          'payment_id, bill_id, amount, payment_method, status, payment_date, submitted_at, verified_at, verified_by'
        )
        .eq('status', 'Approved')
        .order('submitted_at', { ascending: false }),
    ]);

    for (const res of [flatsRes, assignmentsRes, usersRes, billsRes, paymentsRes]) {
      if (res.error) throw new Error(res.error.message);
    }

    const userMap = new Map<string, string>();
    for (const user of (usersRes.data ?? []) as UserRow[]) {
      userMap.set(user.user_id, user.name || user.email || 'User');
    }

    const flatResidentMap = new Map<string, string>();
    for (const assignment of (assignmentsRes.data ?? []) as AssignmentRow[]) {
      flatResidentMap.set(
        String(assignment.flat_id),
        userMap.get(assignment.resident_id) ?? 'Resident'
      );
    }

    const paymentsByBill = new Map<number, PaymentRow[]>();
    for (const payment of (paymentsRes.data ?? []) as PaymentRow[]) {
      const billId = Number(payment.bill_id);
      const list = paymentsByBill.get(billId) ?? [];
      list.push(payment);
      paymentsByBill.set(billId, list);
    }

    const billsByFlatMonth = new Map<string, BillRow>();
    for (const bill of (billsRes.data ?? []) as BillRow[]) {
      billsByFlatMonth.set(
        `${String(bill.flat_id)}:${monthKey(Number(bill.billing_year), Number(bill.billing_month))}`,
        bill
      );
    }

    let totalBilled = 0;
    let totalPaid = 0;
    let totalOutstanding = 0;
    let paidCells = 0;
    let unpaidCells = 0;
    let partialCells = 0;
    let noBillCells = 0;

    const rows: MatrixRow[] = ((flatsRes.data ?? []) as FlatRow[]).map((flat) => {
      const flatId = Number(flat.flat_id);
      const flatKey = String(flat.flat_id);
      const flatLabel = flat.wing ? `${flat.wing}-${flat.room_no}` : flat.room_no;
      const residentName = flatResidentMap.get(flatKey) ?? '-';

      const cells: Record<string, MatrixCell> = {};
      let rowBilled = 0;
      let rowPaid = 0;
      let rowOutstanding = 0;

      for (const month of monthColumns) {
        const bill = billsByFlatMonth.get(`${flatKey}:${month.key}`);
        if (!bill) {
          noBillCells += 1;
          cells[month.key] = {
            status: 'No Bill',
            bill_id: null,
            total_amount: 0,
            paid_amount: 0,
            outstanding: 0,
            paid_date: null,
            paid_date_label: null,
            approved_by_name: null,
            payment_mode: null,
            payment_details: [],
            hover_text: `No bill generated for ${month.full_label}.`,
          };
          continue;
        }

        const billId = Number(bill.bill_id);
        const billTotal = roundMoney(Number(bill.total_amount ?? 0));
        const billPayments = paymentsByBill.get(billId) ?? [];
        const paymentDetails: PaymentDetail[] = billPayments
          .map((payment) => {
            const date = payment.payment_date || payment.verified_at || payment.submitted_at || '';
            return {
              payment_id: Number(payment.payment_id),
              amount: roundMoney(Number(payment.amount ?? 0)),
              payment_date: date,
              payment_date_label: formatDateLabel(date),
              payment_mode: payment.payment_method || 'Transfer',
              approved_by: userMap.get(payment.verified_by || '') || 'Admin',
              verified_at: payment.verified_at,
            };
          })
          .sort(
            (a, b) =>
              new Date(a.payment_date || 0).getTime() - new Date(b.payment_date || 0).getTime()
          );

        const billPaid = roundMoney(
          paymentDetails.reduce((sum, payment) => sum + payment.amount, 0)
        );
        const outstanding = roundMoney(Math.max(0, billTotal - billPaid));
        const status: CellStatus =
          billTotal > 0 && billPaid >= billTotal - 0.009
            ? 'Paid'
            : billPaid > 0.009
              ? 'Partial'
              : 'Unpaid';
        const latestPayment = paymentDetails[paymentDetails.length - 1] ?? null;

        const detailsText =
          paymentDetails.length > 0
            ? paymentDetails
                .map(
                  (payment) =>
                    `${payment.payment_date_label || 'Date not recorded'} · ${formatMoney(
                      payment.amount
                    )} · ${payment.payment_mode} · Approved by ${payment.approved_by}`
                )
                .join('\n')
            : 'No approved payment recorded yet.';

        const hoverText =
          status === 'Paid'
            ? `Paid — ${detailsText}`
            : status === 'Partial'
              ? `Partially paid (${formatMoney(billPaid)} of ${formatMoney(
                  billTotal
                )}). Outstanding: ${formatMoney(outstanding)}\n${detailsText}`
              : `Unpaid — Bill ${formatMoney(billTotal)} · Outstanding ${formatMoney(
                  outstanding
                )}\n${detailsText}`;

        cells[month.key] = {
          status,
          bill_id: billId,
          total_amount: billTotal,
          paid_amount: billPaid,
          outstanding,
          paid_date: latestPayment?.payment_date ?? null,
          paid_date_label: latestPayment?.payment_date_label || null,
          approved_by_name: latestPayment?.approved_by ?? null,
          payment_mode: latestPayment?.payment_mode ?? null,
          payment_details: paymentDetails,
          hover_text: hoverText,
        };

        rowBilled = roundMoney(rowBilled + billTotal);
        rowPaid = roundMoney(rowPaid + billPaid);
        rowOutstanding = roundMoney(rowOutstanding + outstanding);

        if (status === 'Paid') paidCells += 1;
        else if (status === 'Partial') partialCells += 1;
        else unpaidCells += 1;
      }

      totalBilled = roundMoney(totalBilled + rowBilled);
      totalPaid = roundMoney(totalPaid + rowPaid);
      totalOutstanding = roundMoney(totalOutstanding + rowOutstanding);

      return {
        flat_id: flatId,
        flat_label: flatLabel,
        resident_name: residentName,
        cells,
        total_billed: rowBilled,
        total_paid: rowPaid,
        total_outstanding: rowOutstanding,
      };
    });

    const fromLabel = `${MONTH_NAMES[monthFrom - 1]} ${yearFrom}`;
    const toLabel = `${MONTH_NAMES[monthTo - 1]} ${yearTo}`;
    const summary = {
      total_flats: rows.length,
      total_billed: totalBilled,
      total_paid: totalPaid,
      total_outstanding: totalOutstanding,
      paid_cells: paidCells,
      unpaid_cells: unpaidCells,
      partial_cells: partialCells,
      no_bill_cells: noBillCells,
    };

    const format = String(params.get('format') || 'xlsx').toLowerCase();
    if (format === 'json') {
      return NextResponse.json(
        {
          filters: {
            yearFrom,
            monthFrom,
            yearTo,
            monthTo,
            from_label: fromLabel,
            to_label: toLabel,
          },
          months: monthColumns,
          rows,
          summary,
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Anmol Ratan Maintenance System';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Maintenance Register');
    const firstMonthCol = 3;
    const lastMonthCol = firstMonthCol + monthColumns.length - 1;
    const totalBilledCol = lastMonthCol + 1;
    const totalPaidCol = lastMonthCol + 2;
    const totalOutstandingCol = lastMonthCol + 3;
    const lastCol = totalOutstandingCol;

    sheet.mergeCells(1, 1, 1, lastCol);
    const titleCell = sheet.getCell(1, 1);
    titleCell.value = 'Anmol Ratan Building — Maintenance Register';
    titleCell.font = { bold: true, size: 14, color: { argb: 'FF1E3A5F' } };
    titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
    sheet.getRow(1).height = 26;

    sheet.mergeCells(2, 1, 2, lastCol);
    const subtitleCell = sheet.getCell(2, 1);
    subtitleCell.value = `Period: ${fromLabel} to ${toLabel}   |   Flats: ${summary.total_flats}   |   Billed: ${formatMoney(
      summary.total_billed
    )}   |   Paid: ${formatMoney(summary.total_paid)}   |   Outstanding: ${formatMoney(
      summary.total_outstanding
    )}`;
    subtitleCell.font = { size: 10, color: { argb: 'FF475569' } };
    subtitleCell.alignment = { horizontal: 'center', vertical: 'middle' };
    subtitleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    sheet.getRow(2).height = 22;

    const headers = [
      'Flat No.',
      'Resident Name',
      ...monthColumns.map((month) => month.label),
      'Total Billed',
      'Total Paid',
      'Outstanding',
    ];
    const headerRow = sheet.addRow(headers);
    headerRow.height = 34;
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      applyThinBorder(cell);
    });

    const statusStyles: Record<CellStatus, { fill: string; font: string }> = {
      Paid: { fill: 'FFC6EFCE', font: 'FF006100' },
      Unpaid: { fill: 'FFFFC7CE', font: 'FF9C0006' },
      Partial: { fill: 'FFFFEB9C', font: 'FF9C6500' },
      'No Bill': { fill: 'FFF2F2F2', font: 'FF808080' },
    };

    for (const rowData of rows) {
      const rowValues: Array<string | number> = [
        rowData.flat_label,
        rowData.resident_name,
        ...monthColumns.map((month) => rowData.cells[month.key].status),
        rowData.total_billed,
        rowData.total_paid,
        rowData.total_outstanding,
      ];
      const row = sheet.addRow(rowValues);

      row.eachCell((cell) => {
        applyThinBorder(cell);
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      });
      row.getCell(1).font = { bold: true, size: 10 };
      row.getCell(2).alignment = { horizontal: 'left', vertical: 'middle' };

      monthColumns.forEach((month, index) => {
        const cellData = rowData.cells[month.key];
        const cell = row.getCell(firstMonthCol + index);
        const style = statusStyles[cellData.status];
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: style.fill } };
        cell.font = { bold: cellData.status !== 'No Bill', size: 9, color: { argb: style.font } };
        cell.note = cellData.hover_text;
      });

      row.getCell(totalBilledCol).numFmt = '#,##0.00';
      row.getCell(totalPaidCol).numFmt = '#,##0.00';
      row.getCell(totalOutstandingCol).numFmt = '#,##0.00';
      row.getCell(totalBilledCol).font = { bold: true, size: 10 };
      row.getCell(totalPaidCol).font = { bold: true, size: 10, color: { argb: 'FF047857' } };
      row.getCell(totalOutstandingCol).font = {
        bold: true,
        size: 10,
        color: { argb: rowData.total_outstanding > 0 ? 'FFB91C1C' : 'FF047857' },
      };
    }

    const lastDataRow = 3 + rows.length;
    if (lastDataRow >= 4) {
      sheet.autoFilter = {
        from: { row: 3, column: 1 },
        to: { row: lastDataRow, column: lastCol },
      };
    }
    sheet.views = [{ state: 'frozen', xSplit: 2, ySplit: 3 }];

    const totalRow = sheet.addRow([
      'TOTAL',
      '',
      ...monthColumns.map(() => ''),
      summary.total_billed,
      summary.total_paid,
      summary.total_outstanding,
    ]);
    totalRow.eachCell((cell) => {
      applyThinBorder(cell);
      cell.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    });
    totalRow.getCell(1).alignment = { horizontal: 'left', vertical: 'middle' };
    totalRow.getCell(totalBilledCol).numFmt = '#,##0.00';
    totalRow.getCell(totalPaidCol).numFmt = '#,##0.00';
    totalRow.getCell(totalOutstandingCol).numFmt = '#,##0.00';

    for (let columnIndex = 1; columnIndex <= lastCol; columnIndex += 1) {
      const column = sheet.getColumn(columnIndex);
      if (columnIndex === 1) column.width = 12;
      else if (columnIndex === 2) column.width = 24;
      else if (columnIndex >= firstMonthCol && columnIndex <= lastMonthCol) column.width = 11;
      else column.width = 16;
    }

    // Detailed payment/approval register sheet.
    const detailSheet = workbook.addWorksheet('Payment Details');
    const detailHeaders = [
      'Flat No.',
      'Resident Name',
      'Month',
      'Bill Amount',
      'Paid Amount',
      'Outstanding',
      'Status',
      'Paid Date',
      'Approved By',
      'Payment Mode',
    ];
    const detailHeaderRow = detailSheet.addRow(detailHeaders);
    detailHeaderRow.height = 30;
    detailHeaderRow.eachCell((cell) => {
      cell.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      applyThinBorder(cell);
    });

    for (const rowData of rows) {
      for (const month of monthColumns) {
        const cellData = rowData.cells[month.key];
        if (cellData.status === 'No Bill') continue;
        const detailRow = detailSheet.addRow([
          rowData.flat_label,
          rowData.resident_name,
          month.full_label,
          cellData.total_amount,
          cellData.paid_amount,
          cellData.outstanding,
          cellData.status,
          cellData.paid_date_label || '',
          cellData.payment_details.length
            ? Array.from(new Set(cellData.payment_details.map((p) => p.approved_by))).join(', ')
            : '',
          cellData.payment_details.length
            ? Array.from(new Set(cellData.payment_details.map((p) => p.payment_mode))).join(', ')
            : '',
        ]);
        detailRow.eachCell((cell) => {
          applyThinBorder(cell);
          cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        });
        detailRow.getCell(1).font = { bold: true, size: 10 };
        detailRow.getCell(2).alignment = { horizontal: 'left', vertical: 'middle' };
        detailRow.getCell(4).numFmt = '#,##0.00';
        detailRow.getCell(5).numFmt = '#,##0.00';
        detailRow.getCell(6).numFmt = '#,##0.00';
        const detailStyle = statusStyles[cellData.status];
        detailRow.getCell(7).fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: detailStyle.fill },
        };
        detailRow.getCell(7).font = { bold: true, color: { argb: detailStyle.font } };
      }
    }

    detailSheet.views = [{ state: 'frozen', ySplit: 1 }];
    detailSheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: detailHeaders.length },
    };
    for (let columnIndex = 1; columnIndex <= detailHeaders.length; columnIndex += 1) {
      const column = detailSheet.getColumn(columnIndex);
      if (columnIndex === 1) column.width = 12;
      else if (columnIndex === 2) column.width = 24;
      else if (columnIndex === 3) column.width = 16;
      else if (columnIndex >= 4 && columnIndex <= 6) column.width = 15;
      else if (columnIndex === 7) column.width = 12;
      else if (columnIndex === 8) column.width = 16;
      else if (columnIndex === 9) column.width = 24;
      else column.width = 16;
    }

    const buffer = await workbook.xlsx.writeBuffer();

    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      'YEARLY_EXPORT_DOWNLOADED',
      yearFrom,
      { yearFrom, monthFrom, yearTo, monthTo }
    );

    const fileLabel = `${MONTH_SHORT[monthFrom - 1]}-${yearFrom}_to_${MONTH_SHORT[monthTo - 1]}-${yearTo}`;
    return new NextResponse(Buffer.from(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="maintenance-register-${fileLabel}.xlsx"`,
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
