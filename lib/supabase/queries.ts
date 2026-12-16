import { getSupabaseServerClient } from './server';
import { getSupabaseAdminClient } from './admin';

export type UserType = 'SuperAdmin' | 'Admin' | 'Resident';
export type BhkType = '1 BHK' | '2 BHK';
export type OccupancyType = 'Owner' | 'Rent';

export interface DbUser {
  id: string;
  email: string;
  name: string;
  phone: string;
  user_type: UserType;
  profile_completed: boolean;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface DbWingRoom {
  id: string;
  wing: string;
  room_number: string;
  bhk: BhkType;
  created_at: string;
  updated_at: string;
}

export interface DbUserRoom {
  id: string;
  user_id: string;
  room_id: string;
  occupancy_type: OccupancyType;
  approved: boolean;
  created_at: string;
  updated_at: string;
  rooms?: DbWingRoom;
}

// ---------------------------------------------------------------------------
// Table 1: users
// ---------------------------------------------------------------------------

export async function getUserById(id: string, accessToken?: string): Promise<DbUser | null> {
  const supabase = getSupabaseServerClient(accessToken);
  const { data, error } = await supabase
    .from('users')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data as DbUser | null;
}

export async function upsertResidentFromGoogleAuth(
  params: {
    id: string;
    email: string;
    name?: string;
  },
  accessToken?: string
): Promise<DbUser> {
  const supabase = getSupabaseServerClient(accessToken);
  const existing = await getUserById(params.id, accessToken);
  if (existing) return existing;

  const { data, error } = await supabase
    .from('users')
    .insert({
      id: params.id,
      email: params.email.toLowerCase(),
      name: params.name ?? '',
      phone: '',
      user_type: 'Resident',
      profile_completed: false,
      active: true,
    })
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data as DbUser;
}

// ---------------------------------------------------------------------------
// Table 2: rooms
// ---------------------------------------------------------------------------

export async function listWingsRooms(accessToken?: string): Promise<DbWingRoom[]> {
  const supabase = getSupabaseServerClient(accessToken);
  const { data, error } = await supabase
    .from('rooms')
    .select('id, wing, room_number, bhk, created_at, updated_at')
    .order('wing', { ascending: true })
    .order('room_number', { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as DbWingRoom[];
}

export async function upsertWingRoom(
  params: {
    wing: string;
    room_number: string;
    bhk: BhkType;
  },
  accessToken?: string
): Promise<DbWingRoom> {
  const supabase = getSupabaseServerClient(accessToken);
  const { data, error } = await supabase
    .from('rooms')
    .upsert(
      {
        wing: params.wing.trim().toUpperCase(),
        room_number: params.room_number.trim(),
        bhk: params.bhk,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'wing,room_number' }
    )
    .select('id, wing, room_number, bhk, created_at, updated_at')
    .single();

  if (error) throw new Error(error.message);
  return data as DbWingRoom;
}

export async function deleteWingRoom(id: string, accessToken?: string): Promise<void> {
  const supabase = getSupabaseServerClient(accessToken);
  const { error } = await supabase.from('rooms').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// Table 3: user_rooms (maps user -> room + Owner / Rent)
// ---------------------------------------------------------------------------

export async function getUserRoomMapping(
  userId: string,
  accessToken?: string
): Promise<DbUserRoom | null> {
  const supabase = getSupabaseServerClient(accessToken);
  const { data, error } = await supabase
    .from('user_rooms')
    .select('*, rooms(id, wing, room_number, bhk, created_at, updated_at)')
    .eq('user_id', userId)
    .eq('approved', true)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data as DbUserRoom | null;
}

/**
 * The resident's pending room request. It is deliberately NOT a room mapping:
 * every assignment query filters `approved = true`, so the room stays vacant
 * and unassigned until a Super Admin approves this specific request.
 */
export async function getUserPendingRoomMapping(
  userId: string,
  accessToken?: string
): Promise<DbUserRoom | null> {
  const supabase = getSupabaseServerClient(accessToken);
  const { data, error } = await supabase
    .from('user_rooms')
    .select('*, rooms(id, wing, room_number, bhk, created_at, updated_at)')
    .eq('user_id', userId)
    .eq('approved', false)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data as DbUserRoom | null;
}

export async function completeResidentProfile(
  params: {
    id: string;
    name: string;
    phone: string;
    wing: string;
    room_number: string;
    occupancy_type: OccupancyType;
  },
  accessToken?: string
): Promise<{ user: DbUser; pendingRoomMapping: DbUserRoom }> {
  const supabase = getSupabaseServerClient(accessToken);

  const { data: room, error: roomError } = await supabase
    .from('rooms')
    .select('id, wing, room_number, bhk, created_at, updated_at')
    .eq('wing', params.wing)
    .eq('room_number', params.room_number)
    .maybeSingle();

  if (roomError) throw new Error(roomError.message);
  if (!room) {
    throw new Error(`Room ${params.wing}-${params.room_number} is not configured by SuperAdmin.`);
  }

  const { data: user, error: userError } = await supabase
    .from('users')
    .update({
      name: params.name.trim(),
      phone: params.phone.trim(),
      profile_completed: true,
      updated_at: new Date().toISOString(),
    })
    .eq('id', params.id)
    .select('*')
    .single();

  if (userError) throw new Error(userError.message);

  // Room requests are stored as an unapproved user_rooms row. They are not a
  // mapping yet: only Super Admin approval flips `approved` to true and maps
  // this exact room to this resident. Any later profile edit resets it to
  // pending again.
  const admin = getSupabaseAdminClient();
  const { data: pendingRoomMapping, error: mapError } = await admin
    .from('user_rooms')
    .upsert(
      {
        user_id: params.id,
        room_id: room.id,
        occupancy_type: params.occupancy_type,
        approved: false,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    )
    .select('*, rooms(id, wing, room_number, bhk, created_at, updated_at)')
    .single();

  if (mapError) throw new Error(mapError.message);

  return {
    user: user as DbUser,
    pendingRoomMapping: pendingRoomMapping as DbUserRoom,
  };
}
