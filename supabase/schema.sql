-- ============================================================================
-- Anmol Ratan — single Supabase schema (3 tables)
--
--   1. public.users   one profile per Supabase auth user; trusted role lives on
--                     the row, invitation state comes from Supabase Auth
--   2. public.rooms   the room inventory Super Admin adds (wing / room / BHK)
--   3. public.user_rooms  which room a resident selected (Owner / Rent)
--
-- Paste this whole file into the Supabase SQL editor, or run:
--   psql "<DATABASE_URL>" -f supabase/schema.sql
--
-- Safe to run more than once.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. USERS
--    id = auth.users.id. user_type is the trusted role and can only be
--    changed by the service role (see trigger below). active = false means an
--    invited Super Admin has not set a password yet.
-- ----------------------------------------------------------------------------
create table if not exists public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  name text not null default '',
  phone text not null default '',
  user_type text not null default 'Resident'
    check (user_type in ('SuperAdmin', 'Admin', 'Resident')),
  profile_completed boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists uq_users_email on public.users (lower(email));
create index if not exists idx_users_user_type on public.users (user_type);

-- Clean up invitation columns from older schema files. Supabase Auth already
-- tracks invited_at and link expiry, so public.users does not need them.
alter table public.users drop column if exists invite_status;
alter table public.users drop column if exists invite_expires_at;
alter table public.users drop column if exists invite_accepted_at;
alter table public.users drop column if exists invited_by;


-- ----------------------------------------------------------------------------
-- 2. ROOMS
-- ----------------------------------------------------------------------------
create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  wing text not null
    constraint rooms_wing_check check (wing in ('A', 'B', 'C')),
  room_number text not null
    constraint rooms_room_number_check check (room_number ~ '^[0-9]{3}$'),
  bhk text not null default '2 BHK'
    constraint rooms_bhk_check
    check (bhk in ('1 BHK', '2 BHK')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_rooms_wing_room unique (wing, room_number)
);

create index if not exists idx_rooms_wing on public.rooms (wing);
create index if not exists idx_rooms_bhk on public.rooms (bhk);

-- Older schema files had a floor column; the room number already encodes it.
alter table public.rooms drop column if exists floor;

-- Keep the rules correct for databases created from an older schema file.
alter table public.rooms drop constraint if exists rooms_wing_check;
alter table public.rooms add constraint rooms_wing_check check (wing in ('A', 'B', 'C'));

alter table public.rooms drop constraint if exists rooms_room_number_check;
alter table public.rooms add constraint rooms_room_number_check
  check (room_number ~ '^[0-9]{3}$');

alter table public.rooms drop constraint if exists rooms_bhk_check;
alter table public.rooms add constraint rooms_bhk_check
  check (bhk in ('1 BHK', '2 BHK'));

-- ----------------------------------------------------------------------------
-- 3. USER_ROOMS — which room a user selected
-- ----------------------------------------------------------------------------
create table if not exists public.user_rooms (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  room_id uuid not null references public.rooms (id) on delete restrict,
  occupancy_type text not null default 'Owner'
    constraint user_rooms_occupancy_check
    check (occupancy_type in ('Owner', 'Rent')),
  approved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_user_rooms_user unique (user_id)
);

create index if not exists idx_user_rooms_room_id on public.user_rooms (room_id);
create index if not exists idx_user_rooms_approved on public.user_rooms (approved);

-- ----------------------------------------------------------------------------
-- updated_at trigger for every table
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_users_updated_at on public.users;
create trigger trg_users_updated_at
  before update on public.users
  for each row execute function public.set_updated_at();

drop trigger if exists trg_rooms_updated_at on public.rooms;
create trigger trg_rooms_updated_at
  before update on public.rooms
  for each row execute function public.set_updated_at();

drop trigger if exists trg_user_rooms_updated_at on public.user_rooms;
create trigger trg_user_rooms_updated_at
  before update on public.user_rooms
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Trusted role helper (SECURITY DEFINER so RLS cannot recurse)
-- ----------------------------------------------------------------------------
create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.users u
    where u.id = auth.uid()
      and u.user_type = 'SuperAdmin'
      and u.active = true
  );
$$;

revoke all on function public.is_super_admin() from public;
grant execute on function public.is_super_admin() to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- Escalation guards
-- ----------------------------------------------------------------------------
-- A signed-in client may create/update its own profile, but can never choose
-- or change its role or active flag. The service role
-- (provisioning script / trusted API) runs with auth.uid() = null.
create or replace function public.guard_users_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    if tg_op = 'INSERT' then
      new.user_type := 'Resident';
      new.active := true;
    elsif tg_op = 'UPDATE' then
      if new.user_type is distinct from old.user_type then
        raise exception 'user_type cannot be changed by the client.' using errcode = '42501';
      end if;
      if new.active is distinct from old.active then
        raise exception 'active cannot be changed by the client.' using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_users_role on public.users;
