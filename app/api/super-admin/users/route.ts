import { createHash, randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { recordSuperAdminAction } from '@/lib/super-admin/database';
import { getSupabaseAdminClient, getSupabaseAuthClient } from '@/lib/supabase/admin';

const inviteSchema = z.object({
  type: z.enum(['admin', 'resident']),
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(120),
  email: z.string().trim().email('Enter a valid email address.'),
  position: z.string().trim().max(80).optional().or(z.literal('')),
  phone: z
    .string()
    .trim()
    .min(7, 'Enter a valid phone number.')
    .max(20)
    .optional()
    .or(z.literal('')),
});

const updateSchema = z.object({
  user_id: z.string().uuid(),
  action: z.enum(['toggle', 'update', 'reset_password', 'regenerate_key']),
  name: z.string().trim().min(2).max(120).optional(),
  position: z.string().trim().max(80).optional().or(z.literal('')),
  phone: z.string().trim().max(20).optional().or(z.literal('')),
  occupancy_type: z.enum(['Owner', 'Tenant']).optional(),
  two_wheeler_count: z.number().int().min(0).max(50).optional(),
  four_wheeler_count: z.number().int().min(0).max(50).optional(),
});

interface CredentialRow {
  user_id: string;
  admin_code: string;
  position?: string | null;
  is_active?: boolean;
}


function isMissingPositionColumn(message?: string | null): boolean {
  return Boolean(
    message &&
      /position/i.test(message) &&
      /(column|schema cache|does not exist)/i.test(message)
  );
}

function generateAdminCredentials() {
  return {
    adminCode: `ADM-${randomBytes(3).toString('hex').toUpperCase()}`,
    accessKey: `KEY-${randomBytes(8).toString('hex').toUpperCase()}`,
  };
}

interface UserRow {
  user_id: string;
  name: string | null;
  email: string;
  phone: string | null;
  type: 'super_admin' | 'admin' | 'resident';
  status: 'active' | 'inactive';
  created_at: string;
}

interface DetailsRow {
  resident_id: string;
  occupancy_type: 'Owner' | 'Tenant';
  two_wheeler_count: number;
  four_wheeler_count: number;
}

export async function GET() {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const admin = getSupabaseAdminClient();
    const [usersRes, detailsRes] = await Promise.all([
      admin
        .from('users')
        .select('user_id, name, email, phone, type, status, created_at')
        .in('type', ['admin', 'resident'])
        .order('created_at', { ascending: false }),
      admin
        .from('resident_details')
        .select('resident_id, occupancy_type, two_wheeler_count, four_wheeler_count'),
    ]);

    let credsRes = await admin
      .from('admin_credentials')
      .select('user_id, admin_code, position');
    const authPositionByUser = new Map<string, string>();

    if (credsRes.error && isMissingPositionColumn(credsRes.error.message)) {
      // Compatibility until the position column is applied on an existing DB.
      credsRes = await admin.from('admin_credentials').select('user_id, admin_code');
      if (!credsRes.error) {
        const { data: authList } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
        for (const authUser of authList?.users ?? []) {
          const position = (authUser.user_metadata as Record<string, unknown> | undefined)?.position;
          if (typeof position === 'string' && position.trim()) {
            authPositionByUser.set(authUser.id, position.trim());
          }
        }
      }
    }

    if (usersRes.error) throw new Error(usersRes.error.message);
    if (detailsRes.error) throw new Error(detailsRes.error.message);
    if (credsRes.error) throw new Error(credsRes.error.message);

    const detailsMap = new Map(
      ((detailsRes.data ?? []) as DetailsRow[]).map((d) => [d.resident_id, d])
    );
    const credsMap = new Map(
      ((credsRes.data ?? []) as unknown as CredentialRow[]).map((c) => [c.user_id, c])
    );

    const users = ((usersRes.data ?? []) as UserRow[]).map((u) => {
      const details = detailsMap.get(u.user_id);
      const credential = credsMap.get(u.user_id);
      return {
        user_id: u.user_id,
        name: u.name ?? '',
        email: u.email,
        phone: u.phone ?? '',
        type: u.type,
        status: u.status,
        created_at: u.created_at,
        admin_code: credential?.admin_code ?? null,
        position:
          u.type === 'admin'
            ? credential?.position || authPositionByUser.get(u.user_id) || null
            : null,
        occupancy_type: details?.occupancy_type ?? null,
        two_wheeler_count: details?.two_wheeler_count ?? 0,
        four_wheeler_count: details?.four_wheeler_count ?? 0,
        profile_completed: Boolean(details),
      };
    });

    return NextResponse.json({ users }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load users.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const parsed = inviteSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid account details.' },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const admin = getSupabaseAdminClient();

    const { data: existing, error: existingError } = await admin
      .from('users')
      .select('user_id')
      .eq('email', email)
      .maybeSingle();
    if (existingError) throw new Error(existingError.message);
    if (existing) {
      return NextResponse.json(
        { error: 'An account with this email already exists.' },
        { status: 409 }
      );
    }

    const isAdmin = parsed.data.type === 'admin';
    const position = isAdmin ? parsed.data.position?.trim() || '' : null;
    if (isAdmin && !position) {
      return NextResponse.json(
        { error: 'Position is required for Admin accounts.' },
        { status: 400 }
      );
    }
    const generatedCredentials = isAdmin ? generateAdminCredentials() : null;
    const adminCode = generatedCredentials?.adminCode ?? null;
    const accessKey = generatedCredentials?.accessKey ?? null;

    const origin = new URL(request.url).origin;
    let userId = '';

    if (isAdmin && accessKey) {
      // Admin accounts sign in with the generated Admin ID + Access Key.
      // Setting the initial auth password to the Access Key makes that login
      // work immediately without depending on invitation email delivery.
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email,
        password: accessKey,
        email_confirm: true,
        user_metadata: {
          full_name: parsed.data.name,
          phone: parsed.data.phone || null,
          position,
        },
      });
      if (createError || !created.user) {
        return NextResponse.json(
          { error: createError?.message || 'Could not create the admin account.' },
          { status: 400 }
        );
      }
      userId = created.user.id;
    } else {
      const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(
        email,
        {
          data: { full_name: parsed.data.name, phone: parsed.data.phone || null },
          redirectTo: `${origin}/resident`,
        }
      );
      if (inviteError || !invited.user) {
        return NextResponse.json(
          { error: inviteError?.message || 'Could not send the account invitation.' },
          { status: 400 }
        );
      }
      userId = invited.user.id;
    }

    const { error: upsertError } = await admin.from('users').upsert(
      {
        user_id: userId,
        email,
        name: parsed.data.name,
        phone: parsed.data.phone ? parsed.data.phone : null,
        type: parsed.data.type,
        status: 'active',
      },
      { onConflict: 'user_id' }
    );
    if (upsertError) {
      await admin.auth.admin.deleteUser(userId).catch(() => undefined);
      throw new Error(upsertError.message);
    }

    if (isAdmin && accessKey && adminCode) {
      const accessKeyHash = createHash('sha256').update(accessKey).digest('hex');
      const baseCredential = {
        user_id: userId,
        admin_code: adminCode,
        access_key_hash: accessKeyHash,
        created_by: session.userId,
      };

      let { error: credError } = await admin.from('admin_credentials').insert({
        ...baseCredential,
        position,
      });

      if (credError && isMissingPositionColumn(credError.message)) {
        // Compatibility until the optional position column is applied.
        const retry = await admin.from('admin_credentials').insert(baseCredential);
        credError = retry.error;
      }

      if (credError) {
        // Do not leave a half-created Admin account behind when credential
        // storage fails (for example, a missing service-role table grant).
        const { error: cleanupError } = await admin.auth.admin.deleteUser(userId);
        if (cleanupError) {
          console.error(
            '[super-admin/users] Failed to clean up admin after credential insert error:',
            cleanupError.message
          );
        }
        throw new Error(`Could not store admin credentials: ${credError.message}`);
      }
    }

    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      isAdmin ? 'ADMIN_CREATED' : 'RESIDENT_INVITED',
      userId,
      {
        targetEmail: email,
        targetName: parsed.data.name,
        role: parsed.data.type,
        position,
        adminCode,
      }
    );

    return NextResponse.json(
      {
        ok: true,
        invitationSent: !isAdmin,
        user_id: userId,
        admin_code: adminCode,
        access_key: accessKey,
        position,
      },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to invite account.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const parsed = updateSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid account update.' },
        { status: 400 }
      );
    }

    const admin = getSupabaseAdminClient();
    const { data: targetData, error: targetError } = await admin
      .from('users')
      .select('user_id, name, email, phone, type, status')
      .eq('user_id', parsed.data.user_id)
      .maybeSingle();
    if (targetError) throw new Error(targetError.message);
    if (!targetData) {
      return NextResponse.json({ error: 'Account not found.' }, { status: 404 });
    }

    const target = targetData as UserRow;
    if (target.type === 'super_admin') {
      return NextResponse.json(
        { error: 'The Super Admin account cannot be managed from this screen.' },
        { status: 403 }
      );
    }

    if (parsed.data.action === 'toggle') {
      const nextStatus = target.status === 'active' ? 'inactive' : 'active';
      const { error } = await admin
        .from('users')
        .update({ status: nextStatus })
        .eq('user_id', target.user_id);
      if (error) throw new Error(error.message);

      await recordSuperAdminAction(
        { userId: session.userId, email: session.email },
        'ACCOUNT_STATUS_CHANGED',
        target.user_id,
        { targetEmail: target.email, status: nextStatus }
      );
      return NextResponse.json({ ok: true, status: nextStatus });
    }

    if (parsed.data.action === 'reset_password') {
      const origin = new URL(request.url).origin;
      const { error } = await getSupabaseAuthClient().auth.resetPasswordForEmail(target.email, {
        redirectTo:
          target.type === 'admin'
            ? `${origin}/admin/login?reset=1`
            : `${origin}/resident/reset-password`,
      });
      if (error) throw new Error(error.message);

      await recordSuperAdminAction(
        { userId: session.userId, email: session.email },
        'ACCOUNT_PASSWORD_RESET_SENT',
        target.user_id,
        { targetEmail: target.email }
      );
      return NextResponse.json({
        ok: true,
        message: `Password reset email sent to ${target.email}.`,
      });
    }

    if (parsed.data.action === 'regenerate_key') {
      if (target.type !== 'admin') {
        return NextResponse.json(
          { error: 'Only Admin accounts can generate an Access Key.' },
          { status: 400 }
        );
      }

      const { accessKey } = generateAdminCredentials();
      const accessKeyHash = createHash('sha256').update(accessKey).digest('hex');

      let existingCredential = await admin
        .from('admin_credentials')
        .select('user_id, admin_code, position')
        .eq('user_id', target.user_id)
        .maybeSingle();

      if (existingCredential.error && isMissingPositionColumn(existingCredential.error.message)) {
        existingCredential = await admin
          .from('admin_credentials')
          .select('user_id, admin_code')
          .eq('user_id', target.user_id)
          .maybeSingle();
      }
      if (existingCredential.error) throw new Error(existingCredential.error.message);

      let adminCode = (existingCredential.data as CredentialRow | null)?.admin_code ?? null;

      if (adminCode) {
        const { error: updateCredentialError } = await admin
          .from('admin_credentials')
          .update({ access_key_hash: accessKeyHash, is_active: true })
          .eq('user_id', target.user_id);
        if (updateCredentialError) throw new Error(updateCredentialError.message);
      } else {
        const generated = generateAdminCredentials();
        adminCode = generated.adminCode;
        const baseCredential = {
          user_id: target.user_id,
          admin_code: adminCode,
          access_key_hash: accessKeyHash,
          created_by: session.userId,
          is_active: true,
        };
        let { error: insertCredentialError } = await admin
          .from('admin_credentials')
          .insert(baseCredential);
        if (insertCredentialError) throw new Error(insertCredentialError.message);
      }

      const { error: passwordError } = await admin.auth.admin.updateUserById(target.user_id, {
        password: accessKey,
      });
      if (passwordError) throw new Error(passwordError.message);

      await recordSuperAdminAction(
        { userId: session.userId, email: session.email },
        'ADMIN_KEY_REGENERATED',
        target.user_id,
        { targetEmail: target.email, targetName: target.name, adminCode }
      );

      return NextResponse.json({
        ok: true,
        admin_code: adminCode,
        access_key: accessKey,
      });
    }

    // action === 'update'
    const phoneValue =
      parsed.data.phone !== undefined
        ? parsed.data.phone.trim() || null
        : target.phone || null;

    const { error: userError } = await admin
      .from('users')
      .update({
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        phone: phoneValue,
      })
      .eq('user_id', target.user_id);
    if (userError) throw new Error(userError.message);

    if (target.type === 'admin' && parsed.data.position !== undefined) {
      const position = parsed.data.position.trim();
      if (!position) {
        return NextResponse.json({ error: 'Position is required.' }, { status: 400 });
      }
      const { error: positionError } = await admin
        .from('admin_credentials')
        .update({ position })
        .eq('user_id', target.user_id);

      if (positionError && isMissingPositionColumn(positionError.message)) {
        // Compatibility until the position column is applied: keep the value
        // in auth metadata so it is not lost.
        const { data: authUserData, error: authUserError } =
          await admin.auth.admin.getUserById(target.user_id);
        if (authUserError) throw new Error(authUserError.message);
        const { error: metadataError } = await admin.auth.admin.updateUserById(target.user_id, {
          user_metadata: {
            ...(authUserData.user?.user_metadata ?? {}),
            position,
          },
        });
        if (metadataError) throw new Error(metadataError.message);
      } else if (positionError) {
        throw new Error(positionError.message);
      }
    }

    if (
      target.type === 'resident' &&
      (parsed.data.occupancy_type !== undefined ||
        parsed.data.two_wheeler_count !== undefined ||
        parsed.data.four_wheeler_count !== undefined)
    ) {
      const { error: detailsError } = await admin.from('resident_details').upsert(
        {
          resident_id: target.user_id,
          ...(parsed.data.occupancy_type !== undefined
            ? { occupancy_type: parsed.data.occupancy_type }
            : {}),
          ...(parsed.data.two_wheeler_count !== undefined
            ? { two_wheeler_count: parsed.data.two_wheeler_count }
            : {}),
          ...(parsed.data.four_wheeler_count !== undefined
            ? { four_wheeler_count: parsed.data.four_wheeler_count }
            : {}),
        },
        { onConflict: 'resident_id' }
      );
      if (detailsError) throw new Error(detailsError.message);
    }

    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      'ACCOUNT_UPDATED',
      target.user_id,
      { targetEmail: target.email, updated: Object.keys(parsed.data).filter((k) => k !== 'user_id' && k !== 'action') }
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update account.';
    const status = /duplicate key|already exists|unique/i.test(message) ? 409 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(request: NextRequest) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const userId = z.string().uuid().parse(body?.user_id);

    const admin = getSupabaseAdminClient();
    const { data: targetData, error: targetError } = await admin
      .from('users')
      .select('user_id, name, email, type')
      .eq('user_id', userId)
      .maybeSingle();

    if (targetError) throw new Error(targetError.message);
    if (!targetData) return NextResponse.json({ error: 'Account not found.' }, { status: 404 });
    if (targetData.type === 'super_admin') {
      return NextResponse.json(
        { error: 'The Super Admin account cannot be deleted.' },
        { status: 403 }
      );
    }

    const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
    if (deleteError) throw new Error(deleteError.message);

    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      'USER_DELETED',
      userId,
      { targetEmail: targetData.email, targetName: targetData.name, role: targetData.type }
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to delete account.' },
      { status: 500 }
    );
  }
}
