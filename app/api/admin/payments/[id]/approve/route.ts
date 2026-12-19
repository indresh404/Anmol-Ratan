import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { getAdminSession } from '@/lib/admin/auth';
import { syncOverdueLateFees } from '@/lib/billing/interest';

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await context.params;
    const paymentId = Number(id);
    if (!paymentId) {
      return NextResponse.json({ error: 'Invalid payment ID.' }, { status: 400 });
    }

    const supabase = getSupabaseAdminClient();
    await syncOverdueLateFees(supabase);
    const { error: rpcErr } = await supabase.rpc('admin_approve_payment', {
      p_payment_id: paymentId,
      p_admin_id: session.userId,
    });

    if (rpcErr) {
      const msg = rpcErr.message || 'Approval failed.';
      const status =
        msg.includes('already been') || msg.includes('exceeds remaining balance')
          ? 409
          : msg.includes('not found')
          ? 404
          : 400;
      return NextResponse.json({ error: msg }, { status });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Approval failed.' },
      { status: 500 }
    );
  }
}
