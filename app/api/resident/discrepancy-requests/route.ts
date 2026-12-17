import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifySupabaseAccessToken } from '@/lib/supabase/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

const createSchema = z.object({
  category: z.string().trim().min(2, 'Category is required').max(80),
  description: z.string().trim().min(5, 'Please describe your request').max(1000),
  related_ref: z.string().trim().max(100).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const auth = req.headers.get('authorization');
    const token = auth?.startsWith('Bearer ') ? auth.slice(7).trim() : null;
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const authUser = await verifySupabaseAccessToken(token);
    if (!authUser) {
      return NextResponse.json({ error: 'Invalid or expired session' }, { status: 401 });
    }

    const body = await req.json();
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid request data' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdminClient();

    // Resolve resident's approved flat from flat_assignments
    const { data: assign } = await supabase
      .from('flat_assignments')
      .select('flat_id')
      .eq('resident_id', authUser.id)
      .is('ended_at', null)
      .eq('approval_status', 'approved')
      .limit(1)
      .maybeSingle();

    const requestCode = `REQ-${String(Date.now()).slice(-5)}`;

    const { data, error } = await supabase
      .from('discrepancy_requests')
      .insert({
        request_code: requestCode,
        resident_id: authUser.id,
        flat_id: assign?.flat_id ?? null,
        category: parsed.data.category,
        related_ref: parsed.data.related_ref || null,
        description: parsed.data.description,
        status: 'OPEN',
      })
      .select('id, request_code, status')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, request: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to submit request' },
      { status: 500 }
    );
  }
}
