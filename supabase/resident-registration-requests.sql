-- ============================================================================
-- Migration: Resident Registration Requests & Admin Approval Workflow
-- ============================================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.resident_registration_requests (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null,
  phone text not null,
  room_id uuid not null references public.rooms (id) on delete restrict,
  occupancy_type text not null default 'Owner'
    constraint resident_reg_occupancy_check check (occupancy_type in ('Owner', 'Rent')),
  status text not null default 'Pending'
    constraint resident_reg_status_check check (status in ('Pending', 'Approved', 'Rejected')),
  rejection_reason text,
  reviewed_by uuid references public.users (user_id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_resident_reg_status
  on public.resident_registration_requests (status, created_at desc);

drop index if exists public.uq_resident_reg_pending_email;

create unique index if not exists uq_resident_reg_pending_email_room
  on public.resident_registration_requests (lower(email), room_id)
  where status = 'Pending';

drop trigger if exists trg_resident_reg_updated_at on public.resident_registration_requests;
create trigger trg_resident_reg_updated_at
  before update on public.resident_registration_requests
  for each row execute function public.set_updated_at();

alter table public.resident_registration_requests enable row level security;
revoke all on public.resident_registration_requests from anon, authenticated;

-- Refresh PostgREST schema cache
notify pgrst, 'reload schema';
