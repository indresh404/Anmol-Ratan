import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { appendAuditLog, readDatabase, writeDatabase } from '@/lib/super-admin/store';

const reviewSchema = z.object({
  id: z.string().min(1),
  decision: z.enum(['APPROVED', 'REJECTED', 'INFO_REQUESTED']),
  reviewNote: z.string().min(3, 'A mandatory reason/note is required'),
});

export async function GET() {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const db = readDatabase();
  return NextResponse.json({ adjustments: db.financialAdjustments });
}

export async function PATCH(req: Request) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = reviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid review' }, { status: 400 });
    }

    const db = readDatabase();
    const adj = db.financialAdjustments.find((a) => a.id === parsed.data.id);
    if (!adj) return NextResponse.json({ error: 'Request not found' }, { status: 404 });

    const prevStatus = adj.status;
    adj.status = parsed.data.decision;
    adj.reviewedBy = session.name;
    adj.reviewedAt = new Date().toISOString();
    adj.reviewNote = parsed.data.reviewNote;

    appendAuditLog(db, {
      userId: session.userId,
      actor: session.name,
      role: 'SUPER_ADMIN',
      action: `FINANCIAL_${parsed.data.decision}`,
      module: 'FINANCIAL_CONTROLS',
      relatedRecordId: adj.id,
      previousValue: { status: prevStatus },
      newValue: { status: adj.status, paymentId: adj.paymentId, amountPaise: adj.adjustmentAmountPaise },
      reason: parsed.data.reviewNote,
    });

    writeDatabase(db);
    return NextResponse.json({ adjustment: adj });
  } catch {
    return NextResponse.json({ error: 'Failed to process financial control' }, { status: 500 });
  }
}
