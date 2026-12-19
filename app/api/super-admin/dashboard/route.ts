import { NextResponse } from 'next/server';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { syncOverdueLateFees } from '@/lib/billing/interest';

interface UserRow {
  user_id: string;
  name: string | null;
  email: string;
  type: string;
  status: string;
}

interface FlatRow {
  flat_id: number | string;
  wing: string;
  room_no: string;
  bhk: number;
}

interface AssignmentRow {
  assignment_id: number | string;
  resident_id: string;
  flat_id: number | string;
  approval_status: string;
  created_at: string;
  ended_at: string | null;
}

interface BillRow {
  bill_id: number | string;
  flat_id: number | string;
  assignment_id: number | string;
  billing_month: number;
  billing_year: number;
  total_amount: number | string;
  due_date: string;
  status: string;
}

interface PaymentRow {
  payment_id: number | string;
  resident_id: string;
  bill_id: number | string;
  amount: number | string;
  payment_method: string;
  status: string;
  submitted_at: string;
  verified_at: string | null;
}

interface ChargeRow {
  charge_id: number | string;
  is_active: boolean;
}

export async function GET() {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const admin = getSupabaseAdminClient();
    await syncOverdueLateFees(admin);
    const [usersRes, flatsRes, assignmentsRes, billsRes, paymentsRes, chargesRes] =
      await Promise.all([
        admin.from('users').select('user_id, name, email, type, status'),
        admin.from('flats').select('flat_id, wing, room_no, bhk'),
        admin
          .from('flat_assignments')
          .select('assignment_id, resident_id, flat_id, approval_status, created_at, ended_at'),
        admin
          .from('maintenance_bills')
          .select(
            'bill_id, flat_id, assignment_id, billing_month, billing_year, total_amount, due_date, status'
          ),
        admin
          .from('payments')
          .select(
            'payment_id, resident_id, bill_id, amount, payment_method, status, submitted_at, verified_at'
          ),
        admin.from('maintenance_charges').select('charge_id, is_active'),
      ]);

    for (const res of [usersRes, flatsRes, assignmentsRes, billsRes, paymentsRes, chargesRes]) {
      if (res.error) throw new Error(res.error.message);
    }

    const users = (usersRes.data ?? []) as UserRow[];
    const flats = (flatsRes.data ?? []) as FlatRow[];
    const assignments = (assignmentsRes.data ?? []) as AssignmentRow[];
    const bills = (billsRes.data ?? []) as BillRow[];
    const payments = (paymentsRes.data ?? []) as PaymentRow[];
    const charges = (chargesRes.data ?? []) as ChargeRow[];

    const userName = new Map(users.map((u) => [u.user_id, u.name || u.email]));
    const flatLabel = new Map(
      flats.map((f) => [String(f.flat_id), `${f.wing}-${f.room_no} (${f.bhk} BHK)`])
    );
    const billById = new Map(bills.map((b) => [String(b.bill_id), b]));

    const pendingAssignments = assignments.filter((a) => a.approval_status === 'Pending');
    const paidBills = bills.filter((b) => b.status === 'Paid');
    const unpaidBills = bills.filter((b) => b.status !== 'Paid');
    const overdueBills = bills.filter((b) => b.status === 'Overdue');
    const pendingPayments = payments.filter((p) => p.status === 'Pending');
    const approvedPayments = payments.filter((p) => p.status === 'Approved');

    const totalBilled = bills.reduce((sum, b) => sum + Number(b.total_amount || 0), 0);
    const totalCollected = approvedPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const totalOutstanding = unpaidBills.reduce((sum, b) => sum + Number(b.total_amount || 0), 0);

    const recentPayments = [...payments]
      .sort((a, b) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime())
      .slice(0, 6)
      .map((p) => {
        const bill = billById.get(String(p.bill_id));
        return {
          id: String(p.payment_id),
          residentName: userName.get(p.resident_id) ?? 'Resident',
          billLabel: bill
            ? `${String(bill.billing_month).padStart(2, '0')}/${bill.billing_year} · ${flatLabel.get(String(bill.flat_id)) ?? 'Flat'}`
            : `Bill #${p.bill_id}`,
          amount: Number(p.amount || 0),
          method: p.payment_method,
          status: p.status,
          submittedAt: p.submitted_at,
        };
      });

    const recentAssignments = [...assignments]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 6)
      .map((a) => ({
        id: String(a.assignment_id),
        residentName: userName.get(a.resident_id) ?? 'Resident',
        flatLabel: flatLabel.get(String(a.flat_id)) ?? `Flat #${a.flat_id}`,
        status: a.approval_status,
        createdAt: a.created_at,
      }));

    return NextResponse.json(
      {
        stats: {
          totalFlats: flats.length,
          activeResidents: users.filter((u) => u.type === 'resident' && u.status === 'active')
            .length,
          activeAdmins: users.filter((u) => u.type === 'admin' && u.status === 'active').length,
          pendingAssignments: pendingAssignments.length,
          totalBills: bills.length,
          paidBills: paidBills.length,
          unpaidBills: unpaidBills.length,
          overdueBills: overdueBills.length,
          pendingPayments: pendingPayments.length,
          activeCharges: charges.filter((c) => c.is_active).length,
          totalBilled,
          totalCollected,
          totalOutstanding,
        },
        recentPayments,
        recentAssignments,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load dashboard.' },
      { status: 500 }
    );
  }
}
