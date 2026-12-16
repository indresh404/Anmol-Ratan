import { NextRequest, NextResponse } from 'next/server';
import { verifySupabaseAccessToken } from '@/lib/supabase/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

export async function GET(req: NextRequest) {
  try {
    const auth = req.headers.get('authorization');
    const token = auth?.startsWith('Bearer ') ? auth.slice(7).trim() : null;
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const authUser = await verifySupabaseAccessToken(token);
    if (!authUser || !authUser.email) {
      return NextResponse.json({ error: 'Invalid or expired session' }, { status: 401 });
    }

    const adminClient = getSupabaseAdminClient();
    const { data, error } = await adminClient
      .from('resident_registration_requests')
      .select('id, status, rejection_reason')
      .ilike('email', authUser.email.trim().toLowerCase())
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      {
        status: data?.status || null,
        rejection_reason: data?.rejection_reason || null,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to check status' },
      { status: 500 }
    );
  }
}
