import type { User } from '@supabase/supabase-js';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { recordAuthEvent } from '@/lib/super-admin/audit';

export type InvitationStatus = 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED';

export interface InvitationRow {
  id: string;
  email: string;
  user_id: string | null;
  status: InvitationStatus;
  created_by: string | null;
  created_at: string;
  expires_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
}

export interface SuperAdminUserRow {
  id: string;
  email: string;
  name: string | null;
  user_type: 'SuperAdmin' | 'Admin' | 'Resident';
  active: boolean;
  profile_completed?: boolean;
}

export class InvitationError extends Error {
  code:
    | 'EMAIL_IN_USE'
    | 'ALREADY_ACTIVE'
    | 'AUTH_USER_EXISTS'
    | 'INVITATION_NOT_FOUND'
    | 'INVITATION_NOT_PENDING'
    | 'USER_NOT_FOUND'
    | 'ROLE_REVOKE_FAILED';
  constructor(code: InvitationError['code'], message: string) {
    super(message);
    this.code = code;
  }
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Detects the case where supabase/schema.sql has not been run yet. */
export function isMissingSchemaError(error: unknown): boolean {
  if (!error) return false;
  const err = error as { code?: string; message?: string };
  const code = String(err.code || '');
  const message = String(err.message || '');
  if (code === '42P01' || code === 'PGRST205') return true;
  return (
    /Could not find the table ['"]?public\.(users|rooms|user_rooms|invitations|auth_audit_logs)/i.test(message) ||
    /relation ['"]?public\.(users|rooms|user_rooms|invitations|auth_audit_logs)['"]? does not exist/i.test(message)
  );
}

export function invitationTtlHours(): number {
  const hours = Number(process.env.SUPER_ADMIN_INVITE_TTL_HOURS || 72);
  return Number.isFinite(hours) && hours > 0 ? Math.min(hours, 24 * 30) : 72;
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

/** Loads and expires stale pending invitations for this exact email. */
export async function getPendingInvitationForEmail(
  emailInput: string
): Promise<InvitationRow | null> {
  const admin = getSupabaseAdminClient();
  const email = normalizeEmail(emailInput);

  const { data, error } = await admin
    .from('invitations')
    .select('*')
    .eq('email', email)
    .eq('status', 'PENDING')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    const wrapped = new Error(error.message) as Error & { code?: string };
    wrapped.code = error.code;
    throw wrapped;
  }
  const invitation = data as InvitationRow | null;
  if (!invitation) return null;

  if (new Date(invitation.expires_at).getTime() <= Date.now()) {
    await admin
      .from('invitations')
      .update({ status: 'EXPIRED' })
      .eq('id', invitation.id)
      .eq('status', 'PENDING');
    await recordAuthEvent({
      eventType: 'INVITATION_EXPIRED',
      targetUserId: invitation.user_id,
      targetEmail: email,
      invitationId: invitation.id,
    });
    return null;
  }

  return invitation;
}

/**
 * Confirms that a pending invitation is bound to this exact Supabase auth
 * user, and that the protected role is still the inactive SuperAdmin role.
 */
export async function verifyPendingInvitationForUser(
  userId: string,
  emailInput: string
): Promise<{ invitation: InvitationRow; profile: SuperAdminUserRow } | null> {
  const admin = getSupabaseAdminClient();
  const email = normalizeEmail(emailInput);

  const invitation = await getPendingInvitationForEmail(email);
  if (!invitation) return null;
  if (!invitation.user_id || invitation.user_id !== userId) return null;

  const { data: profileData, error } = await admin
    .from('users')
    .select('id, email, name, user_type, active, profile_completed')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  const profile = profileData as SuperAdminUserRow | null;
  if (!profile) return null;
  if (profile.user_type !== 'SuperAdmin') return null;
  if (profile.active) return null;
  if (normalizeEmail(profile.email) !== email) return null;

  return { invitation, profile };
}

export async function createSuperAdminInvitation(params: {
  email: string;
  name?: string;
  createdBy?: string | null;
  expiresInHours?: number;
}): Promise<{ invitation: InvitationRow; authUserId: string }> {
  const admin = getSupabaseAdminClient();
  const email = normalizeEmail(params.email);
  const name = (params.name || '').trim();
  const hours =
    params.expiresInHours && Number.isFinite(params.expiresInHours)
      ? Math.min(Math.max(params.expiresInHours, 1), 24 * 30)
      : invitationTtlHours();

  // 1. Role checks against the protected users table / auth users.
  const { data: profileData, error: profileError } = await admin
    .from('users')
    .select('id, email, name, user_type, active')
    .eq('email', email)
    .maybeSingle();

  if (profileError) throw new Error(profileError.message);
  const profile = profileData as SuperAdminUserRow | null;

  if (profile && profile.user_type !== 'SuperAdmin') {
    throw new InvitationError(
      'EMAIL_IN_USE',
      'This email belongs to an existing non-SuperAdmin account and cannot be promoted automatically.'
    );
  }
  if (profile && profile.user_type === 'SuperAdmin' && profile.active) {
    throw new InvitationError('ALREADY_ACTIVE', 'This Super Admin account is already active.');
  }

  const existingAuthUser = await findAuthUserByEmail(email);
  if (existingAuthUser && profile && existingAuthUser.id !== profile.id) {
    throw new InvitationError(
      'AUTH_USER_EXISTS',
      'An auth account with this email exists but does not match the profile record.'
    );
  }

  // 2. Create the auth user (if needed). No email is sent here; the 6-digit
  //    OTP email is sent only when the invited person starts the login flow.
  let authUserId: string;
  if (existingAuthUser) {
    authUserId = existingAuthUser.id;
    // Lift any previous revocation ban so the invited person can verify OTP.
    await admin.auth.admin.updateUserById(authUserId, { ban_duration: 'none' }).catch(() => null);
  } else {
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      email_confirm: false,
      user_metadata: { full_name: name },
    });
    if (createError || !created.user) {
      throw new Error(createError?.message || 'Could not create the invited auth user.');
    }
    authUserId = created.user.id;
  }

  // 3. Protected Super Admin authorization row (inactive until password setup).
  const existingProfileId = profile?.id ?? authUserId;
  if (existingProfileId !== authUserId) {
    throw new InvitationError('AUTH_USER_EXISTS', 'Profile and auth user ids do not match.');
  }

  if (!profile) {
    // The auth.users insert trigger may already have created a default
    // Resident row, so upsert promotes that row to inactive SuperAdmin.
    const { error: upsertError } = await admin.from('users').upsert(
      {
        id: authUserId,
        email,
        name: name || email,
        user_type: 'SuperAdmin',
        profile_completed: true,
        active: false,
      },
      { onConflict: 'id' }
    );
    if (upsertError) throw new Error(upsertError.message);
  } else if (name && name !== (profile.name || '')) {
    const { error: updateError } = await admin
      .from('users')
      .update({ name })
      .eq('id', authUserId);
    if (updateError) throw new Error(updateError.message);
  }

  // 4. Replace any previous pending invitation for this email.
  await admin
    .from('invitations')
    .update({ status: 'REVOKED', revoked_at: new Date().toISOString() })
    .eq('email', email)
    .eq('status', 'PENDING');

  const { data: invitationData, error: invitationError } = await admin
    .from('invitations')
    .insert({
      email,
      user_id: authUserId,
      status: 'PENDING',
      created_by: params.createdBy ?? null,
      expires_at: new Date(Date.now() + hours * 60 * 60 * 1000).toISOString(),
    })
    .select('*')
    .single();

  if (invitationError || !invitationData) {
    throw new Error(invitationError?.message || 'Could not create the invitation.');
  }

  const invitation = invitationData as InvitationRow;
  await recordAuthEvent({
    eventType: 'INVITATION_CREATED',
    actorId: params.createdBy ?? null,
    targetUserId: authUserId,
    targetEmail: email,
    invitationId: invitation.id,
    metadata: { expires_at: invitation.expires_at },
  });

  return { invitation, authUserId };
}

/** Revokes a still-pending invitation and removes its unactivated auth user. */
export async function revokePendingInvitation(
  invitationId: string,
  actor?: { id?: string | null; email?: string | null }
): Promise<InvitationRow> {
  const admin = getSupabaseAdminClient();
  const { data, error } = await admin
    .from('invitations')
    .select('*')
    .eq('id', invitationId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  const invitation = data as InvitationRow | null;
  if (!invitation) {
    throw new InvitationError('INVITATION_NOT_FOUND', 'Invitation not found.');
  }
  if (invitation.status !== 'PENDING') {
    throw new InvitationError(
      'INVITATION_NOT_PENDING',
      'Only pending invitations can be revoked.'
    );
  }

  const now = new Date().toISOString();
  const { data: updated, error: updateError } = await admin
    .from('invitations')
    .update({ status: 'REVOKED', revoked_at: now })
    .eq('id', invitationId)
    .eq('status', 'PENDING')
    .select('*')
    .single();

  if (updateError || !updated) {
    throw new Error(updateError?.message || 'Could not revoke the invitation.');
  }

  if (invitation.user_id) {
    const { data: profile } = await admin
      .from('users')
      .select('id, user_type, active')
      .eq('id', invitation.user_id)
      .maybeSingle();

    const profileRow = profile as SuperAdminUserRow | null;
    if (profileRow && profileRow.user_type === 'SuperAdmin' && !profileRow.active) {
      // Delete the unactivated auth user. The users row cascades away and the
      // invitation keeps its audit record (user_id becomes null).
      await admin.auth.admin.deleteUser(invitation.user_id).catch(() => null);
    }
  }

  await recordAuthEvent({
    eventType: 'INVITATION_REVOKED',
    actorId: actor?.id ?? null,
    actorEmail: actor?.email ?? null,
    targetUserId: invitation.user_id,
    targetEmail: invitation.email,
    invitationId: invitation.id,
  });

  return updated as InvitationRow;
}

/**
 * Revokes Super Admin access: marks the profile inactive, expires/revokes the
 * invitation records and bans the auth user so refresh/OTP/login fail.
 * The protected DB role is checked on every request, so access stops
 * immediately even for an already issued session.
 */
export async function revokeSuperAdminAccess(params: {
  userId: string;
  actor?: { id?: string | null; email?: string | null };
  reason?: string;
}): Promise<SuperAdminUserRow> {
  const admin = getSupabaseAdminClient();
  const { data, error } = await admin
    .from('users')
    .select('id, email, name, user_type, active')
    .eq('id', params.userId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  const profile = data as SuperAdminUserRow | null;
  if (!profile || profile.user_type !== 'SuperAdmin') {
    throw new InvitationError('USER_NOT_FOUND', 'Super Admin account not found.');
  }

  const { data: updated, error: updateError } = await admin
    .from('users')
    .update({ active: false })
    .eq('id', params.userId)
    .eq('user_type', 'SuperAdmin')
    .select('id, email, name, user_type, active')
    .single();

  if (updateError || !updated) {
    throw new InvitationError(
      'ROLE_REVOKE_FAILED',
      updateError?.message || 'Could not revoke Super Admin access.'
    );
  }

  await admin
    .from('invitations')
    .update({ status: 'REVOKED', revoked_at: new Date().toISOString() })
    .eq('user_id', params.userId)
    .in('status', ['PENDING', 'ACCEPTED']);

  // Prevent auth token refresh and future OTP/password logins.
  await admin.auth.admin
    .updateUserById(params.userId, { ban_duration: '876000h' })
    .catch(() => null);

  await recordAuthEvent({
    eventType: 'ROLE_REVOKED',
    actorId: params.actor?.id ?? null,
    actorEmail: params.actor?.email ?? null,
    targetUserId: params.userId,
    targetEmail: profile.email,
    metadata: { reason: params.reason || 'super_admin_access_revoked' },
  });

  return updated as SuperAdminUserRow;
}
