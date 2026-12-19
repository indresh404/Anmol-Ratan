import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { getAdminSession } from '@/lib/admin/auth';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await context.params;
    const paymentId = Number(id);
    const body = await request.json().catch(() => ({}));
    const reason = String(body?.reason || '').trim();

    if (!paymentId || !reason) {
      return NextResponse.json(
        { error: 'Payment ID and rejection reason are required.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdminClient();
    const { data: payment, error: payErr } = await supabase
      .from('payments')
      .select('payment_id, status')
      .eq('payment_id', paymentId)
      .maybeSingle();

    if (payErr || !payment) {
      return NextResponse.json({ error: 'Payment not found.' }, { status: 404 });
    }

    const currentStatus = String(payment.status || '').trim().toLowerCase();
    if (currentStatus !== 'pending' && currentStatus !== 'submitted') {
      return NextResponse.json(
        { error: `Payment has already been ${currentStatus}.` },
        { status: 409 }
      );
    }

    const { error: updErr } = await supabase
      .from('payments')
      .update({
        status: 'Rejected',
        rejection_reason: reason,
        verified_by: session.userId,
        verified_at: new Date().toISOString(),
      })
      .eq('payment_id', paymentId)
      .eq('status', payment.status);

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Rejection failed.' },
      { status: 500 }
    );
  }
}
