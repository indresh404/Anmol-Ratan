import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Server-only Supabase clients.
 *
 * IMPORTANT: this module must never be imported from a client component.
 * The service-role / secret key bypasses Row Level Security and must only
 * live on the server.
 */

function getUrl(): string | null {
  return process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || null;
}

function getSecretKey(): string | null {
  return process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || null;
}

function getPublishableKey(): string | null {
  return (
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    null
  );
}

let adminClient: SupabaseClient | null = null;
let authClient: SupabaseClient | null = null;

export function isSupabaseAdminConfigured(): boolean {
  return Boolean(getUrl() && getSecretKey());
}

/**
 * Service-role client. Bypasses RLS: use only for trusted server-side writes
 * (role assignment, account provisioning, audit logs).
 */
export function getSupabaseAdminClient(): SupabaseClient {
  const url = getUrl();
  const key = getSecretKey();

  if (!url) {
    throw new Error('SUPABASE_NOT_CONFIGURED: set SUPABASE_URL or NEXT_PUBLIC_SUPABASE_URL.');
  }
  if (!key) {
    throw new Error(
      'SUPABASE_NOT_CONFIGURED: set SUPABASE_SECRET_KEY (server-only) to enable Super Admin authentication.'
    );
  }

  if (!adminClient) {
    adminClient = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }

  return adminClient;
}

/**
 * Publishable/anon client used for password sign-in, token verification and
 * password-recovery emails. It does not bypass RLS.
 */
export function getSupabaseAuthClient(): SupabaseClient {
  const url = getUrl();
  const key = getPublishableKey();

  if (!url) {
    throw new Error('SUPABASE_NOT_CONFIGURED: set SUPABASE_URL or NEXT_PUBLIC_SUPABASE_URL.');
  }
  if (!key) {
    throw new Error(
      'SUPABASE_NOT_CONFIGURED: set SUPABASE_PUBLISHABLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY.'
    );
  }

  if (!authClient) {
    authClient = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }

  return authClient;
}
