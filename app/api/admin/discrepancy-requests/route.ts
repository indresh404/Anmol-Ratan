import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { getAdminSession } from '@/lib/admin/auth';

export async function GET() {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const supabase = getSupabaseAdminClient();
    const [{ data, error }, { data: votes }, { data: flats }, { data: users }] = await Promise.all([
      supabase
        .from('posts')
        .select('id, request_code, title, description, category, related_ref, created_by, flat_id, status, admin_response, created_at')
        .eq('post_type', 'PROBLEM')
        .order('created_at', { ascending: false }),
      supabase.from('post_votes').select('post_id'),
      supabase.from('flats').select('flat_id, wing, room_no'),
      supabase.from('users').select('user_id, name'),
    ]);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const voteCounts = new Map<string, number>();
    for (const v of votes || []) {
      voteCounts.set(v.post_id, (voteCounts.get(v.post_id) || 0) + 1);
    }

    const flatById = new Map<number, { wing: string; room_no: string }>();
    for (const f of flats || []) flatById.set(f.flat_id, f);

    const userById = new Map<string, string>();
    for (const u of users || []) userById.set(u.user_id, u.name || 'Resident');

    const requests = (data || [])
      .map((r) => {
        const flat = r.flat_id ? flatById.get(r.flat_id) : undefined;
        return {
          id: r.id,
          requestId: r.request_code || String(r.id).slice(0, 8).toUpperCase(),
          flatNumber: flat ? `${flat.wing}-${flat.room_no}` : '—',
          wing: flat?.wing || 'A',
          residentName: r.created_by ? userById.get(r.created_by) || 'Resident' : 'Resident',
          category: r.category || r.title,
          submittedDate: String(r.created_at || '').slice(0, 10),
          relatedRef: r.related_ref || '—',
          description: r.description,
          status: r.status === 'RESOLVED' ? 'RESOLVED' : 'UNDER_REVIEW',
          upvotes: voteCounts.get(r.id) || 0,
        };
      })
      .sort((a, b) => b.upvotes - a.upvotes);

    return NextResponse.json({ requests }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load requests.' },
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
    const id = String(body?.id || '').trim();
    const status = String(body?.status || '').trim();

    if (!id || (status !== 'UNDER_REVIEW' && status !== 'RESOLVED')) {
      return NextResponse.json(
        { error: 'Valid Request ID and status (UNDER_REVIEW or RESOLVED) are required.' },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const supabase = getSupabaseAdminClient();
    const { data: updated, error } = await supabase
      .from('posts')
      .update({
        status,
        reviewed_by: session.userId,
        reviewed_at: now,
        updated_at: now,
      })
      .eq('id', id)
      .eq('post_type', 'PROBLEM')
      .select('id, status')
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!updated) {
      return NextResponse.json({ error: 'Problem record not found.' }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update request.' },
      { status: 500 }
    );
  }
}
