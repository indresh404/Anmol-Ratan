import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerAuthClient } from '@/lib/supabase/ssr';
import { cookies } from 'next/headers';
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
    const cookieStore = await cookies();
    const hasSupabaseCookie = cookieStore
      .getAll()
      .some((c) => c.name.startsWith('sb-') && c.value.length > 0);
    if (!hasSupabaseCookie) return null;

    const supabase = await createSupabaseServerAuthClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) return null;

    const adminClient = getSupabaseAdminClient();
    const { data: profile, error: profileError } = await adminClient
      .from('users')
      .select('user_id, email, name, type, status')
      .eq('user_id', user.id)
      .maybeSingle();

    if (profileError || !profile) return null;
    if (String(profile.status || '').trim().toLowerCase() !== 'active') return null;
    const normalizedRole = String(profile.type || '').trim().toLowerCase();
    if (normalizedRole !== 'admin' && normalizedRole !== 'super_admin') {
      return null;
    }

    return {
      userId: profile.user_id,
      name: profile.name || 'Committee Member',
      email: profile.email || user.email || '',
      role: normalizedRole === 'super_admin' ? 'SuperAdmin' : 'Admin',
    };
  } catch {
    return null;
  }
}
