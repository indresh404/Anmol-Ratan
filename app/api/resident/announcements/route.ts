import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { verifySupabaseAccessToken } from '@/lib/supabase/server';

function extractBearerToken(req: NextRequest): string | null {
  const auth = req.headers.get('authorization');
  if (!auth?.startsWith('Bearer ')) return null;
  return auth.slice(7).trim();
}

export async function GET(req: NextRequest) {
  try {
    const token = extractBearerToken(req);
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const authUser = await verifySupabaseAccessToken(token);
    if (!authUser) {
      return NextResponse.json({ error: 'Invalid or expired session' }, { status: 401 });
    }

    const admin = getSupabaseAdminClient();

    const [{ data: userRow, error: userErr }, { data: detailRow }, { data: assignmentRow }] =
      await Promise.all([
        admin
          .from('users')
          .select('user_id, type, status')
          .eq('user_id', authUser.id)
          .maybeSingle(),
        admin
          .from('resident_details')
          .select('occupancy_type')
          .eq('resident_id', authUser.id)
          .maybeSingle(),
        admin
          .from('flat_assignments')
          .select('flat_id')
          .eq('resident_id', authUser.id)
          .eq('approval_status', 'Approved')
          .is('ended_at', null)
          .maybeSingle(),
      ]);

    if (userErr) throw new Error(userErr.message);
    if (!userRow || userRow.type !== 'resident' || userRow.status !== 'active') {
      return NextResponse.json({ error: 'This account is not an active resident.' }, { status: 403 });
    }

    let wing: string | null = null;
    if (assignmentRow?.flat_id) {
      const { data: flat } = await admin
        .from('flats')
        .select('wing')
        .eq('flat_id', assignmentRow.flat_id)
        .maybeSingle();
      wing = flat?.wing ? String(flat.wing).toUpperCase() : null;
    }

    const occupancyType = detailRow?.occupancy_type ? String(detailRow.occupancy_type) : null;

    const [{ data, error }, { data: users }] = await Promise.all([
      admin
        .from('announcements')
        .select('id, title, message, scope, status, created_by, published_at')
        .eq('status', 'PUBLISHED')
        .order('published_at', { ascending: false })
        .limit(20),
      admin.from('users').select('user_id, name'),
    ]);

    if (error) throw new Error(error.message);

    const userById = new Map<string, string>();
    for (const u of users || []) userById.set(String(u.user_id), String(u.name || 'Admin'));

    const announcements = (data || [])
      .filter((a) => {
        const scope = String(a.scope || 'All Residents');
        if (scope === 'All Residents') return true;
        if (scope === 'Owners Only') return occupancyType === 'Owner';
        if (scope === 'Wing A') return wing === 'A';
        if (scope === 'Wing B') return wing === 'B';
        if (scope === 'Wing C') return wing === 'C';
        return true;
      })
      .map((a) => ({
        id: a.id,
        title: a.title,
        message: a.message,
        publishedDate: String(a.published_at || '').slice(0, 10),
        scope: a.scope,
        author: a.created_by ? userById.get(String(a.created_by)) || 'Admin' : 'Admin',
      }));

    return NextResponse.json({ announcements }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load announcements.' },
      { status: 500 }
    );
  }
}
