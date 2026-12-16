/**
 * Secure server-side Admin provisioning script.
 * Usage:
 *   node --experimental-strip-types scripts/provision-admin.ts --email admin@example.com --name "Committee Member" --phone "+919800000000"
 */
import { createClient } from '@supabase/supabase-js';

function getArg(flag: string): string {
  const idx = process.argv.indexOf(flag);
  if (idx === -1 || idx + 1 >= process.argv.length) return '';
  return process.argv[idx + 1].trim();
}

async function main() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    console.error('Missing SUPABASE_URL or SUPABASE_SECRET_KEY in environment.');
    process.exit(1);
  }

  const email = getArg('--email').toLowerCase();
  const name = getArg('--name') || 'Committee Member';
  const phone = getArg('--phone') || '';

  if (!email) {
    console.error('Usage: --email <email> [--name <full name>] [--phone <phone>]');
    process.exit(1);
  }

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  // 1. Create or locate Supabase Auth user
  const { data: listData, error: listErr } = await supabase.auth.admin.listUsers();
  if (listErr) {
    console.error('Failed to query auth users:', listErr.message);
    process.exit(1);
  }

  let userId = listData.users.find((u) => u.email?.toLowerCase() === email)?.id;

  if (!userId) {
    const { data: created, error: createErr } = await supabase.auth.admin.createUser({
      email,
      email_confirm: true,
    });
    if (createErr || !created.user) {
      console.error('Failed to create auth user:', createErr?.message || 'Unknown error');
      process.exit(1);
    }
    userId = created.user.id;
  }

  // 2. Upsert public.users with user_type = 'Admin' and active = true
  const { error: upsertErr } = await supabase.from('users').upsert(
    {
      id: userId,
      email,
      name,
      phone,
      user_type: 'Admin',
      profile_completed: true,
      active: true,
    },
    { onConflict: 'id' }
  );

  if (upsertErr) {
    console.error('Failed to upsert public.users:', upsertErr.message);
    process.exit(1);
  }

  // 3. Trigger password setup / recovery email (never log tokens)
  const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email);
  if (resetErr) {
    console.warn(
      'Admin account provisioned, but password setup email could not be sent (check SMTP/email config):',
      resetErr.message
    );
  } else {
    console.log(`Admin account provisioned for ${email} and password setup email triggered.`);
  }
}

main();
