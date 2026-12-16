-- Run in Supabase SQL Editor after the existing supabase/schema.sql.
-- Adds only settings and monthly payment tables; residents, wings, rooms,
-- and room assignments continue to use users, rooms, and user_rooms.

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
