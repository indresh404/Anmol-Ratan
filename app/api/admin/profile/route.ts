import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminSession } from '@/lib/admin/auth';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(80),
  phone: z.string().trim().min(8, 'Valid phone number is required').max(20),
});

export async function GET() {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from('users')
      .select('user_id, email, name, phone, type, status, created_at, updated_at')
      .eq('user_id', session.userId)
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json({ error: error?.message || 'Profile not found' }, { status: 404 });
    }

    return NextResponse.json(
      {
        profile: {
          id: data.user_id,
          email: data.email,
          name: data.name,
          phone: data.phone,
          user_type: data.type,
          profile_completed: true,
          active: String(data.status || '').toLowerCase() === 'active',
          created_at: data.created_at,
          updated_at: data.updated_at,
        },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load profile' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid profile data' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from('users')
      .update({
        name: parsed.data.name,
        phone: parsed.data.phone,
      })
      .eq('user_id', session.userId)
      .select('user_id, email, name, phone, type, status, created_at, updated_at')
      .single();

    if (error || !data) {
      return NextResponse.json({ error: error?.message || 'Failed to update profile' }, { status: 500 });
    }

    return NextResponse.json({
      profile: {
        id: data.user_id,
        email: data.email,
        name: data.name,
        phone: data.phone,
        user_type: data.type,
        profile_completed: true,
        active: String(data.status || '').toLowerCase() === 'active',
        created_at: data.created_at,
        updated_at: data.updated_at,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update profile' },
      { status: 500 }
    );
  }
}
