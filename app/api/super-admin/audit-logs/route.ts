import { NextResponse } from 'next/server';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

interface UserRow {
  user_id: string;
  name: string | null;
  email: string;
  type: 'super_admin' | 'admin' | 'resident';
}

interface FlatRow {
  flat_id: number | string;
  wing: string;
  room_no: string;
}

interface ChargeRow {
  charge_id: number | string;
  charge_name: string;
  effective_from: string;
}

interface AssignmentRow {
  assignment_id: number | string;
  resident_id: string;
  flat_id: number | string;
}

interface BillRow {
  bill_id: number | string;
  flat_id: number | string;
  assignment_id: number | string;
  billing_month: number;
  billing_year: number;
}

interface PaymentRow {
  payment_id: number | string;
  resident_id: string;
  bill_id: number | string;
  amount: number | string;
}

interface AuditRow {
  id: number | string;
  event_type: string;
  actor_id: string | null;
  actor_email: string | null;
  target_user_id: string | null;
  target_email: string | null;
  metadata: unknown;
  created_at: string;
}

const ROLE_LABEL: Record<UserRow['type'], string> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  resident: 'Resident',
};

function humanise(value: string): string {
  const text = value.replace(/_/g, ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function moduleFor(eventType: string): string {
  if (
    eventType.startsWith('ACCOUNT_') ||
    eventType.startsWith('ADMIN_') ||
    eventType.startsWith('RESIDENT_')
  ) {
    return 'Accounts';
  }
  if (eventType.startsWith('FLAT_') || eventType.startsWith('ASSIGNMENT_')) {
    return 'Flats & Assignments';
  }
  if (eventType.startsWith('CHARGE_')) return 'Maintenance Charges';
  if (eventType.startsWith('BILL')) return 'Billing';
  if (eventType.startsWith('PAYMENT_')) return 'Payments';
  return 'Authentication';
}

export async function GET() {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const admin = getSupabaseAdminClient();
    const [logsRes, usersRes, flatsRes, chargesRes, assignmentsRes, billsRes, paymentsRes] =
      await Promise.all([
        admin
          .from('auth_audit_logs')
          .select('id, event_type, actor_id, actor_email, target_user_id, target_email, metadata, created_at')
          .order('created_at', { ascending: false })
          .limit(500),
        admin.from('users').select('user_id, name, email, type'),
        admin.from('flats').select('flat_id, wing, room_no'),
        admin.from('maintenance_charges').select('charge_id, charge_name, effective_from'),
        admin.from('flat_assignments').select('assignment_id, resident_id, flat_id'),
        admin
          .from('maintenance_bills')
          .select('bill_id, flat_id, assignment_id, billing_month, billing_year'),
        admin.from('payments').select('payment_id, resident_id, bill_id, amount'),
      ]);

    for (const res of [logsRes, usersRes, flatsRes, chargesRes, assignmentsRes, billsRes, paymentsRes]) {
      if (res.error) throw new Error(res.error.message);
    }

    const users = (usersRes.data ?? []) as UserRow[];
    const usersById = new Map(users.map((u) => [u.user_id, u]));
    const usersByEmail = new Map(users.map((u) => [u.email.toLowerCase(), u]));
    const flats = new Map(((flatsRes.data ?? []) as FlatRow[]).map((f) => [String(f.flat_id), f]));
    const charges = new Map(
      ((chargesRes.data ?? []) as ChargeRow[]).map((c) => [String(c.charge_id), c])
    );
    const assignments = new Map(
      ((assignmentsRes.data ?? []) as AssignmentRow[]).map((a) => [
        String(a.assignment_id),
        a,
      ])
    );
    const bills = new Map(((billsRes.data ?? []) as BillRow[]).map((b) => [String(b.bill_id), b]));
    const payments = new Map(
      ((paymentsRes.data ?? []) as PaymentRow[]).map((p) => [String(p.payment_id), p])
    );

    const flatLabel = (id: string | number | null | undefined) => {
      const flat = id != null ? flats.get(String(id)) : undefined;
      return flat ? `${flat.wing}-${flat.room_no}` : '';
    };
    const userName = (id: string | null | undefined) => {
      const user = id ? usersById.get(id) : undefined;
      return user?.name || user?.email || '';
    };
    const billLabel = (bill: BillRow) =>
      `${String(bill.billing_month).padStart(2, '0')}/${bill.billing_year}`;

    const logs = ((logsRes.data ?? []) as AuditRow[]).map((log) => {
      const metadata =
        log.metadata && typeof log.metadata === 'object' && !Array.isArray(log.metadata)
          ? (log.metadata as Record<string, unknown>)
          : {};
      const eventType = log.event_type;
      const actionLabel = humanise(eventType);
      const targetId =
        log.target_user_id ||
        (typeof metadata.targetId === 'string' ? metadata.targetId : '') ||
        '';
      const targetUser =
        (targetId ? usersById.get(targetId) : undefined) ||
        (typeof metadata.targetEmail === 'string'
          ? usersByEmail.get(metadata.targetEmail.toLowerCase())
          : undefined);
      const actorUser =
        (log.actor_id ? usersById.get(log.actor_id) : undefined) ||
        (log.actor_email ? usersByEmail.get(log.actor_email.toLowerCase()) : undefined);
      const actorName =
        (typeof metadata.actorName === 'string' && metadata.actorName) ||
        actorUser?.name ||
        log.actor_email ||
        'System';
      const actorEmail = log.actor_email || actorUser?.email || '';
      const actorRole = actorUser ? ROLE_LABEL[actorUser.type] : 'System';

      let targetName = '';
      let targetDetail = '';
      let description = '';

      if (eventType.startsWith('FLAT_')) {
        const label =
          (typeof metadata.flatName === 'string' && metadata.flatName) ||
          flatLabel(targetId) ||
          `Flat #${targetId}`;
        targetName = `Flat ${label}`;
        targetDetail = typeof metadata.bhk === 'number' ? `${metadata.bhk} BHK` : '';
        description = `${actorName} ${actionLabel.toLowerCase()} flat ${label}.`;
      } else if (eventType.startsWith('ASSIGNMENT_')) {
        const residentId = typeof metadata.residentId === 'string' ? metadata.residentId : '';
        const flatId = typeof metadata.flatId === 'string' ? metadata.flatId : '';
        const assignment = assignments.get(targetId);
        const finalResident = residentId || assignment?.resident_id || '';
        const finalFlat = flatId || assignment?.flat_id || '';
        const residentName = userName(finalResident) || 'Resident';
        const flatText = flatLabel(finalFlat) || `Flat #${finalFlat}`;
        targetName = residentName;
        targetDetail = `Flat ${flatText}`;
        description = `${actorName} ${actionLabel.toLowerCase()} ${residentName}'s flat assignment request for Flat ${flatText}.`;
      } else if (eventType.startsWith('CHARGE_')) {
        const charge = charges.get(targetId);
        const name =
          (typeof metadata.chargeName === 'string' && metadata.chargeName) ||
          charge?.charge_name ||
          `Charge #${targetId}`;
        targetName = name;
        targetDetail =
          typeof metadata.rate === 'number'
            ? `Rate ₹${metadata.rate}`
            : typeof metadata.effectiveFrom === 'string'
              ? `Effective ${metadata.effectiveFrom}`
              : '';
        description =
          eventType === 'CHARGE_RATE_REVISED'
            ? `${actorName} revised the rate for ${name} to ₹${String(metadata.rate ?? '')} effective ${String(metadata.effectiveFrom ?? '')}.`
            : `${actorName} ${actionLabel.toLowerCase()} "${name}".`;
      } else if (eventType === 'BILLS_GENERATED') {
        const month = Number(metadata.billingMonth || 0);
        const year = Number(metadata.billingYear || 0);
        const period = month && year ? `${String(month).padStart(2, '0')}/${year}` : String(targetId);
        const generated = Number(metadata.generated || 0);
        targetName = `Billing period ${period}`;
        targetDetail = `${generated} bill${generated === 1 ? '' : 's'} generated`;
        description = `${actorName} generated ${generated} monthly maintenance bill${generated === 1 ? '' : 's'} for ${period}.`;
      } else if (eventType.startsWith('BILL_')) {
        const flatName = typeof metadata.flatName === 'string' ? metadata.flatName : '';
        const period = typeof metadata.period === 'string' ? metadata.period : '';
        const amount = Number(metadata.totalAmount || 0);
        targetName = flatName ? `Flat ${flatName}` : `Bill #${targetId}`;
        targetDetail = [period, amount ? `₹${amount.toLocaleString('en-IN')}` : '']
          .filter(Boolean)
          .join(' · ');
        description =
          eventType === 'BILL_DELETED'
            ? `${actorName} deleted the bill${flatName ? ` for Flat ${flatName}` : ''}${period ? ` (${period})` : ''}.`
            : `${actorName} updated the bill${flatName ? ` for Flat ${flatName}` : ''}${period ? ` (${period})` : ''}${amount ? ` to ₹${amount.toLocaleString('en-IN')}` : ''}.`;
      } else if (eventType.startsWith('PAYMENT_')) {
        const payment = payments.get(targetId);
        const residentName = payment ? userName(payment.resident_id) || 'Resident' : 'Resident';
        const bill = payment ? bills.get(String(payment.bill_id)) : undefined;
        const period = bill ? billLabel(bill) : '';
        const flatText = bill ? flatLabel(bill.flat_id) : '';
        const amount = payment ? Number(payment.amount) : 0;
        targetName = residentName;
        targetDetail = [period ? `Bill ${period}` : '', flatText ? `Flat ${flatText}` : '']
          .filter(Boolean)
          .join(' · ');
        const reason = typeof metadata.reason === 'string' ? ` Reason: ${metadata.reason}` : '';
        description = `${actorName} ${actionLabel.toLowerCase()} ${residentName}'s payment of ₹${amount.toLocaleString('en-IN')}${period ? ` for bill ${period}` : ''}${reason}.`;
      } else if (targetUser || typeof metadata.targetEmail === 'string') {
        const name = targetUser?.name || userName(targetId) || String(metadata.targetEmail || '');
        const email = targetUser?.email || String(metadata.targetEmail || log.target_email || '');
        targetName = name || email || 'Account';
        targetDetail = email;
        const extra =
          typeof metadata.status === 'string'
            ? ` Status set to ${metadata.status}.`
            : typeof metadata.role === 'string'
              ? ` Role: ${metadata.role}.`
              : '';
        description = `${actorName} ${actionLabel.toLowerCase()} ${name || email}${email && email !== name ? ` (${email})` : ''}.${extra}`;
      } else {
        const name = log.target_email || targetId || 'System';
        targetName = name;
        targetDetail = targetId && targetId !== name ? targetId : '';
        description = `${actorName} performed ${actionLabel.toLowerCase()}${name && name !== 'System' ? ` for ${name}` : ''}.`;
      }

      if (typeof metadata.reason === 'string' && metadata.reason && !description.includes(metadata.reason)) {
        description = `${description} Reason: ${metadata.reason}`;
      }

      return {
        id: String(log.id),
        eventType,
        actionLabel,
        module: moduleFor(eventType),
        actorName,
        actorEmail,
        actorRole,
        targetName,
        targetDetail,
        description,
        metadata,
        createdAt: log.created_at,
      };
    });

    return NextResponse.json(
      { logs },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load audit logs.' },
      { status: 500 }
    );
  }
}