create trigger trg_guard_users_role
  before insert or update on public.users
  for each row execute function public.guard_users_role();

-- A resident may choose a room, but may not self-approve it or move the
-- mapping to another user.
create or replace function public.guard_user_rooms_client_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    if tg_op = 'INSERT' then
      new.approved := false;
      new.user_id := auth.uid();
    elsif tg_op = 'UPDATE' then
      if new.approved is distinct from old.approved then
        raise exception 'approved cannot be changed by the client.' using errcode = '42501';
      end if;
      if new.user_id is distinct from old.user_id then
        raise exception 'user_id cannot be changed by the client.' using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_user_rooms_client_write on public.user_rooms;
create trigger trg_guard_user_rooms_client_write
  before insert or update on public.user_rooms
  for each row execute function public.guard_user_rooms_client_write();

-- ----------------------------------------------------------------------------
-- Row Level Security
-- ----------------------------------------------------------------------------
alter table public.users enable row level security;
alter table public.rooms enable row level security;
alter table public.user_rooms enable row level security;

grant usage on schema public to anon, authenticated;

-- users ---------------------------------------------------------------------
grant select, insert, update on public.users to authenticated;

drop policy if exists "Users read own profile" on public.users;
create policy "Users read own profile"
  on public.users for select to authenticated
  using (id = auth.uid() or public.is_super_admin());

drop policy if exists "Users insert own profile" on public.users;
create policy "Users insert own profile"
  on public.users for insert to authenticated
  with check (id = auth.uid());

drop policy if exists "Users update own profile" on public.users;
create policy "Users update own profile"
  on public.users for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- rooms ---------------------------------------------------------------------
-- Readable by everyone (residents need the list before onboarding).
-- Writes happen only through the service role in the Super Admin API.
grant select on public.rooms to anon, authenticated;
revoke insert, update, delete on public.rooms from anon, authenticated;

drop policy if exists "Rooms are readable" on public.rooms;
create policy "Rooms are readable"
  on public.rooms for select to anon, authenticated
  using (true);

-- user_rooms ----------------------------------------------------------------
grant select, insert, update, delete on public.user_rooms to authenticated;

drop policy if exists "Users read own room mapping" on public.user_rooms;
create policy "Users read own room mapping"
  on public.user_rooms for select to authenticated
  using (user_id = auth.uid() or public.is_super_admin());

drop policy if exists "Users insert own room mapping" on public.user_rooms;
create policy "Users insert own room mapping"
  on public.user_rooms for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "Users update own room mapping" on public.user_rooms;
create policy "Users update own room mapping"
  on public.user_rooms for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "Users delete own room mapping" on public.user_rooms;
create policy "Users delete own room mapping"
  on public.user_rooms for delete to authenticated
  using (user_id = auth.uid());

-- service_role bypasses RLS; these grants are explicit for clarity.
grant select, insert, update, delete on public.users to service_role;
grant select, insert, update, delete on public.rooms to service_role;
grant select, insert, update, delete on public.user_rooms to service_role;

-- ============================================================================
-- SEED — room inventory (safe to re-run)
-- ============================================================================
insert into public.rooms (wing, room_number, bhk)
values
  ('A', '001', '1 BHK'), ('A', '101', '2 BHK'), ('A', '102', '2 BHK'),
  ('A', '103', '1 BHK'), ('A', '104', '1 BHK'), ('A', '701', '2 BHK'),
  ('A', '702', '2 BHK'),
  ('B', '001', '1 BHK'), ('B', '101', '2 BHK'), ('B', '102', '2 BHK'),
  ('B', '103', '1 BHK'), ('B', '104', '1 BHK'), ('B', '701', '2 BHK'),
  ('B', '702', '2 BHK'),
  ('C', '001', '1 BHK'), ('C', '101', '2 BHK'), ('C', '102', '2 BHK'),
  ('C', '103', '1 BHK'), ('C', '104', '1 BHK'), ('C', '701', '2 BHK'),
  ('C', '702', '2 BHK')
on conflict (wing, room_number) do update
  set bhk = excluded.bhk,
      updated_at = now();

-- Verification queries:
-- select wing, count(*) from public.rooms group by wing order by wing;
-- select email, name, user_type, active from public.users;
-- select u.email, r.wing || '-' || r.room_number as flat, ur.occupancy_type, ur.approved
--   from public.user_rooms ur
--   join public.users u on u.id = ur.user_id
--   join public.rooms r on r.id = ur.room_id;
