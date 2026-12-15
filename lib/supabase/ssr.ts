import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { SupabaseClient } from '@supabase/supabase-js';

function getUrl(): string {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) throw new Error('Missing SUPABASE_URL / NEXT_PUBLIC_SUPABASE_URL in environment.');
  return url;
}

function getPublishableKey(): string {
  const key =
    process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!key) {
    throw new Error(
      'Missing SUPABASE_PUBLISHABLE_KEY / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in environment.'
    );
  }
  return key;
}

/**
 * Supabase client for Server Components, Server Actions and Route Handlers.
 * Uses the Supabase session stored in HttpOnly(ish) Supabase SSR cookies.
 *
 * Cookie writes are ignored when called during a Server Component render;
 * the root proxy refreshes the session cookies on every Super Admin request.
 */
export async function createSupabaseServerAuthClient(): Promise<SupabaseClient> {
  const cookieStore = await cookies();

  return createServerClient(getUrl(), getPublishableKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server Components cannot mutate cookies. The proxy handles refresh.
        }
      },
    },
  });
}
