import { getAdminSession } from '@/lib/admin/auth';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { verifySupabaseAccessToken } from '@/lib/supabase/server';
import { getSuperAdminSession } from '@/lib/super-admin/auth';
import type { NextRequest } from 'next/server';

export async function getDocumentManagerSession() {
  const adminSession = await getAdminSession();
  if (adminSession?.role === 'Admin') return adminSession;
  return getSuperAdminSession();
}

type DocumentAccess =
  | { ok: true }
  | { ok: false; status: number; error: string };

export async function authorizeDocumentAccess(request: NextRequest): Promise<DocumentAccess> {
  if (await getAdminSession()) return { ok: true };

  const authorization = request.headers.get('authorization') || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  if (!token) return { ok: false, status: 401, error: 'Unauthorized' };

  const authUser = await verifySupabaseAccessToken(token);
  if (!authUser) {
    return { ok: false, status: 401, error: 'Invalid or expired session' };
  }

  const admin = getSupabaseAdminClient();
  const [userResult, detailsResult, assignmentResult] = await Promise.all([
    admin
      .from('users')
      .select('user_id, type, status')
      .eq('user_id', authUser.id)
      .maybeSingle(),
    admin
      .from('resident_details')
      .select('registration_status')
      .eq('resident_id', authUser.id)
      .maybeSingle(),
    admin
      .from('flat_assignments')
      .select('assignment_id')
      .eq('resident_id', authUser.id)
      .eq('approval_status', 'Approved')
      .is('ended_at', null)
      .limit(1)
      .maybeSingle(),
  ]);

  const queryError = userResult.error || detailsResult.error || assignmentResult.error;
  if (queryError) {
    console.error('Society document access check failed:', queryError.message);
    return { ok: false, status: 500, error: 'Could not verify access to society documents.' };
  }

  const user = userResult.data;
  if (!user || user.type !== 'resident' || user.status !== 'active') {
    return { ok: false, status: 403, error: 'An active resident account is required.' };
  }

  if (
    detailsResult.data?.registration_status !== 'Approved' ||
    !assignmentResult.data
  ) {
    return { ok: false, status: 403, error: 'Resident and flat approval is required to view society documents.' };
  }

  return { ok: true };
}
