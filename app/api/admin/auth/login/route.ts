import { NextRequest, NextResponse } from 'next/server';
import { createHash, timingSafeEqual } from 'node:crypto';
import { createSupabaseServerAuthClient } from '@/lib/supabase/ssr';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

interface AdminProfileRow {
  user_id: string;
  email: string;
  name: string | null;
  type: string;
  status: string;
}

interface AdminCredentialRow {
  user_id: string;
  admin_code: string;
  access_key_hash: string;
  is_active: boolean;
}

function hashAccessKey(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function safeHexEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left.toLowerCase(), 'utf8');
  const rightBuffer = Buffer.from(right.toLowerCase(), 'utf8');
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function validatePortalProfile(profile: AdminProfileRow | null): NextResponse | null {
  if (!profile) {
    return NextResponse.json(
      { error: 'Account not found in society directory.' },
      { status: 403 }
    );
  }
  if (String(profile.status || '').trim().toLowerCase() !== 'active') {
    return NextResponse.json({ error: 'Account is inactive.' }, { status: 403 });
  }
  const normalizedRole = String(profile.type || '').trim().toLowerCase();
  if (normalizedRole !== 'admin' && normalizedRole !== 'super_admin') {
    return NextResponse.json(
      { error: 'This account does not have Admin portal access.' },
      { status: 403 }
    );
  }
  return null;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const identifier = String(body?.identifier ?? body?.email ?? '').trim();
    const secret = String(body?.password ?? body?.access_key ?? body?.key ?? '');

    if (!identifier || !secret) {
      return NextResponse.json(
        { error: 'Admin ID / email and access key / password are required.' },
        { status: 400 }
      );
    }

    const adminClient = getSupabaseAdminClient();
    let loginEmail = identifier.toLowerCase();
    let authPassword = secret;
    let preloadedProfile: AdminProfileRow | null = null;

    if (!identifier.includes('@')) {
      // Admin ID + Access Key login.
      const adminCode = identifier.toUpperCase();
      const { data: credential, error: credentialError } = await adminClient
        .from('admin_credentials')
        .select('user_id, admin_code, access_key_hash, is_active')
        .eq('admin_code', adminCode)
        .maybeSingle();

      if (credentialError) {
        console.error('[admin/login] admin_credentials query error:', credentialError.message);
        return NextResponse.json(
          { error: 'Unable to verify Admin ID right now.' },
          { status: 500 }
        );
      }

      const cred = credential as AdminCredentialRow | null;
      const submittedHash = hashAccessKey(secret);
      if (
        !cred ||
        !cred.is_active ||
        !cred.access_key_hash ||
        !safeHexEqual(cred.access_key_hash, submittedHash)
      ) {
        return NextResponse.json(
          { error: 'Invalid Admin ID or Access Key.' },
          { status: 401 }
        );
      }

      const { data: profileData, error: profileError } = await adminClient
        .from('users')
        .select('user_id, email, name, type, status')
        .eq('user_id', cred.user_id)
        .maybeSingle();

      if (profileError) {
        console.error('[admin/login] public.users query error:', profileError.message);
        return NextResponse.json(
          { error: 'Unable to verify account in database.' },
          { status: 500 }
        );
      }

      preloadedProfile = (profileData as AdminProfileRow | null) ?? null;
      const profileErrorResponse = validatePortalProfile(preloadedProfile);
      if (profileErrorResponse) return profileErrorResponse;

      // Keep the auth password in sync with the generated Access Key so ID + Key
      // login also works for admins created before this flow was added.
      const { error: passwordSyncError } = await adminClient.auth.admin.updateUserById(
        cred.user_id,
        { password: secret }
      );
      if (passwordSyncError) {
        console.error('[admin/login] password sync error:', passwordSyncError.message);
        return NextResponse.json(
          { error: 'Unable to prepare the login session. Please ask the Super Admin to generate a new key.' },
          { status: 500 }
        );
      }

      loginEmail = String(preloadedProfile?.email || '').trim().toLowerCase();
      authPassword = secret;
    }

    if (!loginEmail) {
      return NextResponse.json({ error: 'Account email is missing.' }, { status: 400 });
    }

    const supabase = await createSupabaseServerAuthClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: loginEmail,
      password: authPassword,
    });

    if (error || !data.user) {
      return NextResponse.json(
        { error: error?.message || 'Invalid login credentials.' },
        { status: 401 }
      );
    }

    const profile =
      preloadedProfile && preloadedProfile.user_id === data.user.id
        ? preloadedProfile
        : (
            (
              await adminClient
                .from('users')
                .select('user_id, email, name, type, status')
                .eq('user_id', data.user.id)
                .maybeSingle()
            ).data as AdminProfileRow | null
          );

    const profileErrorResponse = validatePortalProfile(profile);
    if (profileErrorResponse) {
      await supabase.auth.signOut();
      return profileErrorResponse;
    }

    const normalizedRole = String(profile?.type || '').trim().toLowerCase();
    return NextResponse.json({
      user: {
        id: profile!.user_id,
        name: profile!.name || 'Committee Member',
        email: profile!.email,
        role: normalizedRole === 'super_admin' ? 'SuperAdmin' : 'Admin',
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to sign in.' },
      { status: 500 }
    );
  }
}
