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
 *   SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
 *   NEXT_PUBLIC_SITE_URL (for the invitation redirect)
 *
 * Idempotent: running it again never creates a second Super Admin.
 * Never prints passwords, tokens or keys.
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
const publishableKey =
  process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const siteUrl = (
  process.env.SUPER_ADMIN_SITE_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.NEXT_PUBLIC_APP_URL ||
  'http://localhost:3000'
).replace(/\/$/, '');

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

function appendAudit(eventType: string, metadata: Record<string, unknown>) {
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
    // The audit feed is best-effort in the script.
  }
}

async function main() {
  console.log(`\nAnmol Ratan — Super Admin provisioning`);
  console.log(`Email: ${email}`);
  console.log(`Name : ${name}\n`);

  // 1. Refuse to create a second active Super Admin.
  const { data: existingSuperAdmins, error: superAdminError } = await admin
    .from('users')
    .select('id, email, user_type, active')
    .eq('user_type', 'SuperAdmin');

  if (superAdminError) {
    fail(`Could not read public.users: ${superAdminError.message}`);
  }

  const activeSuperAdmin = (existingSuperAdmins as ProfileRow[] | null)?.find(
    (row) => row.active === true && row.email.toLowerCase() !== email
  );
  if (activeSuperAdmin) {
    fail(
      `A Super Admin already exists (${activeSuperAdmin.email}). ` +
        'Deactivate or remove it before provisioning another.'
    );
  }

  // 2. Find the auth user and any existing profile.
  const authUser = await findAuthUserByEmail(email);

  const { data: profileData } = await admin
    .from('users')
    .select('id, email, user_type, active')
    .eq('id', authUser?.id ?? '00000000-0000-0000-0000-000000000000')
    .maybeSingle();
  const profile = profileData as ProfileRow | null;

  if (profile && profile.user_type !== 'SuperAdmin') {
    fail(
      `This email already belongs to a ${profile.user_type} account. ` +
        'Provisioning will not promote an existing non-SuperAdmin account.'
    );
  }

  if (profile?.user_type === 'SuperAdmin' && profile.active) {
    console.log('✔ This Super Admin is already provisioned and active. Nothing to do.');
    process.exit(0);
  }

  // 3. Create the Supabase Auth user and send the invitation.
  const redirectTo = `${siteUrl}/super-admin/setup-password`;
  let userId = authUser?.id ?? '';
  let invitationSent = false;
  let mode: 'invite' | 'resend' | 'recovery' = 'invite';

  if (!authUser) {
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo,
      data: { full_name: name },
    });
    if (error || !data.user) {
      fail(`Could not send the invitation: ${error?.message ?? 'unknown error'}`);
    }
    userId = data.user.id;
    invitationSent = true;
  } else if (!authUser.email_confirmed_at) {
    mode = 'resend';
    const { error } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo,
      data: { full_name: name },
    });
    if (error) {
      console.warn(`! Invitation resend failed: ${error.message}`);
      console.warn('  The existing invitation may still be valid.');
    } else {
      invitationSent = true;
    }
  } else {
    // Already-confirmed account: send a recovery link instead; the reset page
    // verifies active Super Admin status server-side.
    mode = 'recovery';
    if (publishableKey) {
      const publicClient = createClient(url as string, publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      });
      const { error } = await publicClient.auth.resetPasswordForEmail(email, {
        redirectTo: `${siteUrl}/super-admin/reset-password`,
      });
      if (error) {
        console.warn(`! Recovery email failed: ${error.message}`);
      } else {
        invitationSent = true;
      }
    } else {
      console.warn('! SUPABASE_PUBLISHABLE_KEY is missing; no recovery email was sent.');
    }
  }

  if (!userId) fail('Could not resolve the Supabase Auth user id.');

  // 4. Trusted server-side role + profile write.
  const activatedAlready = mode === 'recovery';
  const { error: upsertError } = await admin.from('users').upsert(
    {
      id: userId,
      email,
      name,
      user_type: 'SuperAdmin',
      profile_completed: true,
      active: activatedAlready,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );

  if (upsertError) {
    fail(`Invitation sent, but writing public.users failed: ${upsertError.message}`);
  }

  appendAudit('SUPER_ADMIN_PROVISIONED', {
    mode,
    invitationSent,
    role: 'SuperAdmin',
  });
  if (invitationSent) {
    appendAudit('INVITATION_SENT', { mode });
  }

  console.log('✔ Super Admin account provisioned.');
  console.log(`  Role    : SuperAdmin`);
  console.log(`  Status  : ${activatedAlready ? 'active (password reset sent)' : 'awaiting password setup'}`);
  console.log(
    `  Email   : ${invitationSent ? 'sent to ' + email : 'not sent — resend manually if needed'}`
  );
  console.log(`  Next    : ${redirectTo}`);
  console.log('\nNo passwords or secrets were printed or stored.\n');
}

main().catch((error) => {
  fail(error instanceof Error ? error.message : 'Provisioning failed.');
});
