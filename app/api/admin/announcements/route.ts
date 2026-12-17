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
    const [{ data, error }, { data: users }] = await Promise.all([
      supabase
        .from('announcements')
        .select('id, title, message, scope, status, created_by, published_at')
        .order('published_at', { ascending: false }),
      supabase.from('users').select('user_id, name'),
    ]);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const userById = new Map<string, string>();
    for (const u of users || []) userById.set(u.user_id, u.name || 'Admin');

    const announcements = (data || []).map((a) => ({
      id: a.id,
      title: a.title,
      message: a.message,
      publishedDate: String(a.published_at || '').slice(0, 10),
      scope: a.scope,
      status: a.status,
      author: a.created_by ? userById.get(a.created_by) || 'Admin' : 'Admin',
    }));

    return NextResponse.json({ announcements }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load announcements.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const title = String(body?.title || '').trim();
    const message = String(body?.message || '').trim();
    const scope = String(body?.scope || 'All Residents').trim();

    if (!title || !message) {
      return NextResponse.json({ error: 'Title and message are required.' }, { status: 400 });
    }

    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from('announcements')
      .insert({
        title,
        message,
        scope,
        status: 'PUBLISHED',
        created_by: session.userId,
        published_at: new Date().toISOString(),
      })
      .select('id, title, message, scope, status, published_at')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      announcement: {
        id: data.id,
        title: data.title,
        message: data.message,
        publishedDate: String(data.published_at || '').slice(0, 10),
        scope: data.scope,
        status: data.status,
        author: session.name,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to publish announcement.' },
      { status: 500 }
    );
  }
}
