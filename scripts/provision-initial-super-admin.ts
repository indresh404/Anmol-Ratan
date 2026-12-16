/**
 * Developer-controlled initial Super Admin provisioning.
 *
 * Usage (PowerShell):
 *   $env:SUPER_ADMIN_EMAIL="superadmin@yourdomain.com"
 *   $env:SUPER_ADMIN_NAME="Rajesh Sharma"
 *   npm run provision:super-admin
 *
 * or:
 *   npm run provision:super-admin -- --email superadmin@yourdomain.com --name "Rajesh Sharma"
 *
 * What it does:
 *   1. Creates the Supabase Auth user (no password, no email sent yet).
 *   2. Creates/promotes the protected public.users row to inactive SuperAdmin.
 *
 * The person then opens /super-admin/login, enters this email, receives a
 * one-time OTP, sets a password, and afterwards logs in with password + TOTP.
 * The OTP is never asked again after the password is set.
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

function fail(message: string): never {
  console.error(`\nX ${message}\n`);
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
    const dbPath = path.join(process.cwd(), '.data', 'super-admin-db.json');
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
    // Best effort only.
  }
}

async function main() {
  console.log(`\nAnmol Ratan — Super Admin provisioning`);
  console.log(`Email: ${email}`);
  console.log(`Name : ${name}\n`);

  const { data: existingSuperAdmins, error: superAdminError } = await admin
    .from('users')
    .select('id, email, user_type, active')
    .eq('user_type', 'SuperAdmin');

  if (superAdminError) {
    if (superAdminError.code === '42P01' || superAdminError.code === 'PGRST205') {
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
        'Revoke that account first or promote/change the role manually in public.users.'
    );
  }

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
    await admin.auth.admin.updateUserById(userId, { ban_duration: 'none' }).catch(() => null);
  }

  // The auth.users trigger may already have created a default Resident row.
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

  try {
    await admin.from('auth_audit_logs').insert({
      event_type: 'SUPER_ADMIN_PROVISIONED',
      actor_email: 'developer-cli',
      target_user_id: userId,
      target_email: email,
      metadata: { source: 'developer_cli', role: 'SuperAdmin', password_set: false },
    });
  } catch {
    // Audit is best-effort.
  }

  appendJsonAudit('SUPER_ADMIN_PROVISIONED', {
    source: 'developer_cli',
    role: 'SuperAdmin',
    password_set: false,
  });

  console.log('OK Super Admin provisioned (inactive until first password setup).');
  console.log(`  Role   : SuperAdmin`);
  console.log(`  Login  : ${siteUrl}/super-admin/login`);
  console.log('  Next   : enter this email there to receive the one-time OTP.');
  console.log('\nNo passwords, OTPs or secrets were printed or stored by this script.\n');
}

main().catch((error) => {
  fail(error instanceof Error ? error.message : 'Provisioning failed.');
});
