import { createClient, type SupabaseClient } from '@supabase/supabase-js';

function getSupabaseUrl(): string {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) throw new Error('Missing SUPABASE_URL in environment.');
  return url;
}

function getSupabasePublishableKey(): string {
  const key =
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!key) throw new Error('Missing SUPABASE_PUBLISHABLE_KEY in environment.');
  return key;
}

/**
 * Creates a server-side Supabase client.
 * Uses SUPABASE_SECRET_KEY when available (for admin/SuperAdmin operations),
 * otherwise falls back to SUPABASE_PUBLISHABLE_KEY with an optional user JWT.
 */
export function getSupabaseServerClient(accessToken?: string): SupabaseClient {
  const url = getSupabaseUrl();
  const secretKey = process.env.SUPABASE_SECRET_KEY;

  if (secretKey && !accessToken) {
    return createClient(url, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  return createClient(url, getSupabasePublishableKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
    global: accessToken
      ? { headers: { Authorization: `Bearer ${accessToken}` } }
      : undefined,
  });
}

/**
 * Verifies a Supabase access token (from Authorization: Bearer <token>)
 * and returns the authenticated Supabase user.
 */
export async function verifySupabaseAccessToken(accessToken: string) {
  const client = getSupabaseServerClient();
  const { data, error } = await client.auth.getUser(accessToken);
  if (error || !data.user) {
    return null;
  }
  return data.user;
}
