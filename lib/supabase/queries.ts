import { getSupabaseAdminClient } from './admin';

export type UserType = 'super_admin' | 'admin' | 'resident';
export type BhkType = string;
export type OccupancyType = 'Owner' | 'Tenant';
export type AssignmentStatus = 'Pending' | 'Approved' | 'Rejected';

export interface DbUser {
  id: string;
  user_id: string;
  email: string;
  name: string;
  phone: string;
  type: UserType;
  status: 'active' | 'inactive';
  /** Kept for legacy screens. */
  user_type: 'SuperAdmin' | 'Admin' | 'Resident';
  /** Kept for legacy screens. */
  active: boolean;
  /** True once the resident has created resident_details. */
  profile_completed: boolean;
  two_wheeler_count: number;
  four_wheeler_count: number;
  created_at: string;
}

export interface DbWingRoom {
  id: string;
  wing: string;
  room_number: string;
  bhk: string;
  created_at?: string;
}

export interface DbUserRoom {
  id: string;
  user_id: string;
  room_id: string;
  occupancy_type: OccupancyType;
  approved: boolean;
  created_at?: string;
  rooms: DbWingRoom;
}

interface RawUserRow {
  user_id: string;
  name: string | null;
  email: string;
  phone: string | null;
  type: UserType;
  status: 'active' | 'inactive';
  created_at: string;
}

interface RawResidentDetails {
  resident_id: string;
  occupancy_type: OccupancyType;
  two_wheeler_count: number;
  four_wheeler_count: number;
  registration_status?: 'Pending' | 'Approved' | 'Rejected';
  rejection_reason?: string | null;
  approved_by?: string | null;
  approved_at?: string | null;
}

interface RawFlatRow {
  flat_id: number | string;
  wing: string;
  room_no: string;
  bhk: number;
  created_at?: string;
}

interface RawAssignmentRow {
  assignment_id: number | string;
  resident_id: string;
  flat_id: number | string;
  approval_status: AssignmentStatus;
  created_at?: string;
  flats?: RawFlatRow | RawFlatRow[] | null;
}

const ROLE_LABEL: Record<UserType, DbUser['user_type']> = {
  super_admin: 'SuperAdmin',
  admin: 'Admin',
  resident: 'Resident',
};

const ROLE_VALUE: Record<DbUser['user_type'], UserType> = {
  SuperAdmin: 'super_admin',
  Admin: 'admin',
  Resident: 'resident',
};

export function roleToDb(value: DbUser['user_type']): UserType {
  return ROLE_VALUE[value];
}

export function roleLabel(value: UserType): DbUser['user_type'] {
  return ROLE_LABEL[value];
}

function mapFlat(flat: RawFlatRow): DbWingRoom {
  return {
    id: String(flat.flat_id),
    wing: flat.wing,
    room_number: flat.room_no,
    bhk: `${flat.bhk} BHK`,
    created_at: flat.created_at,
  };
}

function mapUser(
  row: RawUserRow,
  profileCompleted: boolean,
  details?: RawResidentDetails | null
): DbUser {
  return {
    id: row.user_id,
    user_id: row.user_id,
    email: row.email,
    name: row.name ?? '',
    phone: row.phone ?? '',
    type: row.type,
    status: row.status,
    user_type: roleLabel(row.type),
    active: row.status === 'active',
    profile_completed: profileCompleted,
    two_wheeler_count: Number(details?.two_wheeler_count ?? 0),
    four_wheeler_count: Number(details?.four_wheeler_count ?? 0),
    created_at: row.created_at,
  };
}

async function getResidentDetailsRow(residentId: string): Promise<RawResidentDetails | null> {
  const admin = getSupabaseAdminClient();
  const { data, error } = await admin
    .from('resident_details')
    .select('resident_id, occupancy_type, two_wheeler_count, four_wheeler_count, registration_status, rejection_reason, approved_by, approved_at')
    .eq('resident_id', residentId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as RawResidentDetails | null) ?? null;
}

async function mapAssignment(
  row: RawAssignmentRow,
  occupancyType: OccupancyType = 'Owner'
): Promise<DbUserRoom> {
  const flat = Array.isArray(row.flats) ? row.flats[0] : row.flats;
  return {
    id: String(row.assignment_id),
    user_id: row.resident_id,
    room_id: String(row.flat_id),
    occupancy_type: occupancyType,
    approved: row.approval_status === 'Approved',
    created_at: row.created_at,
    rooms: flat
      ? mapFlat(flat)
      : { id: String(row.flat_id), wing: '', room_number: '', bhk: '' },
  };
}

