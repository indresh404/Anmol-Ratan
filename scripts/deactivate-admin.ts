/**
 * Secure server-side Admin deactivation script.
 * Usage:
 *   node --experimental-strip-types scripts/deactivate-admin.ts --email admin@example.com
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
  if (!email) {
    console.error('Usage: --email <email>');
    process.exit(1);
  }

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  const { error } = await supabase
    .from('users')
    .update({ active: false })
    .eq('email', email)
    .eq('user_type', 'Admin');

  if (error) {
    console.error('Failed to deactivate Admin:', error.message);
    process.exit(1);
  }

  console.log(`Admin account ${email} deactivated (historical records preserved).`);
}

main();
