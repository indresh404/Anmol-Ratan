-- ============================================================================
-- Anmol Ratan — Supabase schema (fresh install)
--
-- Run this entire file once in a new Supabase project (SQL Editor).
-- Existing installations should run supabase/super-admin-migration.sql after
-- their existing schema to add the Super Admin billing tables and room fees.
--
-- Tables:
--   public.users            resident / admin / Super Admin profiles + role
--   public.rooms            room inventory (wing A/B/C, 3-digit room, 1/2 BHK)
--   public.user_rooms       resident room choice + admin approval flag
--   public.invitations      Super Admin invitations bound to auth user id
--   public.auth_audit_logs  invitation / auth / MFA / role-change audit trail
--   public.super_admin_settings singleton society, maintenance and penalty settings
--   public.maintenance_payments monthly room payment ledger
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
grant select (id, wing, room_number, bhk, created_at, updated_at)
  on public.rooms to anon, authenticated;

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

-- Super Admin settings and monthly maintenance ledger. The matching
-- supabase/super-admin-migration.sql can also be run on an existing install.
alter table public.rooms
  add column if not exists monthly_fee_paise bigint not null default 0
  check (monthly_fee_paise >= 0);

revoke select on public.rooms from anon, authenticated;
grant select (id, wing, room_number, bhk, created_at, updated_at)
  on public.rooms to anon, authenticated;

create table if not exists public.super_admin_settings (
  id smallint primary key default 1 check (id = 1),
  society jsonb not null default '{}'::jsonb,
  maintenance_rules jsonb not null default '[]'::jsonb,
  interest_rules jsonb not null default '[]'::jsonb,
  late_penalty jsonb not null default '{"enabled":false,"dueDay":15,"amountPaise":0}'::jsonb,
  updated_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.super_admin_settings (id)
values (1)
on conflict (id) do nothing;

create table if not exists public.maintenance_payments (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete restrict,
  resident_user_id uuid references public.users (id) on delete set null,
  billing_year smallint not null check (billing_year between 2000 and 2200),
  billing_month smallint not null check (billing_month between 1 and 12),
  due_date date not null,
  maintenance_amount_paise bigint not null check (maintenance_amount_paise >= 0),
  late_penalty_paise bigint not null default 0 check (late_penalty_paise >= 0),
  paid_amount_paise bigint not null default 0 check (paid_amount_paise >= 0),
  status text not null default 'UNPAID'
    check (status in ('UNPAID', 'PAID')),
  paid_at timestamptz,
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_maintenance_payments_period unique (room_id, billing_year, billing_month)
);

create index if not exists idx_maintenance_payments_year_status
  on public.maintenance_payments (billing_year, status);
create index if not exists idx_maintenance_payments_room
  on public.maintenance_payments (room_id, billing_year, billing_month);

drop trigger if exists trg_super_admin_settings_updated_at on public.super_admin_settings;
create trigger trg_super_admin_settings_updated_at
  before update on public.super_admin_settings
  for each row execute function public.set_updated_at();

drop trigger if exists trg_maintenance_payments_updated_at on public.maintenance_payments;
create trigger trg_maintenance_payments_updated_at
  before update on public.maintenance_payments
  for each row execute function public.set_updated_at();

alter table public.super_admin_settings enable row level security;
alter table public.maintenance_payments enable row level security;
revoke all on public.super_admin_settings from anon, authenticated;
revoke all on public.maintenance_payments from anon, authenticated;
grant select, insert, update, delete on public.super_admin_settings to service_role;
grant select, insert, update, delete on public.maintenance_payments to service_role;

create or replace function public.delete_room_and_assignments(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.rooms where id = p_room_id) then
    raise exception 'Room not found.' using errcode = 'P0002';
  end if;

  if exists (select 1 from public.maintenance_payments where room_id = p_room_id) then
    raise exception 'Room has payment history.' using errcode = '23503';
  end if;

  delete from public.user_rooms where room_id = p_room_id;
  delete from public.rooms where id = p_room_id;
end;
$$;

revoke all on function public.delete_room_and_assignments(uuid) from public, anon, authenticated;
grant execute on function public.delete_room_and_assignments(uuid) to service_role;
