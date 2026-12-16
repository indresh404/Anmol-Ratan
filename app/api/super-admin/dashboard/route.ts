import { NextResponse } from 'next/server';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import {
  calculateLateChargesPaise,
  calculateMaintenanceAmountPaise,
  getSocietyDate,
  getSuperAdminSettings,
} from '@/lib/super-admin/database';

export async function GET() {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const admin = getSupabaseAdminClient();
    const settings = await getSuperAdminSettings();
    const today = getSocietyDate(settings);
    const year = Number(today.slice(0, 4));
    const [
      { data: rooms, error: roomsError },
      { data: assignments, error: assignmentsError },
      { data: accounts, error: accountsError },
      { data: payments, error: paymentsError },
      { data: auditLogs, error: auditError },
    ] = await Promise.all([
      admin.from('rooms')      .select('id, wing, room_number, bhk, monthly_fee_paise'),
      admin.from('user_rooms').select('room_id, user_id, approved'),
      admin.from('users').select('id, user_type, active'),
      admin
        .from('maintenance_payments')
        .select('room_id, billing_month, status, paid_amount_paise, maintenance_amount_paise, late_penalty_paise, due_date')
        .eq('billing_year', year),
      admin
        .from('auth_audit_logs')
        .select('id, event_type, actor_email, created_at')
        .order('created_at', { ascending: false })
        .limit(5),
    ]);

    for (const error of [roomsError, assignmentsError, accountsError, paymentsError, auditError]) {
      if (error) throw new Error(error.message);
    }

    const roomRows = rooms ?? [];
    const accountRows = accounts ?? [];
    const activeAdmins = accountRows.filter(
      (account) => account.user_type === 'Admin' && account.active
    ).length;
    const inactiveAccounts = accountRows.filter((account) => !account.active).length;
    const activeAssignments = (assignments ?? []).filter((assignment) => assignment.approved);
    const assignedResidentIds = new Set(activeAssignments.map((assignment) => assignment.user_id));
    const activeResidents = accountRows.filter(
      (account) => account.user_type === 'Resident' && account.active && assignedResidentIds.has(account.id)
    ).length;
    const inactiveResidents = accountRows.filter(
      (account) => account.user_type === 'Resident' && !account.active
    ).length;
    const occupiedRoomIds = new Set(activeAssignments.map((assignment) => assignment.room_id));
    const paymentsForYear = payments ?? [];
    const paidPayments = paymentsForYear.filter((payment) => payment.status === 'PAID');
    const monthsDue = Number(today.slice(5, 7));
    const duePayments = roomRows
      .filter((room) => occupiedRoomIds.has(room.id))
      .flatMap((room) =>
        Array.from({ length: monthsDue }, (_, index) => {
          const dueDay = Math.min(28, Math.max(1, Number(settings.late_penalty.dueDay) || 15));
          const payment = paymentsForYear.find(
            (row) => row.room_id === room.id && Number(row.billing_month) === index + 1
          );
          const dueDate =
            payment?.due_date || `${year}-${String(index + 1).padStart(2, '0')}-${String(dueDay).padStart(2, '0')}`;
          if (payment?.status === 'PAID') return null;
          const maintenanceAmountPaise = payment?.maintenance_amount_paise != null
            ? Number(payment.maintenance_amount_paise)
            : calculateMaintenanceAmountPaise(settings, {
                bhk: String(room.bhk || ''),
                wing: String(room.wing || ''),
                occupancy: 'Owner',
                effectiveDate: dueDate,
                fallbackPaise: Number(room.monthly_fee_paise),
              });
          const lateChargesPaise = calculateLateChargesPaise(settings, maintenanceAmountPaise, dueDate, today);
          return {
            dueDate,
            amountPaise: maintenanceAmountPaise + Math.max(lateChargesPaise, Number(payment?.late_penalty_paise || 0)),
          };
        })
      )
      .filter((payment) => payment !== null);
    const latePayments = duePayments.filter((payment) => payment.dueDate < today);
    const activeRules = settings.maintenance_rules.filter((rule) => rule.status === 'ACTIVE');
    const interestRule = settings.interest_rules[0];
    const recentActivities = (auditLogs ?? []).map((log) => ({
      id: String(log.id),
      actor: log.actor_email || 'System',
      action: log.event_type,
      module: 'SUPER_ADMIN',
      timestamp: log.created_at,
    }));

    return NextResponse.json(
      {
        stats: {
          totalWings: new Set(roomRows.map((room) => room.wing)).size,
          totalFloors: new Set(
            roomRows.map((room) => String(room.room_number).slice(0, 1))
          ).size,
          totalFlats: roomRows.length,
          occupiedFlats: occupiedRoomIds.size,
          totalResidents: activeResidents,
          activeAdmins,
          inactiveAccounts,
          systemAlerts: latePayments.length,
          yearPaidCount: paidPayments.length,
          yearUnpaidCount: duePayments.length,
          yearPaidPaise: paidPayments.reduce((sum, payment) => sum + Number(payment.paid_amount_paise), 0),
          yearOutstandingPaise: duePayments.reduce((sum, payment) => sum + payment.amountPaise, 0),
        },
        society: {
          societyName: settings.society.societyName || 'Society Management',
          buildingName: settings.society.buildingName || '',
          city: settings.society.city || '',
          financialYear: settings.society.financialYear || `${year}-${year + 1}`,
          billingCycle: settings.society.billingCycle || 'MONTHLY',
        },
        configStatus: {
          maintenanceRulesCount: activeRules.length,
          interestEnabled: interestRule?.enabled === true,
          interestRateBps: Number(interestRule?.annualRateBps || 0),
        },
        recentActivities,
        lastBackup: null,
        accountDistribution: {
          activeAdmins,
          inactiveAdmins: accountRows.filter(
            (account) => account.user_type === 'Admin' && !account.active
          ).length,
          activeResidents,
          inactiveResidents,
        },
        viewer: { id: session.userId, email: session.email },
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