// ---------------------------------------------------------------------------
// USERS
// ---------------------------------------------------------------------------

export async function getUserById(id: string, _accessToken?: string): Promise<DbUser | null> {
  const admin = getSupabaseAdminClient();
  const { data, error } = await admin
    .from('users')
    .select('user_id, name, email, phone, type, status, created_at')
    .eq('user_id', id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  const row = data as RawUserRow;
  const details = row.type === 'resident' ? await getResidentDetailsRow(id) : null;
  return mapUser(row, Boolean(details), details);
}

export async function upsertResidentFromGoogleAuth(
  params: {
    id: string;
    email: string;
    name?: string;
  },
  accessToken?: string
): Promise<DbUser> {
  const existing = await getUserById(params.id, accessToken);
  if (existing) return existing;

  const admin = getSupabaseAdminClient();
  const { data, error } = await admin
    .from('users')
    .insert({
      user_id: params.id,
      email: params.email.trim().toLowerCase(),
      name: params.name ?? '',
      phone: null,
      type: 'resident',
      status: 'active',
    })
    .select('user_id, name, email, phone, type, status, created_at')
    .single();

  if (error) throw new Error(error.message);
  return mapUser(data as RawUserRow, false, null);
}

// ---------------------------------------------------------------------------
// FLATS (legacy "rooms" compatibility helpers for the resident portal)
// ---------------------------------------------------------------------------

export async function listWingsRooms(_accessToken?: string): Promise<DbWingRoom[]> {
  const admin = getSupabaseAdminClient();
  const { data, error } = await admin
    .from('flats')
    .select('flat_id, wing, room_no, bhk, created_at')
    .order('wing', { ascending: true })
    .order('room_no', { ascending: true });

  if (error) throw new Error(error.message);
  return ((data ?? []) as RawFlatRow[]).map(mapFlat);
}

export async function upsertWingRoom(
  params: {
    wing: string;
    room_number: string;
    bhk: BhkType;
  },
  _accessToken?: string
): Promise<DbWingRoom> {
  const admin = getSupabaseAdminClient();
  const numericBhk = Number.parseInt(String(params.bhk), 10) || 1;
  const { data, error } = await admin
    .from('flats')
    .upsert(
      {
        wing: params.wing.trim().toUpperCase(),
        room_no: params.room_number.trim(),
        bhk: numericBhk,
      },
      { onConflict: 'wing,room_no' }
    )
    .select('flat_id, wing, room_no, bhk, created_at')
    .single();

  if (error) throw new Error(error.message);
  return mapFlat(data as RawFlatRow);
}

export async function deleteWingRoom(id: string, _accessToken?: string): Promise<void> {
  const admin = getSupabaseAdminClient();
  const { error } = await admin.from('flats').delete().eq('flat_id', id);
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// FLAT_ASSIGNMENTS (legacy room-mapping response shape for resident screens)
// ---------------------------------------------------------------------------

export async function getUserRoomMapping(
  userId: string,
  _accessToken?: string
): Promise<DbUserRoom | null> {
  const admin = getSupabaseAdminClient();
  const { data, error } = await admin
    .from('flat_assignments')
    .select(
      'assignment_id, resident_id, flat_id, approval_status, created_at, flats(flat_id, wing, room_no, bhk, created_at)'
    )
    .eq('resident_id', userId)
    .eq('approval_status', 'Approved')
    .is('ended_at', null)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;
  const details = await getResidentDetailsRow(userId);
  return mapAssignment(data as RawAssignmentRow, details?.occupancy_type ?? 'Owner');
}

export async function getUserPendingRoomMapping(
  userId: string,
  _accessToken?: string
): Promise<DbUserRoom | null> {
  const admin = getSupabaseAdminClient();
  const { data, error } = await admin
    .from('flat_assignments')
    .select(
      'assignment_id, resident_id, flat_id, approval_status, created_at, flats(flat_id, wing, room_no, bhk, created_at)'
    )
    .eq('resident_id', userId)
    .eq('approval_status', 'Pending')
    .is('ended_at', null)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;
  const details = await getResidentDetailsRow(userId);
  return mapAssignment(data as RawAssignmentRow, details?.occupancy_type ?? 'Owner');
}

export async function completeResidentProfile(
  params: {
    id: string;
    name: string;
    phone: string;
    wing: string;
    room_number: string;
    occupancy_type: OccupancyType;
    two_wheeler_count: number;
    four_wheeler_count: number;
  },
  _accessToken?: string
): Promise<{
  user: DbUser;
  roomMapping: DbUserRoom | null;
  pendingRoomMapping: DbUserRoom | null;
}> {
  const admin = getSupabaseAdminClient();

  const { data: flat, error: flatError } = await admin
    .from('flats')
    .select('flat_id, wing, room_no, bhk, created_at')
    .eq('wing', params.wing.trim().toUpperCase())
    .eq('room_no', params.room_number.trim())
    .maybeSingle();

  if (flatError) throw new Error(flatError.message);
  if (!flat) {
    throw new Error(`Flat ${params.wing}-${params.room_number} is not configured by the Super Admin.`);
  }

  const { data: userRow, error: userError } = await admin
    .from('users')
    .update({
      name: params.name.trim(),
      phone: params.phone.trim(),
    })
    .eq('user_id', params.id)
    .select('user_id, name, email, phone, type, status, created_at')
    .single();

  if (userError) throw new Error(userError.message);

  // An already approved resident keeps the approved flat. Editing contact
  // details never silently moves or resets an approved assignment.
  const approved = await getUserRoomMapping(params.id);
  if (approved) {
    const approvedWing = String(approved.rooms?.wing || '').trim().toUpperCase();
    const approvedRoom = String(approved.rooms?.room_number || '').trim();
    const requestedWing = params.wing.trim().toUpperCase();
    const requestedRoom = params.room_number.trim();
    if (approvedWing !== requestedWing || approvedRoom !== requestedRoom) {
      throw new Error('Your flat/room cannot be changed after admin approval. Please contact the society admin.');
    }
    if (approved.occupancy_type && approved.occupancy_type !== params.occupancy_type) {
      throw new Error('Occupancy type cannot be changed after admin approval. Please contact the society admin.');
    }

    const { error: detailsError } = await admin
      .from('resident_details')
      .upsert(
        {
          resident_id: params.id,
          occupancy_type: approved.occupancy_type || params.occupancy_type,
          two_wheeler_count: params.two_wheeler_count,
          four_wheeler_count: params.four_wheeler_count,
        },
        { onConflict: 'resident_id' }
      );
    if (detailsError) throw new Error(detailsError.message);

    return {
      user: mapUser(userRow as RawUserRow, true, {
        resident_id: params.id,
        occupancy_type: approved.occupancy_type || params.occupancy_type,
        two_wheeler_count: params.two_wheeler_count,
        four_wheeler_count: params.four_wheeler_count,
      }),
      roomMapping: approved,
      pendingRoomMapping: null,
    };
  }

  const { error: detailsError } = await admin
    .from('resident_details')
    .upsert(
      {
        resident_id: params.id,
        occupancy_type: params.occupancy_type,
        two_wheeler_count: params.two_wheeler_count,
        four_wheeler_count: params.four_wheeler_count,
        registration_status: 'Pending',
        rejection_reason: null,
      },
      { onConflict: 'resident_id' }
    );

  if (detailsError) throw new Error(detailsError.message);

  const existingPending = await getUserPendingRoomMapping(params.id);
  let pending: DbUserRoom;

  if (existingPending) {
    const { data: updated, error: updateError } = await admin
      .from('flat_assignments')
      .update({ flat_id: flat.flat_id })
      .eq('assignment_id', existingPending.id)
      .eq('approval_status', 'Pending')
      .select(
        'assignment_id, resident_id, flat_id, approval_status, created_at, flats(flat_id, wing, room_no, bhk, created_at)'
      )
      .single();

    if (updateError) throw new Error(updateError.message);
    pending = await mapAssignment(updated as RawAssignmentRow, params.occupancy_type);
  } else {
    const { data: inserted, error: insertError } = await admin
      .from('flat_assignments')
      .insert({
        resident_id: params.id,
        flat_id: flat.flat_id,
        approval_status: 'Pending',
      })
      .select(
        'assignment_id, resident_id, flat_id, approval_status, created_at, flats(flat_id, wing, room_no, bhk, created_at)'
      )
      .single();

    if (insertError) throw new Error(insertError.message);
    pending = await mapAssignment(inserted as RawAssignmentRow, params.occupancy_type);
  }

  return {
    user: mapUser(userRow as RawUserRow, true, {
      resident_id: params.id,
      occupancy_type: params.occupancy_type,
      two_wheeler_count: params.two_wheeler_count,
      four_wheeler_count: params.four_wheeler_count,
    }),
    roomMapping: null,
    pendingRoomMapping: pending,
  };
}
