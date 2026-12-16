import type { User } from '@supabase/supabase-js';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { recordAuthEvent } from '@/lib/super-admin/audit';

export type SuperAdminRole = 'SuperAdmin' | 'Admin' | 'Resident';

export interface SuperAdminProfile {
  id: string;
  email: string;
  name: string | null;
  user_type: SuperAdminRole;
  active: boolean;
  profile_completed?: boolean;
}

interface RawAccountRow {
  user_id: string;
  email: string;
  name: string | null;
  type: 'super_admin' | 'admin' | 'resident';
  status: 'active' | 'inactive';
}

function mapAccount(row: RawAccountRow): SuperAdminProfile {
  return {
    id: row.user_id,
    email: row.email,
    name: row.name,
    user_type:
      row.type === 'super_admin'
        ? 'SuperAdmin'
        : row.type === 'admin'
          ? 'Admin'
          : 'Resident',
    active: row.status === 'active',
  };
}

export class AccountError extends Error {
  code: 'USER_NOT_FOUND' | 'ROLE_REVOKE_FAILED';
  constructor(code: AccountError['code'], message: string) {
    super(message);
    this.code = code;
  }
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Detects the case where the single supabase/schema.sql has not been run. */
export function isMissingSchemaError(error: unknown): boolean {
  if (!error) return false;
  const err = error as { code?: string; message?: string };
  const code = String(err.code || '');
  const message = String(err.message || '');
  if (code === '42P01' || code === 'PGRST205') return true;
  return (
    /Could not find the table ['"]?public\.(users|resident_details|flats|flat_assignments|maintenance_charges|maintenance_bills|bill_items|payments|auth_audit_logs)/i.test(
      message
    ) ||
    /relation ['"]?public\.(users|resident_details|flats|flat_assignments|maintenance_charges|maintenance_bills|bill_items|payments|auth_audit_logs)['"]? does not exist/i.test(
      message
    )
  );
}

export async function findAuthUserByEmail(email: string): Promise<User | null> {
  const admin = getSupabaseAdminClient();
  const target = normalizeEmail(email);

  for (let page = 1; page <= 50; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 100 });
    if (error) throw new Error(error.message);
    const found = data.users.find((user) => normalizeEmail(user.email || '') === target);
    if (found) return found;
    if (data.users.length < 100) return null;
  }
  return null;
}

export async function getProfileByEmail(emailInput: string): Promise<SuperAdminProfile | null> {
  const admin = getSupabaseAdminClient();
  const email = normalizeEmail(emailInput);
  const { data, error } = await admin
    .from('users')
    .select('user_id, email, name, type, status')
    .eq('email', email)
    .maybeSingle();

  if (error) {
    const wrapped = new Error(error.message) as Error & { code?: string };
    wrapped.code = error.code;
    throw wrapped;
  }
  return data ? mapAccount(data as RawAccountRow) : null;
}

/**
 * A pending Super Admin is an inactive `SuperAdmin` row whose matching
 * Supabase Auth user exists, is not banned, and has the same email.
 * Only these accounts are allowed to receive the initial email OTP.
 */
export async function getPendingSuperAdmin(
  emailInput: string
): Promise<{ profile: SuperAdminProfile; authUser: User } | null> {
  const email = normalizeEmail(emailInput);
  const profile = await getProfileByEmail(email);
  if (!profile) return null;
  if (profile.user_type !== 'SuperAdmin') return null;
  if (profile.active) return null;
  if (normalizeEmail(profile.email) !== email) return null;

  const admin = getSupabaseAdminClient();
  const { data: authData, error: authError } = await admin.auth.admin.getUserById(profile.id);
  const authUser = authData?.user;
  if (
    authError ||
    !authUser ||
    normalizeEmail(authUser.email || '') !== email ||
    (authUser as { banned_until?: string | null }).banned_until
  ) {
    return null;
  }

  return { profile, authUser };
}

export async function isPendingSuperAdminEmail(email: string): Promise<boolean> {
  return (await getPendingSuperAdmin(email)) !== null;
}

/**
 * Revokes Super Admin access by demoting the protected public.users row back
 * to an inactive Resident and banning the Supabase Auth user, so existing
 * refresh tokens, password logins and OTP setup requests all stop working.
 * Demotion matters because, without the old invitations table, an inactive
 * `SuperAdmin` row is otherwise indistinguishable from a first-time setup.
 */
export async function revokeSuperAdminAccess(params: {
  userId: string;
  actor?: { id?: string | null; email?: string | null };
  reason?: string;
}): Promise<SuperAdminProfile> {
  const admin = getSupabaseAdminClient();
  const { data, error } = await admin
    .from('users')
    .select('user_id, email, name, type, status')
    .eq('user_id', params.userId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  const profile = data ? mapAccount(data as RawAccountRow) : null;
  if (!profile || profile.user_type !== 'SuperAdmin') {
    throw new AccountError('USER_NOT_FOUND', 'Super Admin account not found.');
  }

  const { data: updatedRow, error: updateError } = await admin
    .from('users')
    .update({ type: 'resident', status: 'inactive' })
    .eq('user_id', params.userId)
    .eq('type', 'super_admin')
    .select('user_id, email, name, type, status')
    .single();

  if (updateError || !updatedRow) {
    throw new AccountError(
      'ROLE_REVOKE_FAILED',
      updateError?.message || 'Could not revoke Super Admin access.'
    );
  }
  const updated = mapAccount(updatedRow as RawAccountRow);

  const { error: banError } = await admin.auth.admin.updateUserById(params.userId, {
    ban_duration: '876000h',
  });
  if (banError) {
    // Roll the role change back rather than leave an un-banned Super Admin.
    await admin
      .from('users')
      .update({ type: 'super_admin', status: profile.active ? 'active' : 'inactive' })
      .eq('user_id', params.userId);
    throw new AccountError(
      'ROLE_REVOKE_FAILED',
      'Could not revoke the Supabase Auth session for this account.'
    );
  }

  await recordAuthEvent({
    eventType: 'ROLE_REVOKED',
    actorId: params.actor?.id ?? null,
    actorEmail: params.actor?.email ?? null,
    targetUserId: params.userId,
    targetEmail: profile.email,
    metadata: { reason: params.reason || 'super_admin_access_revoked' },
  });

  return updated as SuperAdminProfile;
}
