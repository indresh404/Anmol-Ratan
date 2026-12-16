import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerAuthClient } from '@/lib/supabase/ssr';
import { connection } from 'next/server';

export interface AdminSession {
  userId: string;
  name: string;
  email: string;
  role: 'Admin' | 'SuperAdmin';
}

export async function getAdminSession(): Promise<AdminSession | null> {
  await connection();
  try {
    const supabase = await createSupabaseServerAuthClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) return null;

    const adminClient = getSupabaseAdminClient();
    const { data: profile, error: profileError } = await adminClient
      .from('users')
      .select('id, email, name, user_type, active')
      .eq('id', user.id)
      .maybeSingle();

    if (profileError || !profile || !profile.active) return null;
    if (profile.user_type !== 'Admin' && profile.user_type !== 'SuperAdmin') {
      return null;
    }

    return {
      userId: profile.id,
      name: profile.name || 'Committee Member',
      email: profile.email || user.email || '',
      role: profile.user_type,
    };
  } catch {
    return null;
  }
}
