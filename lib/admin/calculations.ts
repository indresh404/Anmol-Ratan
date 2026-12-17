export function isVerifiedPaymentStatus(status: unknown): boolean {
  const st = String(status || '').trim().toLowerCase();
  return st === 'approved' || st === 'verified' || st === 'paid';
}

export function isPendingPaymentStatus(status: unknown): boolean {
  const st = String(status || '').trim().toLowerCase();
  return st === 'pending' || st === 'submitted';
}

export type ComputedBillStatus =
  | 'PAID'
  | 'CANCELLED'
  | 'PARTIALLY_PAID'
  | 'OVERDUE'
  | 'ISSUED';

export function computeBillStatus(params: {
  dbStatus: unknown;
  totalPaise: number;
  paidPaise: number;
  dueDate: string;
  today?: string;
}): { status: ComputedBillStatus; remainingPaise: number } {
  const raw = String(params.dbStatus || '').trim().toLowerCase();
  if (raw === 'cancelled') {
    return { status: 'CANCELLED', remainingPaise: 0 };
  }

  const remainingPaise = Math.max(0, params.totalPaise - params.paidPaise);
  if (raw === 'paid' || remainingPaise === 0) {
    return { status: 'PAID', remainingPaise: 0 };
  }

  if (params.paidPaise > 0) {
    return { status: 'PARTIALLY_PAID', remainingPaise };
  }

  const todayStr = params.today || new Date().toISOString().slice(0, 10);
  if (params.dueDate && params.dueDate < todayStr) {
    return { status: 'OVERDUE', remainingPaise };
  }

  return { status: 'ISSUED', remainingPaise };
}
