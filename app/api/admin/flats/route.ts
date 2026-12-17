import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { getAdminSession } from '@/lib/admin/auth';
import { computeBillStatus, isVerifiedPaymentStatus } from '@/lib/admin/calculations';

export async function GET() {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const supabase = getSupabaseAdminClient();

    const [
      { data: flatsRows, error: flatsErr },
      { data: assignments, error: assignErr },
      { data: usersRows, error: usersErr },
      { data: details, error: detailsErr },
      { data: bills, error: billsErr },
      { data: paymentsRows },
    ] = await Promise.all([
      supabase
        .from('flats')
        .select('flat_id, wing, room_no, bhk, created_at')
        .order('wing', { ascending: true })
        .order('room_no', { ascending: true }),
      supabase
        .from('flat_assignments')
        .select(
          'assignment_id, resident_id, flat_id, approval_status, approved_at, created_at, ended_at'
        )
        .order('created_at', { ascending: false }),
      supabase
        .from('users')
        .select('user_id, name, email, phone, status'),
      supabase
        .from('resident_details')
        .select('resident_id, occupancy_type, two_wheeler_count, four_wheeler_count'),
      supabase
        .from('maintenance_bills')
        .select('bill_id, flat_id, billing_month, billing_year, total_amount, due_date, status')
        .order('billing_year', { ascending: false })
        .order('billing_month', { ascending: false }),
      supabase.from('payments').select('bill_id, amount, status'),
    ]);

    const firstErr = flatsErr || assignErr || usersErr || detailsErr || billsErr;
    if (firstErr) {
      return NextResponse.json({ error: firstErr.message }, { status: 500 });
    }

    const usersById = new Map<
      string,
      { user_id: string; name: string | null; email: string | null; phone: string | null; status: string | null }
    >();
    for (const u of usersRows || []) {
      usersById.set(u.user_id, u);
    }

    const detailsByResident = new Map<
      string,
      { occupancy_type: string; two_wheeler_count: number; four_wheeler_count: number }
    >();
    for (const d of details || []) {
      detailsByResident.set(d.resident_id, {
        occupancy_type: d.occupancy_type || 'Owner',
        two_wheeler_count: Number(d.two_wheeler_count || 0),
        four_wheeler_count: Number(d.four_wheeler_count || 0),
      });
    }

    const assignmentsByFlat = new Map<number, typeof assignments>();
    for (const a of assignments || []) {
      const list = assignmentsByFlat.get(a.flat_id) || [];
      list.push(a);
      assignmentsByFlat.set(a.flat_id, list);
    }

    const paidByBillPaise = new Map<number, number>();
    for (const p of paymentsRows || []) {
      if (isVerifiedPaymentStatus(p.status) && p.bill_id) {
        paidByBillPaise.set(
          p.bill_id,
          (paidByBillPaise.get(p.bill_id) || 0) + Math.round(Number(p.amount || 0) * 100)
        );
      }
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const billsByFlat = new Map<number, typeof bills>();
    const outstandingByFlat = new Map<number, number>();
    const hasOverdueByFlat = new Map<number, boolean>();
    for (const b of bills || []) {
      const list = billsByFlat.get(b.flat_id) || [];
      list.push(b);
      billsByFlat.set(b.flat_id, list);

      const totalPaise = Math.round(Number(b.total_amount || 0) * 100);
      const paidPaise = paidByBillPaise.get(b.bill_id) || 0;
      const { status: computedStatus, remainingPaise } = computeBillStatus({
        dbStatus: b.status,
        totalPaise,
        paidPaise,
        dueDate: String(b.due_date || ''),
        today: todayStr,
      });

      if (remainingPaise > 0) {
        outstandingByFlat.set(
          b.flat_id,
          (outstandingByFlat.get(b.flat_id) || 0) + remainingPaise
        );
        if (computedStatus === 'OVERDUE') {
          hasOverdueByFlat.set(b.flat_id, true);
        }
      }
    }

    const flats = (flatsRows || []).map((f) => {
      const flatAssignments = assignmentsByFlat.get(f.flat_id) || [];
      const activeAssign = flatAssignments.find(
        (a) => !a.ended_at && String(a.approval_status || '').toLowerCase() === 'approved'
      );
      const userObj = activeAssign ? usersById.get(activeAssign.resident_id) || null : null;
      const resDetails = userObj?.user_id ? detailsByResident.get(userObj.user_id) : undefined;
      const outstandingPaise = outstandingByFlat.get(f.flat_id) || 0;
      const floor = Number(String(f.room_no || '1').charAt(0)) || 1;
      const occType = String(resDetails?.occupancy_type || '').toLowerCase();

      return {
        id: String(f.flat_id),
        flatId: f.flat_id,
        wing: f.wing,
        floor,
        flatNumber: `${f.wing}-${f.room_no}`,
        bhkType: `${f.bhk || 2} BHK`,
        occupancyStatus: !activeAssign
          ? 'VACANT'
          : occType === 'rent' || occType === 'tenant'
          ? 'TENANT_OCCUPIED'
          : 'OWNER_OCCUPIED',
        residentUserId: userObj?.user_id || null,
        ownerName: userObj?.name || 'Unassigned',
        ownerPhone: userObj?.phone || '—',
        ownerEmail: userObj?.email || '—',
        twoWheelers: resDetails?.two_wheeler_count ?? 0,
        fourWheelers: resDetails?.four_wheeler_count ?? 0,
        outstandingPaise,
        maintenanceStatus:
          outstandingPaise <= 0
            ? 'PAID'
            : hasOverdueByFlat.get(f.flat_id)
            ? 'OVERDUE'
            : 'DUE_SOON',
        assignments: flatAssignments.map((a) => {
          const u = usersById.get(a.resident_id);
          return {
            assignmentId: a.assignment_id,
            residentName: u?.name || 'Unknown',
            approvalStatus: a.approval_status,
            createdAt: a.created_at,
            endedAt: a.ended_at,
          };
        }),
        recentBills: (billsByFlat.get(f.flat_id) || []).slice(0, 5),
      };
    });

    return NextResponse.json({ flats }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load flats.' },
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
    const userId = String(body?.userId || '').trim();
    const phone = String(body?.phone || '').trim();
    const name = body?.name !== undefined ? String(body.name).trim() : undefined;

    if (!userId || !phone) {
      return NextResponse.json({ error: 'User ID and phone are required.' }, { status: 400 });
    }

    const supabase = getSupabaseAdminClient();
    const updatePayload: { phone: string; name?: string } = { phone };
    if (name) updatePayload.name = name;

    const { error } = await supabase
      .from('users')
      .update(updatePayload)
      .eq('user_id', userId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update contact.' },
      { status: 500 }
    );
  }
}
