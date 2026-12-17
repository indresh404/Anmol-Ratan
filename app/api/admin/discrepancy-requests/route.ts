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
    const [{ data, error }, { data: flats }, { data: users }] = await Promise.all([
      supabase
        .from('discrepancy_requests')
        .select('id, request_code, resident_id, flat_id, category, related_ref, description, status, admin_response, created_at')
        .order('created_at', { ascending: false }),
      supabase.from('flats').select('flat_id, wing, room_no'),
      supabase.from('users').select('user_id, name'),
    ]);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const flatById = new Map<number, { wing: string; room_no: string }>();
    for (const f of flats || []) flatById.set(f.flat_id, f);

    const userById = new Map<string, string>();
    for (const u of users || []) userById.set(u.user_id, u.name || 'Resident');

    const requests = (data || []).map((r) => {
      const flat = r.flat_id ? flatById.get(r.flat_id) : undefined;
      return {
        id: r.id,
        requestId: r.request_code,
        flatNumber: flat ? `${flat.wing}-${flat.room_no}` : '—',
        wing: flat?.wing || 'A',
        residentName: r.resident_id ? userById.get(r.resident_id) || 'Resident' : 'Resident',
        category: r.category,
        submittedDate: String(r.created_at || '').slice(0, 10),
        relatedRef: r.related_ref || '—',
        description: r.description,
        status: r.status,
        adminResponse: r.admin_response || undefined,
      };
    });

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
    const adminResponse = String(body?.adminResponse || '').trim() || null;

    if (!id || !status) {
      return NextResponse.json({ error: 'Request ID and status are required.' }, { status: 400 });
    }

    const supabase = getSupabaseAdminClient();
    const { error } = await supabase
      .from('discrepancy_requests')
      .update({
        status,
        admin_response: adminResponse,
        reviewed_by: session.userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update request.' },
      { status: 500 }
    );
  }
}
