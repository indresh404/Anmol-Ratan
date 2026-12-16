import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { recordSuperAdminAction } from '@/lib/super-admin/database';
import { getSupabaseAdminClient, getSupabaseAuthClient } from '@/lib/supabase/admin';

const adminSchema = z.object({
  type: z.literal('admin'),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  phone: z.string().trim().min(7).max(30),
  designation: z.string().trim().min(2).max(100),
  permissions: z.array(z.enum(['BILLING_MANAGE', 'PAYMENTS_VERIFY', 'REPORTS_VIEW'])).default([
    'BILLING_MANAGE',
    'PAYMENTS_VERIFY',
    'REPORTS_VIEW',
  ]),
});

const residentSchema = z.object({
  type: z.literal('resident'),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  phone: z.string().trim().min(7).max(30),
  flatNumber: z.string().trim().regex(/^(?:[A-C]-)?\d{3}$/i, 'Enter a valid room number, such as 101.'),
  wingCode: z.enum(['A', 'B', 'C']),
  relationship: z.enum(['OWNER', 'TENANT', 'AUTHORIZED_OCCUPANT']),
});

const createAccountSchema = z.discriminatedUnion('type', [adminSchema, residentSchema]);

const actionSchema = z.object({
  type: z.enum(['admin', 'resident']),
  id: z.string().uuid(),
  action: z.enum(['toggle', 'reset_password']),
});

type AuthUser = {
  id: string;
  email?: string;
  email_confirmed_at?: string | null;
  last_sign_in_at?: string | null;
  app_metadata?: Record<string, unknown>;
};

async function getAuthUsersByEmail(): Promise<Map<string, AuthUser>> {
  const admin = getSupabaseAdminClient();
  const users = new Map<string, AuthUser>();
  for (let page = 1; ; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(error.message);
    for (const user of data.users) {
      if (user.email) users.set(user.email.toLowerCase(), user);
    }
    if (data.users.length < 1000) break;
  }
  return users;
}

function accountStatus(
  active: boolean,
  profileCompleted: boolean,
  authUser?: AuthUser
): 'ACTIVE' | 'INACTIVE' | 'INVITED' {
  if (!active) return 'INACTIVE';
  return profileCompleted && authUser?.email_confirmed_at ? 'ACTIVE' : 'INVITED';
}

