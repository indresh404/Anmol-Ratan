/**
 * Developer-controlled initial Super Admin provisioning.
 *
 * Usage (PowerShell):
 *   $env:SUPER_ADMIN_EMAIL="superadmin@yourdomain.com"
 *   $env:SUPER_ADMIN_NAME="Rajesh Sharma"
 *   npm run provision:super-admin
 *
 * or pass flags:
 *   npm run provision:super-admin -- --email superadmin@yourdomain.com --name "Rajesh Sharma"
 *
 * Required server-side env (read from .env.local automatically):
 *   SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL)
 *   SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY)  -- server only
 *   SUPER_ADMIN_INVITE_TTL_HOURS (optional, default 72)
 *
 * What it does (idempotent):
 *   1. Creates the Supabase Auth user (no password, no email sent yet).
 *   2. Writes the inactive protected role in public.users.
 *   3. Inserts a PENDING row in public.invitations bound to that auth user id.
 *
 * The invited person then opens /super-admin/login, enters the invited email,
 * receives a 6-digit email OTP, verifies it, sets a password, signs in with
 * password + TOTP MFA, and only then reaches the dashboard.
 *
 * Never prints passwords, OTPs, tokens or keys.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

function loadEnvFile(filePath: string) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    const key = match[1];
    if (process.env[key] !== undefined) continue;
    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

loadEnvFile(path.join(process.cwd(), '.env.local'));
loadEnvFile(path.join(process.cwd(), '.env'));

function arg(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const email = (arg('--email') || process.env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
const name = (arg('--name') || process.env.SUPER_ADMIN_NAME || '').trim();

const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const siteUrl = (
  process.env.SUPER_ADMIN_SITE_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.NEXT_PUBLIC_APP_URL ||
  'http://localhost:3000'
).replace(/\/$/, '');
const ttlHoursRaw = Number(process.env.SUPER_ADMIN_INVITE_TTL_HOURS || 72);
const ttlHours =
  Number.isFinite(ttlHoursRaw) && ttlHoursRaw > 0 ? Math.min(ttlHoursRaw, 24 * 30) : 72;

function fail(message: string): never {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  fail('Set a valid SUPER_ADMIN_EMAIL (env) or pass --email.');
}
if (!name || name.length < 2) {
  fail('Set SUPER_ADMIN_NAME (env) or pass --name.');
}
if (!url) fail('Missing SUPABASE_URL / NEXT_PUBLIC_SUPABASE_URL.');
if (!secretKey) fail('Missing SUPABASE_SECRET_KEY (server-only secret key).');

const admin: SupabaseClient = createClient(url, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

interface ProfileRow {
  id: string;
  email: string;
  name: string | null;
  user_type: string;
  active: boolean;
}

async function findAuthUserByEmail(target: string): Promise<User | null> {
  for (let page = 1; page <= 50; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 100 });
    if (error) throw new Error(error.message);
    const found = data.users.find((user) => (user.email || '').toLowerCase() === target);
    if (found) return found;
    if (data.users.length < 100) return null;
  }
  return null;
}

function appendJsonAudit(eventType: string, metadata: Record<string, unknown>) {
  try {
    const dataDir = path.join(process.cwd(), '.data');
    const dbPath = path.join(dataDir, 'super-admin-db.json');
    if (!fs.existsSync(dbPath)) return;
    const db = JSON.parse(fs.readFileSync(dbPath, 'utf8')) as {
      auditLogs: Array<Record<string, unknown>>;
    };
    db.auditLogs.unshift({
      id: `LOG-${String(db.auditLogs.length + 1).padStart(4, '0')}`,
      userId: 'DEVELOPER',
      actor: 'Developer CLI',
      role: 'SUPER_ADMIN',
      action: eventType,
      module: 'AUTH',
      relatedRecordId: email,
      previousValue: null,
      newValue: metadata,
      reason: 'Developer-controlled Super Admin provisioning',
      timestamp: new Date().toISOString(),
      referenceId: `REF-${Date.now().toString(36).toUpperCase()}`,
    });
    fs.writeFileSync(dbPath, JSON.stringify(db, null, 2));
  } catch {
    // The JSON audit feed is best-effort in the script.
  }
}

async function insertDbAudit(
  eventType: string,
  values: {
    invitationId?: string | null;
    targetUserId?: string | null;
    metadata?: Record<string, unknown>;
  }
) {
  try {
    await admin.from('auth_audit_logs').insert({
      event_type: eventType,
      actor_email: 'developer-cli',
      target_user_id: values.targetUserId ?? null,
      target_email: email,
      invitation_id: values.invitationId ?? null,
      metadata: values.metadata ?? {},
    });
  } catch {
    // Best effort; the main provisioning error is reported separately.
  }
}

async function main() {
  console.log(`\nAnmol Ratan — Super Admin provisioning`);
  console.log(`Email: ${email}`);
  console.log(`Name : ${name}\n`);

  // 1. Refuse to create a second active Super Admin from the CLI.
  const { data: existingSuperAdmins, error: superAdminError } = await admin
    .from('users')
    .select('id, email, user_type, active')
    .eq('user_type', 'SuperAdmin');

  if (superAdminError) {
    if (superAdminError.message.includes('public.users') || superAdminError.code === '42P01') {
      fail('Schema is not applied. Run supabase/schema.sql in the Supabase SQL editor first.');
    }
    fail(`Could not read public.users: ${superAdminError.message}`);
  }

  const activeSuperAdmin = (existingSuperAdmins as ProfileRow[] | null)?.find(
    (row) => row.active === true
  );
  if (activeSuperAdmin) {
    fail(
      `An active Super Admin already exists (${activeSuperAdmin.email}). ` +
        'Ask that Super Admin to send invitations from the dashboard API/UI, ' +
        'or revoke it before running initial provisioning again.'
    );
  }

  // 2. Find the auth user and any existing profile.
  const authUser = await findAuthUserByEmail(email);

  const { data: profileData, error: profileQueryError } = await admin
    .from('users')
    .select('id, email, name, user_type, active')
    .eq('email', email)
    .maybeSingle();

  if (profileQueryError) {
    fail(`Could not read public.users: ${profileQueryError.message}`);
  }
  const profile = profileData as ProfileRow | null;

  if (profile && profile.user_type !== 'SuperAdmin') {
    fail(
      `This email already belongs to a ${profile.user_type} account. ` +
        'Provisioning will not promote an existing non-SuperAdmin account.'
    );
  }
  if (profile && authUser && profile.id !== authUser.id) {
    fail('The existing profile row id does not match the Supabase Auth user id.');
  }

  // 3. Create the Supabase Auth user if needed. No email is sent here: the
  //    6-digit OTP email is sent only when the invited person starts login.
  let userId = authUser?.id ?? '';
  if (!authUser) {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      email_confirm: false,
      user_metadata: { full_name: name },
    });
    if (error || !data.user) {
      fail(`Could not create the invited auth user: ${error?.message ?? 'unknown error'}`);
    }
    userId = data.user.id;
  } else {
    // Lift any previous revocation ban for a re-invitation.
    await admin.auth.admin.updateUserById(userId, { ban_duration: 'none' }).catch(() => null);
  }

  // 4. Protected Super Admin authorization row (inactive until password setup).
  // The auth.users trigger may already have created a default Resident row, so
  // upsert promotes that row to inactive SuperAdmin.
  if (!profile) {
    const { error: upsertError } = await admin.from('users').upsert(
      {
        id: userId,
        email,
        name,
        user_type: 'SuperAdmin',
        profile_completed: true,
        active: false,
      },
      { onConflict: 'id' }
    );
    if (upsertError) fail(`Could not write public.users: ${upsertError.message}`);
  } else {
    const { error: updateError } = await admin
      .from('users')
      .update({
        email,
        name,
        user_type: 'SuperAdmin',
        profile_completed: true,
        active: false,
      })
      .eq('id', userId);
    if (updateError) fail(`Could not update public.users: ${updateError.message}`);
  }

  // 5. Replace any previous pending invitation and insert the new one.
  const { error: revokeError } = await admin
    .from('invitations')
    .update({ status: 'REVOKED', revoked_at: new Date().toISOString() })
    .eq('email', email)
    .eq('status', 'PENDING');

  if (revokeError) {
    if (revokeError.code === '42P01' || revokeError.message.includes('invitations')) {
      fail(
        'public.invitations does not exist. Run supabase/schema.sql in the Supabase SQL editor first.'
      );
    }
    fail(`Could not replace pending invitations: ${revokeError.message}`);
  }

  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000).toISOString();
  const { data: invitationData, error: invitationError } = await admin
    .from('invitations')
    .insert({
      email,
      user_id: userId,
      status: 'PENDING',
      expires_at: expiresAt,
    })
    .select('id, expires_at')
    .single();

  if (invitationError || !invitationData) {
    fail(`Could not create the invitation: ${invitationError?.message ?? 'unknown error'}`);
  }

  const invitationId = (invitationData as { id: string }).id;
  appendJsonAudit('INVITATION_CREATED', {
    source: 'developer_cli',
    role: 'SuperAdmin',
    expires_at: expiresAt,
  });
  appendJsonAudit('SUPER_ADMIN_PROVISIONED', { source: 'developer_cli', role: 'SuperAdmin' });
  await insertDbAudit('INVITATION_CREATED', {
    invitationId,
    targetUserId: userId,
    metadata: { source: 'developer_cli', expires_at: expiresAt },
  });

  console.log('✔ Invitation provisioned (awaiting email OTP verification + password setup).');
  console.log(`  Role    : SuperAdmin`);
  console.log(`  Status  : inactive until the invited person sets a password`);
  console.log(`  Expires : ${expiresAt} (${ttlHours} hours)`);
  console.log(`  Login   : ${siteUrl}/super-admin/login`);
  console.log('  Next    : enter the invited email there to receive the 6-digit OTP.');
  console.log('\nNo passwords, OTPs or secrets were printed or stored by this script.\n');
}

main().catch((error) => {
  fail(error instanceof Error ? error.message : 'Provisioning failed.');
});
