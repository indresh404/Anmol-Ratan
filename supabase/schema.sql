-- ============================================================================
-- Anmol Ratan Society Portal - 3-Table Supabase Schema
-- Tables:
--   1. public.users       (SuperAdmin, Admin, Resident)
--   2. public.wings_rooms (Wings, Rooms/Flats, BHK configured by SuperAdmin)
--   3. public.user_rooms  (Maps user -> room with Owner / Rent status)
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Users Table (Simple: no wing/room columns here)
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null default '',
  phone text not null default '',
  user_type text not null default 'Resident'
    check (user_type in ('SuperAdmin', 'Admin', 'Resident')),
  profile_completed boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_users_email on public.users (email);
create index if not exists idx_users_user_type on public.users (user_type);

-- 2. Wings & Rooms Table (No area_sqft)
create table if not exists public.wings_rooms (
  id uuid primary key default gen_random_uuid(),
  wing text not null,
  room_number text not null,
  floor integer not null default 1,
  bhk text not null default '2 BHK'
    check (bhk in ('1 BHK', '2 BHK', '3 BHK', '4 BHK', 'Penthouse', 'Studio')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_wings_rooms_wing_room unique (wing, room_number)
);

create index if not exists idx_wings_rooms_wing on public.wings_rooms (wing);

-- 3. User-Room Mapping Table (Maps user to room + Owner / Rent + SuperAdmin approval)
create table if not exists public.user_rooms (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  room_id uuid not null references public.wings_rooms (id) on delete cascade,
  occupancy_type text not null default 'Owner'
    check (occupancy_type in ('Owner', 'Rent')),
  approved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_user_rooms_user unique (user_id)
);

-- Grant table permissions to Supabase roles (fixes "permission denied for table users")
grant usage on schema public to anon, authenticated;
grant select, insert, update on public.users to authenticated;
grant select on public.wings_rooms to anon, authenticated;
grant select, insert, update on public.user_rooms to authenticated;

create index if not exists idx_user_rooms_room_id on public.user_rooms (room_id);

-- Enable Row Level Security
alter table public.users enable row level security;
alter table public.wings_rooms enable row level security;
alter table public.user_rooms enable row level security;

-- RLS Policies for users
drop policy if exists "Users can view own profile" on public.users;
create policy "Users can view own profile"
  on public.users for select
  using (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.users;
create policy "Users can insert own profile"
  on public.users for insert
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.users;
create policy "Users can update own profile"
  on public.users for update
  using (auth.uid() = id);

-- RLS Policies for wings_rooms
drop policy if exists "Authenticated users can view wings_rooms" on public.wings_rooms;
create policy "Authenticated users can view wings_rooms"
  on public.wings_rooms for select
  to authenticated
  using (true);

drop policy if exists "Anon can view wings_rooms" on public.wings_rooms;
create policy "Anon can view wings_rooms"
  on public.wings_rooms for select
  to anon
  using (true);

-- RLS Policies for user_rooms
drop policy if exists "Users can view own room mapping" on public.user_rooms;
create policy "Users can view own room mapping"
  on public.user_rooms for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own room mapping" on public.user_rooms;
create policy "Users can insert own room mapping"
  on public.user_rooms for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own room mapping" on public.user_rooms;
create policy "Users can update own room mapping"
  on public.user_rooms for update
  using (auth.uid() = user_id);
