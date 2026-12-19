import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { getAdminSession } from '@/lib/admin/auth';
import { MONTH_NAMES } from '@/lib/society';
import { syncOverdueLateFees } from '@/lib/billing/interest';

interface FlatRow {
  flat_id: number;
  wing: string;
  room_no: string;
}

interface UserRow {
  user_id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
}

interface AssignmentRow {
  assignment_id: number;
  resident_id: string;
  flat_id: number;
}

interface BillRow {
  bill_id: number;
  assignment_id: number;
  flat_id: number;
  billing_month: number;
  billing_year: number;
  base_amount: number | string;
  late_fee: number | string;
  total_amount: number | string;
  due_date: string;
  status: string;
  generated_at: string;
}

interface PaymentRow {
  payment_id: number;
  bill_id: number;
  amount: number | string;
  payment_method: string | null;
  status: string;
  payment_date: string | null;
  verified_at: string | null;
  rejection_reason: string | null;
  submitted_at: string;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function billNumberFor(bill: { billing_year: number; billing_month: number; bill_id: number | string }): string {
  return `AR-${bill.billing_year}-${String(bill.billing_month).padStart(2, '0')}-${String(bill.bill_id).padStart(4, '0')}`;
}

function monthLabel(month: number, year: number): string {
  return `${MONTH_NAMES[month - 1] ?? `Month ${month}`} ${year}`;
}

export async function GET() {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const supabase = getSupabaseAdminClient();
    await syncOverdueLateFees(supabase);

    const today = new Date().toISOString().slice(0, 10);

    const [
      { data, error },
      { data: votes },
      { data: flats },
      { data: users },
      { data: assignments },
      { data: billsData },
      { data: paymentsData },
    ] = await Promise.all([
      supabase
        .from('posts')
        .select(
          'id, request_code, title, description, category, related_ref, created_by, flat_id, status, admin_response, reviewed_at, created_at'
        )
        .eq('post_type', 'PROBLEM')
        .order('created_at', { ascending: false }),
      supabase.from('post_votes').select('post_id'),
      supabase.from('flats').select('flat_id, wing, room_no'),
      supabase.from('users').select('user_id, name, email, phone'),
      supabase.from('flat_assignments').select('assignment_id, resident_id, flat_id'),
      supabase
        .from('maintenance_bills')
        .select(
          'bill_id, assignment_id, flat_id, billing_month, billing_year, base_amount, late_fee, total_amount, due_date, status, generated_at'
        )
        .order('billing_year', { ascending: false })
        .order('billing_month', { ascending: false })
        .order('bill_id', { ascending: false }),
      supabase
        .from('payments')
        .select(
          'payment_id, bill_id, amount, payment_method, status, payment_date, verified_at, rejection_reason, submitted_at'
        )
        .order('submitted_at', { ascending: false }),
    ]);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const voteCounts = new Map<string, number>();
    for (const v of votes || []) {
      voteCounts.set(v.post_id, (voteCounts.get(v.post_id) || 0) + 1);
    }

    const flatById = new Map<number, FlatRow>();
    for (const f of (flats || []) as FlatRow[]) flatById.set(Number(f.flat_id), f);

    const userById = new Map<string, UserRow>();
    for (const u of (users || []) as UserRow[]) userById.set(u.user_id, u);

    const assignmentById = new Map<number, AssignmentRow>();
    const assignmentsByResident = new Map<string, AssignmentRow[]>();
    for (const a of (assignments || []) as AssignmentRow[]) {
      assignmentById.set(Number(a.assignment_id), a);
      const list = assignmentsByResident.get(a.resident_id) || [];
      list.push(a);
      assignmentsByResident.set(a.resident_id, list);
    }

    const paymentsByBill = new Map<number, PaymentRow[]>();
    for (const p of (paymentsData || []) as PaymentRow[]) {
      const key = Number(p.bill_id);
      const list = paymentsByBill.get(key) || [];
      list.push(p);
      paymentsByBill.set(key, list);
    }

    const bills = (billsData || []) as BillRow[];
    const billsByAssignment = new Map<number, BillRow[]>();
    const billsByFlat = new Map<number, BillRow[]>();
    for (const b of bills) {
      const assignmentKey = Number(b.assignment_id);
      const byAssignment = billsByAssignment.get(assignmentKey) || [];
      byAssignment.push(b);
      billsByAssignment.set(assignmentKey, byAssignment);

      const flatKey = Number(b.flat_id);
      const byFlat = billsByFlat.get(flatKey) || [];
      byFlat.push(b);
      billsByFlat.set(flatKey, byFlat);
    }

    const historyCache = new Map<string, ReturnType<typeof buildResidentHistory>>();

    function buildResidentHistory(residentId: string | null, flatId: number | null) {
      const residentAssignments = residentId ? assignmentsByResident.get(residentId) || [] : [];
      const assignmentIds = new Set(residentAssignments.map((a) => Number(a.assignment_id)));
      let residentBills: BillRow[] = [];
      let resolvedFlatId: number | null = flatId;

      if (assignmentIds.size > 0) {
        residentBills = bills.filter((b) => assignmentIds.has(Number(b.assignment_id)));
        if (!resolvedFlatId) {
          resolvedFlatId = Number(residentAssignments[0]?.flat_id) || null;
        }
      } else if (flatId) {
        residentBills = billsByFlat.get(Number(flatId)) || [];
      }

      let paidTotal = 0;
      let outstandingTotal = 0;
      let overdueCount = 0;

      const historyBills = residentBills.map((b) => {
        const billPayments = paymentsByBill.get(Number(b.bill_id)) || [];
        const billNumber = billNumberFor(b);
        const paid = roundMoney(
          billPayments
            .filter((p) => p.status === 'Approved')
            .reduce((sum, p) => sum + Number(p.amount || 0), 0)
        );
        const total = roundMoney(Number(b.total_amount || 0));
        const outstanding = roundMoney(Math.max(0, total - paid));
        const overdue = outstanding > 0.009 && b.due_date && b.due_date < today;
        const status =
          outstanding <= 0.009
            ? 'Paid'
            : overdue
              ? 'Overdue'
              : b.status === 'Pending' || b.status === 'Overdue'
                ? b.status
                : 'Pending';

        paidTotal = roundMoney(paidTotal + paid);
        outstandingTotal = roundMoney(outstandingTotal + outstanding);
        if (status === 'Overdue') overdueCount += 1;

        return {
          bill_id: Number(b.bill_id),
          bill_number: billNumber,
          period_label: monthLabel(b.billing_month, b.billing_year),
          billing_month: b.billing_month,
          billing_year: b.billing_year,
          base_amount: roundMoney(Number(b.base_amount || 0)),
          late_fee: roundMoney(Number(b.late_fee || 0)),
          total_amount: total,
          paid_amount: paid,
          outstanding,
          due_date: b.due_date || null,
          status,
          payments: billPayments.map((p) => ({
            payment_id: Number(p.payment_id),
            amount: roundMoney(Number(p.amount || 0)),
            payment_method: p.payment_method || '—',
            status: p.status,
            payment_date: p.payment_date,
            submitted_at: p.submitted_at,
            verified_at: p.verified_at,
            rejection_reason: p.rejection_reason,
          })),
        };
      });

      return {
        flat_id: resolvedFlatId,
        total_bills: historyBills.length,
        total_paid: paidTotal,
        total_outstanding: outstandingTotal,
        overdue_bills: overdueCount,
        bills: historyBills,
      };
    }

    const requests = (data || [])
      .map((r) => {
        const flatId = r.flat_id ? Number(r.flat_id) : null;
        const flat = flatId ? flatById.get(flatId) : undefined;
        const user = r.created_by ? userById.get(r.created_by) : undefined;
        const category = String(r.category || r.title || 'Request');
        const title = String(r.title || category);
        const isBillRecheck =
          category.toLowerCase() === 'bill recheck' ||
          title.toLowerCase().startsWith('bill recheck');
        const cacheKey = `${r.created_by || 'anon'}:${flatId || 'none'}`;
        let residentHistory = historyCache.get(cacheKey);
        if (!residentHistory) {
          residentHistory = buildResidentHistory(r.created_by || null, flatId);
          historyCache.set(cacheKey, residentHistory);
        }

        let resolvedFlat = flat;
        if (!resolvedFlat && residentHistory.flat_id) {
          resolvedFlat = flatById.get(residentHistory.flat_id);
        }

        return {
          id: r.id,
          requestId: r.request_code || String(r.id).slice(0, 8).toUpperCase(),
          flatNumber: resolvedFlat ? `${resolvedFlat.wing}-${resolvedFlat.room_no}` : '—',
          wing: resolvedFlat?.wing || 'A',
          residentId: r.created_by || null,
          residentName: user?.name || user?.email || 'Resident',
          residentEmail: user?.email || null,
          residentPhone: user?.phone || null,
          title,
          category,
          isBillRecheck,
          billNumber: isBillRecheck ? r.related_ref || null : null,
          submittedDate: String(r.created_at || '').slice(0, 10),
          submittedAt: r.created_at || '',
          relatedRef: r.related_ref || null,
          description: r.description,
          status: r.status === 'RESOLVED' ? 'RESOLVED' : 'UNDER_REVIEW',
          upvotes: voteCounts.get(r.id) || 0,
          adminResponse: r.admin_response || null,
          reviewedAt: r.reviewed_at || null,
          residentHistory,
        };
      })
      .sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt)));

    return NextResponse.json({ requests }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load requests.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const id = String(body?.id || '').trim();
    const status = String(body?.status || '').trim();
    const hasResponse = body && Object.prototype.hasOwnProperty.call(body, 'admin_response');
    const adminResponse =
      hasResponse && typeof body.admin_response === 'string' ? body.admin_response.trim() : undefined;

    if (!id || (status !== 'UNDER_REVIEW' && status !== 'RESOLVED')) {
      return NextResponse.json(
        { error: 'Valid Request ID and status (UNDER_REVIEW or RESOLVED) are required.' },
        { status: 400 }
      );
    }
    if (adminResponse !== undefined && adminResponse.length > 1000) {
      return NextResponse.json(
        { error: 'Admin response must be 1000 characters or fewer.' },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const supabase = getSupabaseAdminClient();
    const updates: Record<string, unknown> = {
      status,
      reviewed_by: session.userId,
      reviewed_at: now,
      updated_at: now,
    };
    if (adminResponse !== undefined) {
      updates.admin_response = adminResponse || null;
    }

    const { data: updated, error } = await supabase
      .from('posts')
      .update(updates)
      .eq('id', id)
      .eq('post_type', 'PROBLEM')
      .select('id, status, admin_response, reviewed_at')
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!updated) {
      return NextResponse.json({ error: 'Problem record not found.' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, request: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update request.' },
      { status: 500 }
    );
  }
}
