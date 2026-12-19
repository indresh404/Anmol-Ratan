import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifySupabaseAccessToken } from '@/lib/supabase/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

const createSchema = z.object({
  category: z.string().trim().min(2, 'Category is required').max(80),
  title: z.string().trim().max(160).optional(),
  description: z.string().trim().min(5, 'Please describe your problem').max(1000),
  related_ref: z.string().trim().max(100).optional(),
});

export async function GET(req: NextRequest) {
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

    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from('posts')
      .select('id, request_code, title, category, related_ref, description, status, admin_response, reviewed_at, created_at, updated_at')
      .eq('post_type', 'PROBLEM')
      .eq('created_by', authUser.id)
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const requests = (data || []).map((r) => ({
      ...r,
      status: r.status === 'RESOLVED' ? 'RESOLVED' : 'UNDER_REVIEW',
    }));

    return NextResponse.json({ requests }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load problems' },
      { status: 500 }
    );
  }
}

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

    const { data: assign } = await supabase
      .from('flat_assignments')
      .select('flat_id')
      .eq('resident_id', authUser.id)
      .is('ended_at', null)
      .eq('approval_status', 'Approved')
      .limit(1)
      .maybeSingle();

    const { data, error } = await supabase
      .from('posts')
      .insert({
        post_type: 'PROBLEM',
        title: parsed.data.title || parsed.data.category,
        category: parsed.data.category,
        related_ref: parsed.data.related_ref || null,
        description: parsed.data.description,
        created_by: authUser.id,
        flat_id: assign?.flat_id ?? null,
        status: 'UNDER_REVIEW',
      })
      .select('id, status')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, request: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to submit problem' },
      { status: 500 }
    );
  }
}
