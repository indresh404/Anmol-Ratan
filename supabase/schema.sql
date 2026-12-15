-- ============================================================================
-- Anmol Ratan — Supabase schema (fresh install)
--
-- Run this entire file once in a new Supabase project (SQL Editor).
-- There is no other migration file. This file always contains the complete,
-- clean CREATE TABLE setup for the app.
--
-- Tables:
--   public.users            resident / admin / Super Admin profiles + role
--   public.rooms            room inventory (wing A/B/C, 3-digit room, 1/2 BHK)
--   public.user_rooms       resident room choice + admin approval flag
--   public.invitations      Super Admin invitations bound to auth user id
--   public.auth_audit_logs  invitation / auth / MFA / role-change audit trail
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. USERS
-- ----------------------------------------------------------------------------
create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  name text not null default '',
  phone text not null default '',
  user_type text not null default 'Resident'
    constraint users_user_type_check
    check (user_type in ('SuperAdmin', 'Admin', 'Resident')),
  profile_completed boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index uq_users_email on public.users (lower(email));
create index idx_users_user_type on public.users (user_type);
create index idx_users_super_admin_active
  on public.users (id)
  where user_type = 'SuperAdmin' and active = true;

-- ----------------------------------------------------------------------------
-- 2. ROOMS
-- ----------------------------------------------------------------------------
create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  wing text not null
    constraint rooms_wing_check check (wing in ('A', 'B', 'C')),
  room_number text not null
    constraint rooms_room_number_check check (room_number ~ '^[0-9]{3}$'),
  bhk text not null default '2 BHK'
    constraint rooms_bhk_check check (bhk in ('1 BHK', '2 BHK')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_rooms_wing_room unique (wing, room_number)
);

create index idx_rooms_wing on public.rooms (wing);
create index idx_rooms_bhk on public.rooms (bhk);