export async function GET() {
  try {
    await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const admin = getSupabaseAdminClient();
    const [
      { data: accounts, error: accountsError },
      { data: assignments, error: assignmentsError },
      { data: rooms, error: roomsError },
      authUsers,
    ] = await Promise.all([
      admin
        .from('users')
        .select('id, name, email, phone, user_type, active, profile_completed, created_at')
        .in('user_type', ['Admin', 'Resident'])
        .order('created_at', { ascending: false }),
      admin
        .from('user_rooms')
        .select('user_id, room_id, occupancy_type, approved'),
      admin.from('rooms').select('id, wing, room_number'),
      getAuthUsersByEmail(),
    ]);

    for (const error of [accountsError, assignmentsError, roomsError]) {
      if (error) throw new Error(error.message);
    }

    const roomById = new Map((rooms ?? []).map((room) => [room.id, room]));
    const assignmentByUser = new Map((assignments ?? []).map((row) => [row.user_id, row]));
    const admins = (accounts ?? [])
      .filter((user) => user.user_type === 'Admin')
      .map((user) => {
        const authUser = authUsers.get(user.email.toLowerCase());
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          designation: String(authUser?.app_metadata?.designation || 'Society Admin'),
          permissions: Array.isArray(authUser?.app_metadata?.permissions)
            ? authUser.app_metadata.permissions.filter(
                (permission): permission is string => typeof permission === 'string'
              )
            : ['BILLING_MANAGE', 'PAYMENTS_VERIFY', 'REPORTS_VIEW'],
          status: accountStatus(user.active, user.profile_completed, authUser),
          createdAt: user.created_at,
          lastLoginAt: authUser?.last_sign_in_at ?? null,
        };
      });
    const residents = (accounts ?? [])
      .filter((user) => user.user_type === 'Resident')
      .map((user) => {
        const assignment = assignmentByUser.get(user.id);
        const room = assignment ? roomById.get(assignment.room_id) : null;
        const authUser = authUsers.get(user.email.toLowerCase());
        const relation = authUser?.app_metadata?.relationship;
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          flatNumber: room?.room_number ?? '',
          wingCode: room?.wing ?? '',
          relationship:
            relation === 'AUTHORIZED_OCCUPANT'
              ? relation
              : assignment?.occupancy_type === 'Rent'
                ? 'TENANT'
                : 'OWNER',
          status: accountStatus(user.active, user.profile_completed, authUser),
          createdAt: user.created_at,
        };
      });

    return NextResponse.json({ admins, residents }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load accounts.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body: unknown = await request.json();
    const parsed = createAccountSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid account details.' },
        { status: 400 }
      );
    }

    const admin = getSupabaseAdminClient();
    const account = parsed.data;
    const email = account.email.toLowerCase();
    const { data: existing, error: existingError } = await admin
      .from('users')
      .select('id, user_type')
      .eq('email', email)
      .maybeSingle();
    if (existingError) throw new Error(existingError.message);
    if (existing) {
      return NextResponse.json({ error: 'An account with this email already exists.' }, { status: 409 });
    }

    let room: { id: string; wing: string; room_number: string } | null = null;
    if (parsed.data.type === 'resident') {
      const roomNumber = parsed.data.flatNumber.replace(/^[A-C]-/i, '');
      const { data, error } = await admin
        .from('rooms')
        .select('id, wing, room_number')
        .eq('wing', parsed.data.wingCode)
        .eq('room_number', roomNumber)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) {
        return NextResponse.json(
          { error: `Room ${parsed.data.wingCode}-${roomNumber} is not configured.` },
          { status: 400 }
        );
      }
      room = data;
    }

    const origin = new URL(request.url).origin;
    const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
      data: { full_name: account.name, phone: account.phone },
      redirectTo: parsed.data.type === 'admin'
        ? `${origin}/admin/login?invite=1`
        : `${origin}/resident`,
    });
    if (inviteError || !invited.user) {
      return NextResponse.json(
        { error: inviteError?.message || 'Could not send the account invitation.' },
        { status: 400 }
      );
    }

    const userId = invited.user.id;
    const { error: profileError } = await admin
      .from('users')
      .update({
        name: account.name,
        phone: account.phone,
        user_type: parsed.data.type === 'admin' ? 'Admin' : 'Resident',
        active: true,
        profile_completed: parsed.data.type === 'admin',
      })
      .eq('id', userId);
    if (profileError) {
      throw new Error(`Invitation sent, but the account profile could not be saved: ${profileError.message}`);
    }

    if (parsed.data.type === 'admin') {
      const { error } = await admin.auth.admin.updateUserById(userId, {
        app_metadata: {
          ...invited.user.app_metadata,
          designation: parsed.data.designation,
          permissions: parsed.data.permissions,
        },
      });
      if (error) throw new Error(`Invitation sent, but admin details could not be saved: ${error.message}`);
    } else if (room) {
      const occupancyType = parsed.data.relationship === 'OWNER' ? 'Owner' : 'Rent';
      const { error } = await admin.from('user_rooms').upsert(
        {
          user_id: userId,
          room_id: room.id,
          occupancy_type: occupancyType,
          approved: false,
        },
        { onConflict: 'user_id' }
      );
      if (error) throw new Error(`Invitation sent, but the room request could not be saved: ${error.message}`);

      const { error: metadataError } = await admin.auth.admin.updateUserById(userId, {
        app_metadata: {
          ...invited.user.app_metadata,
          relationship: parsed.data.relationship,
        },
      });
      if (metadataError) throw new Error(`Invitation sent, but resident details could not be saved: ${metadataError.message}`);
    }

    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      parsed.data.type === 'admin' ? 'ADMIN_INVITED' : 'RESIDENT_INVITED',
      userId,
      parsed.data.type === 'admin'
        ? { targetEmail: email, designation: parsed.data.designation }
        : { targetEmail: email, roomId: room?.id }
    );
    return NextResponse.json({ ok: true, invitationSent: true }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to create account.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const parsed = actionSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid account action.' }, { status: 400 });
    }

    const admin = getSupabaseAdminClient();
    const { data: account, error: accountError } = await admin
      .from('users')
      .select('id, email, user_type, active')
      .eq('id', parsed.data.id)
      .eq('user_type', parsed.data.type === 'admin' ? 'Admin' : 'Resident')
      .maybeSingle();
    if (accountError) throw new Error(accountError.message);
    if (!account) return NextResponse.json({ error: 'Account not found.' }, { status: 404 });

    if (parsed.data.action === 'toggle') {
      const { error } = await admin
        .from('users')
        .update({ active: !account.active })
        .eq('id', account.id);
      if (error) throw new Error(error.message);
      const status = account.active ? 'INACTIVE' : 'ACTIVE';
      await recordSuperAdminAction(
        { userId: session.userId, email: session.email },
        'ACCOUNT_STATUS_CHANGED',
        account.id,
        { targetEmail: account.email, status }
      );
      return NextResponse.json({ ok: true, message: `Account ${status.toLowerCase()}.` });
    }

    const { error: resetError } = await getSupabaseAuthClient().auth.resetPasswordForEmail(
      account.email,
      {
        redirectTo: parsed.data.type === 'admin'
          ? `${new URL(request.url).origin}/admin/login?reset=1`
          : `${new URL(request.url).origin}/resident/reset-password`,
      }
    );
    if (resetError) throw new Error(resetError.message);
    await recordSuperAdminAction(
      { userId: session.userId, email: session.email },
      'ACCOUNT_PASSWORD_RESET_SENT',
      account.id,
      { targetEmail: account.email }
    );
    return NextResponse.json({ ok: true, message: `Password reset email sent to ${account.email}.` });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to update account.' },
      { status: 500 }
    );
  }
}
