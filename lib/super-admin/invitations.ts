import { getSupabaseAdminClient } from '@/lib/supabase/admin';

export interface InvitationValidation {
  valid: boolean;
  code?: 'NO_INVITATION' | 'NOT_SUPER_ADMIN' | 'ALREADY_ACTIVE' | 'INVITATION_EXPIRED' | 'EMAIL_MISMATCH';
  message?: string;
  email?: string;
  name?: string;
}

interface ProfileRow {
  email: string;
  name: string | null;
  user_type: string;
  active: boolean;
}

function inviteTtlMs(): number {
  const hours = Number(process.env.SUPER_ADMIN_INVITE_TTL_HOURS || 72);
  const safeHours = Number.isFinite(hours) && hours > 0 ? Math.min(hours, 24 * 30) : 72;
  return safeHours * 60 * 60 * 1000;
}

/**
 * Server-side gate for /super-admin/setup-password.
 *
 * Valid when the users row is an inactive Super Admin AND Supabase Auth
 * reports that the account was invited within the allowed window. Supabase
 * Auth also rejects the raw invite token itself once it expires.
 */
export async function validateSuperAdminInvitation(
  userId: string,
  email: string
): Promise<InvitationValidation> {
  const admin = getSupabaseAdminClient();
  const normalizedEmail = email.trim().toLowerCase();

  const { data: profileData, error } = await admin
    .from('users')
    .select('email, name, user_type, active')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw new Error(error.message);

  const profile = profileData as ProfileRow | null;
  if (!profile) {
    return { valid: false, code: 'NO_INVITATION', message: 'No invitation was found for this account.' };
  }
  if (profile.user_type !== 'SuperAdmin') {
    return { valid: false, code: 'NOT_SUPER_ADMIN', message: 'This account is not a Super Admin account.' };
  }
  if (profile.active) {
    return {
      valid: false,
      code: 'ALREADY_ACTIVE',
      message: 'This Super Admin account is already active. Sign in instead.',
    };
  }
  if (profile.email.trim().toLowerCase() !== normalizedEmail) {
    return {
      valid: false,
      code: 'EMAIL_MISMATCH',
      message: 'This invitation was issued to a different email address.',
    };
  }

  const { data: authData, error: authError } = await admin.auth.admin.getUserById(userId);
  if (authError || !authData.user) {
    return { valid: false, code: 'NO_INVITATION', message: 'No Supabase Auth account was found.' };
  }

  const invitedAt = authData.user.invited_at;
  if (!invitedAt) {
    return {
      valid: false,
      code: 'NO_INVITATION',
      message: 'This account was not invited through the Super Admin provisioning flow.',
    };
  }

  if (Date.now() - new Date(invitedAt).getTime() > inviteTtlMs()) {
    return {
      valid: false,
      code: 'INVITATION_EXPIRED',
      message: 'This invitation has expired. Ask the system developer to resend it.',
    };
  }

  return { valid: true, email: profile.email.toLowerCase(), name: profile.name || profile.email };
}

/** Activates the account after the invited person sets a password. */
export async function acceptSuperAdminInvitation(userId: string): Promise<void> {
  const admin = getSupabaseAdminClient();
  const { error } = await admin
    .from('users')
    .update({ active: true })
    .eq('id', userId)
    .eq('user_type', 'SuperAdmin');

  if (error) throw new Error(error.message);
}