-- ----------------------------------------------------------------------------
-- 3. USER_ROOMS — resident <-> room mapping and approval state
-- ----------------------------------------------------------------------------
create table public.user_rooms (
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

create index idx_user_rooms_room_id on public.user_rooms (room_id);
create index idx_user_rooms_approved on public.user_rooms (approved);

-- ----------------------------------------------------------------------------
-- 4. INVITATIONS — explicit Super Admin authorization
-- ----------------------------------------------------------------------------
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  user_id uuid references auth.users (id) on delete set null,
  status text not null default 'PENDING'
    constraint invitations_status_check
    check (status in ('PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '72 hours'),
  accepted_at timestamptz,
  revoked_at timestamptz,
  updated_at timestamptz not null default now()
);

create index idx_invitations_email on public.invitations (lower(email));
create index idx_invitations_user_id on public.invitations (user_id);
create index idx_invitations_status on public.invitations (status);
create index idx_invitations_expires_at on public.invitations (expires_at);
create unique index uq_invitations_pending_email
  on public.invitations (lower(email))
  where status = 'PENDING';

-- ----------------------------------------------------------------------------
-- 5. AUTH_AUDIT_LOGS — invitation / auth / MFA / role-change audit trail
-- ----------------------------------------------------------------------------
create table public.auth_audit_logs (
  id bigint generated always as identity primary key,
  event_type text not null,
  actor_id uuid,
  actor_email text,
  target_user_id uuid,
  target_email text,
  invitation_id uuid references public.invitations (id) on delete set null,
  ip text,
  user_agent text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index idx_auth_audit_logs_event_type on public.auth_audit_logs (event_type);
create index idx_auth_audit_logs_created_at on public.auth_audit_logs (created_at desc);
create index idx_auth_audit_logs_target_user on public.auth_audit_logs (target_user_id);
create index idx_auth_audit_logs_target_email
  on public.auth_audit_logs (lower(target_email));

-- ----------------------------------------------------------------------------
-- updated_at trigger function
-- ----------------------------------------------------------------------------
create function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_users_updated_at
  before update on public.users
  for each row execute function public.set_updated_at();

create trigger trg_rooms_updated_at
  before update on public.rooms
  for each row execute function public.set_updated_at();

create trigger trg_user_rooms_updated_at
  before update on public.user_rooms
  for each row execute function public.set_updated_at();

create trigger trg_invitations_updated_at
  before update on public.invitations
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Trusted role helper
-- ----------------------------------------------------------------------------
create function public.is_super_admin()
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
-- Sync every new Supabase Auth user into public.users
-- Fires when a user is created by app signup, an invitation, the Auth
-- dashboard, or any admin API. Defaults to an active Resident account; Super
-- Admin provisioning then promotes the row to inactive SuperAdmin explicitly.
-- ----------------------------------------------------------------------------
create function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (
    id,
    email,
    name,
    phone,
    user_type,
    profile_completed,
    active
  )
  values (
    new.id,
    lower(coalesce(new.email, '')),
    coalesce(
      nullif(new.raw_user_meta_data->>'full_name', ''),
      nullif(new.raw_user_meta_data->>'name', ''),
      ''
    ),
    coalesce(new.phone, ''),
    'Resident',
    false,
    true
  )
  on conflict do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_auth_user() from public;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- ----------------------------------------------------------------------------
-- Escalation guards
-- ----------------------------------------------------------------------------
create function public.guard_users_role()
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

create trigger trg_guard_users_role
  before insert or update on public.users
  for each row execute function public.guard_users_role();

create function public.guard_user_rooms_client_write()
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
      if new.user_id is distinct from old.user_id then
        raise exception 'user_id cannot be changed by the client.' using errcode = '42501';
      end if;
      new.approved := false;
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_guard_user_rooms_client_write
  before insert or update on public.user_rooms
  for each row execute function public.guard_user_rooms_client_write();

-- ----------------------------------------------------------------------------
-- Row Level Security
-- ----------------------------------------------------------------------------
alter table public.users enable row level security;
alter table public.rooms enable row level security;
alter table public.user_rooms enable row level security;
alter table public.invitations enable row level security;
alter table public.auth_audit_logs enable row level security;

grant usage on schema public to anon, authenticated;

-- users
grant select, insert, update on public.users to authenticated;

create policy "Users read own profile"
  on public.users for select to authenticated
  using (id = auth.uid() or public.is_super_admin());

create policy "Users insert own profile"
  on public.users for insert to authenticated
  with check (id = auth.uid());

create policy "Users update own profile"
  on public.users for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- rooms (readable by everyone; writes only through service role)
grant select on public.rooms to anon, authenticated;

create policy "Rooms are readable"
  on public.rooms for select to anon, authenticated
  using (true);

-- user_rooms
grant select, insert, update, delete on public.user_rooms to authenticated;

create policy "Users read own room mapping"
  on public.user_rooms for select to authenticated
  using (user_id = auth.uid() or public.is_super_admin());

create policy "Users insert own room mapping"
  on public.user_rooms for insert to authenticated
  with check (user_id = auth.uid());

create policy "Users update own room mapping"
  on public.user_rooms for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "Users delete own room mapping"
  on public.user_rooms for delete to authenticated
  using (user_id = auth.uid());

-- invitations (service role writes; active Super Admins read)
revoke all on public.invitations from anon, authenticated;
grant select on public.invitations to authenticated;

create policy "Super admins read invitations"
  on public.invitations for select to authenticated
  using (public.is_super_admin());

-- auth_audit_logs (service role writes; active Super Admins read)
revoke all on public.auth_audit_logs from anon, authenticated;
grant select on public.auth_audit_logs to authenticated;

create policy "Super admins read auth audit logs"
  on public.auth_audit_logs for select to authenticated
  using (public.is_super_admin());

-- service_role full access
grant select, insert, update, delete on public.users to service_role;
grant select, insert, update, delete on public.rooms to service_role;
grant select, insert, update, delete on public.user_rooms to service_role;
grant select, insert, update, delete on public.invitations to service_role;
grant select, insert, update, delete on public.auth_audit_logs to service_role;
grant usage, select on all sequences in schema public to service_role;

-- ============================================================================
-- SEED — room inventory (wings A/B/C, 3-digit room numbers, 1/2 BHK only)
-- ============================================================================
insert into public.rooms (wing, room_number, bhk) values
  ('A', '001', '1 BHK'),
  ('A', '101', '2 BHK'),
  ('A', '102', '2 BHK'),
  ('A', '103', '1 BHK'),
  ('A', '104', '1 BHK'),
  ('A', '701', '2 BHK'),
  ('A', '702', '2 BHK'),
  ('B', '001', '1 BHK'),
  ('B', '101', '2 BHK'),
  ('B', '102', '2 BHK'),
  ('B', '103', '1 BHK'),
  ('B', '104', '1 BHK'),
  ('B', '701', '2 BHK'),
  ('B', '702', '2 BHK'),
  ('C', '001', '1 BHK'),
  ('C', '101', '2 BHK'),
  ('C', '102', '2 BHK'),
  ('C', '103', '1 BHK'),
  ('C', '104', '1 BHK'),
  ('C', '701', '2 BHK'),
  ('C', '702', '2 BHK');
