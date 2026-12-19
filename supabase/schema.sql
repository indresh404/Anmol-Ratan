-- ============================================================================
-- Anmol Ratan Building Maintenance Management System
-- Complete fresh-install Supabase / PostgreSQL schema (single file)
--
-- Main business tables (8 — PAYMENT_ALLOCATIONS intentionally deferred):
--   1. public.users
--   2. public.resident_details
--   3. public.flats
--   4. public.flat_assignments
--   5. public.maintenance_charges
--   6. public.maintenance_bills
--   7. public.bill_items
--   8. public.payments
--
-- Supporting tables:
--   9. public.complaints
--  10. public.complaint_upvotes
--  11. public.auth_audit_logs (admin action / authentication audit trail)
--  12. public.admin_credentials
--  13. public.posts
--  14. public.post_votes
--  15. public.expenses
--  16. public.announcements
--  17. public.resident_registration_requests
--  18. public.society_documents
--
-- Run this entire file once in a fresh Supabase project's SQL Editor.
-- It contains complete CREATE definitions only and no legacy migration/patch blocks.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- Shared updated_at trigger helper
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

-- ============================================================================
-- 1. USERS
-- ============================================================================
create table public.users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '',
  email text not null,
  phone text,
  type text not null default 'resident'
    constraint users_type_check check (type in ('super_admin', 'admin', 'resident')),
  status text not null default 'active'
    constraint users_status_check check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint users_email_not_blank check (length(btrim(email)) > 0),
  constraint users_email_unique unique (email),
  constraint users_phone_unique unique (phone)
);

create index idx_users_type_status on public.users (type, status);
create index idx_users_email_lower on public.users (lower(email));

create trigger trg_users_updated_at
  before update on public.users
  for each row execute function public.set_updated_at();

-- Trigger guard: role / status changes are server-side only. Browser clients
-- have no write grants on public.users at all, and this is a second defence.
create function public.guard_users_client_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    if tg_op = 'INSERT' then
      new.type := 'resident';
      new.status := 'active';
    elsif tg_op = 'UPDATE' then
      if new.type is distinct from old.type then
        raise exception 'User role cannot be changed by a client.' using errcode = '42501';
      end if;
      if new.status is distinct from old.status then
        raise exception 'User status cannot be changed by a client.' using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_guard_users_client_write
  before insert or update on public.users
  for each row execute function public.guard_users_client_write();

-- Keep public.users in sync with every Supabase Auth user (invited/add via
-- dashboard, Google sign-up, admin API or provisioning script).
create function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (user_id, email, name, phone, type, status)
  values (
    new.id,
    lower(coalesce(new.email, '')),
    coalesce(
      nullif(new.raw_user_meta_data->>'full_name', ''),
      nullif(new.raw_user_meta_data->>'name', ''),
      ''
    ),
    nullif(btrim(coalesce(new.phone, '')), ''),
    'resident',
    'active'
  )
  on conflict (user_id) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_auth_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- Backfill existing Auth users on first install.
insert into public.users (user_id, email, name, phone, type, status)
select
  u.id,
  lower(u.email),
  coalesce(
    nullif(u.raw_user_meta_data->>'full_name', ''),
    nullif(u.raw_user_meta_data->>'name', ''),
    ''
  ),
  nullif(btrim(coalesce(u.phone, '')), ''),
  'resident',
  'active'
from auth.users u
where u.email is not null
on conflict (user_id) do nothing;

-- ============================================================================
-- 2. RESIDENT_DETAILS
-- ============================================================================
create table public.resident_details (
  resident_id uuid primary key references public.users (user_id) on delete cascade,
  occupancy_type text not null default 'Owner'
    constraint resident_details_occupancy_check
    check (occupancy_type in ('Owner', 'Tenant')),
  two_wheeler_count integer not null default 0
    constraint resident_details_two_wheeler_check check (two_wheeler_count >= 0),
  four_wheeler_count integer not null default 0
    constraint resident_details_four_wheeler_check check (four_wheeler_count >= 0),
  registration_status text not null default 'Pending'
    constraint resident_details_reg_status_check
    check (registration_status in ('Pending', 'Approved', 'Rejected')),
  rejection_reason text,
  reviewed_by uuid references public.users (user_id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_resident_details_reg_status
  on public.resident_details (registration_status);

create trigger trg_resident_details_updated_at
  before update on public.resident_details
  for each row execute function public.set_updated_at();

create function public.guard_resident_details_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.users
    where user_id = new.resident_id and type = 'resident'
  ) then
    raise exception 'Resident details can only belong to a resident user.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger trg_guard_resident_details_role
  before insert or update on public.resident_details
  for each row execute function public.guard_resident_details_role();

-- ============================================================================
-- 3. FLATS
-- ============================================================================
create table public.flats (
  flat_id bigint generated always as identity primary key,
  wing text not null,
  room_no text not null,
  bhk integer not null
    constraint flats_bhk_check check (bhk between 1 and 5),
  created_at timestamptz not null default now(),
  constraint flats_wing_not_blank check (length(btrim(wing)) > 0),
  constraint flats_room_no_not_blank check (length(btrim(room_no)) > 0),
  constraint flats_wing_room_unique unique (wing, room_no)
);

create index idx_flats_wing on public.flats (wing, room_no);

-- ============================================================================
-- 4. FLAT_ASSIGNMENTS
-- ============================================================================
create table public.flat_assignments (
  assignment_id bigint generated always as identity primary key,
  resident_id uuid not null references public.resident_details (resident_id) on delete restrict,
  flat_id bigint not null references public.flats (flat_id) on delete restrict,
  approval_status text not null default 'Pending'
    constraint flat_assignments_status_check
    check (approval_status in ('Pending', 'Approved', 'Rejected')),
  approved_by uuid references public.users (user_id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  constraint flat_assignments_approved_fields_check check (
    approval_status <> 'Approved'
    or (approved_by is not null and approved_at is not null)
  ),
  constraint flat_assignments_pending_rejected_fields_check check (
    approval_status = 'Approved'
    or (approved_by is null and approved_at is null)
  )
);

create index idx_flat_assignments_resident on public.flat_assignments (resident_id, approval_status);
create index idx_flat_assignments_flat on public.flat_assignments (flat_id, approval_status);

-- One active approved assignment and one open pending request per resident.
create unique index uq_flat_assignments_active_resident
  on public.flat_assignments (resident_id)
  where approval_status = 'Approved' and ended_at is null;

create unique index uq_flat_assignments_pending_resident
  on public.flat_assignments (resident_id)
  where approval_status = 'Pending' and ended_at is null;

-- Validate approval authority, resident eligibility and occupancy conflicts.
-- Occupancy policy: at most one active Owner and one active Tenant per flat.
create function public.validate_flat_assignment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_occupancy text;
  v_conflicts integer;
begin
  if tg_op = 'UPDATE' and old.approval_status = 'Approved' and new.approval_status <> 'Approved' then
    raise exception 'An approved flat assignment cannot be reopened.' using errcode = '23514';
  end if;

  -- Ending an active approved assignment (resident moves out) is allowed and
  -- preserves the historical approval. Its identity/approval fields stay fixed.
  if tg_op = 'UPDATE'
     and old.approval_status = 'Approved'
     and old.ended_at is null
     and new.approval_status = 'Approved'
     and new.ended_at is not null then
    if new.resident_id <> old.resident_id
       or new.flat_id <> old.flat_id
       or new.approved_by is distinct from old.approved_by
       or new.approved_at is distinct from old.approved_at then
      raise exception 'Only ended_at can change when ending an approved assignment.' using errcode = '23514';
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' and old.approval_status = 'Approved' and old.ended_at is not null then
    raise exception 'An ended flat assignment is historical and cannot be modified.' using errcode = '23514';
  end if;

  if new.approval_status = 'Pending' or new.approval_status = 'Rejected' then
    new.approved_by := null;
    new.approved_at := null;
    return new;
  end if;

  if new.approval_status = 'Approved' then
    if new.approved_by is null then
      raise exception 'approved_by is required when approving an assignment.' using errcode = '23502';
    end if;

    if not exists (
      select 1 from public.users
      where user_id = new.approved_by
        and type in ('admin', 'super_admin')
        and status = 'active'
    ) then
      raise exception 'approved_by must identify an active authorized admin.' using errcode = '42501';
    end if;

    if not exists (
      select 1 from public.users
      where user_id = new.resident_id
        and type = 'resident'
        and status = 'active'
    ) then
      raise exception 'Only an active resident can receive an approved flat assignment.' using errcode = '23514';
    end if;

    if new.ended_at is not null then
      raise exception 'An approved assignment cannot have ended_at at approval time.' using errcode = '23514';
    end if;

    select occupancy_type into v_occupancy
    from public.resident_details
    where resident_id = new.resident_id;

    if v_occupancy is null then
      raise exception 'Resident details are required before approving a flat assignment.' using errcode = '23514';
    end if;

    select count(*) into v_conflicts
    from public.flat_assignments fa
    join public.resident_details rd on rd.resident_id = fa.resident_id
    where fa.flat_id = new.flat_id
      and fa.assignment_id <> new.assignment_id
      and fa.approval_status = 'Approved'
      and fa.ended_at is null
      and rd.occupancy_type = v_occupancy;

    if v_conflicts > 0 then
      raise exception 'This flat already has an active % assignment.', v_occupancy using errcode = '23505';
    end if;

    if new.approved_at is null then
      new.approved_at := now();
    end if;
  end if;

  return new;
end;
$$;

create trigger trg_validate_flat_assignment
  before insert or update on public.flat_assignments
  for each row execute function public.validate_flat_assignment();

-- ============================================================================
-- 5. MAINTENANCE_CHARGES
-- ============================================================================
create table public.maintenance_charges (
  charge_id bigint generated always as identity primary key,
  charge_name text not null,
  charge_type text not null
    constraint maintenance_charges_type_check
    check (charge_type in ('Common', 'Dependent')),
  calculation_type text not null
    constraint maintenance_charges_calc_check
    check (calculation_type in ('Fixed_Per_Flat', 'Per_BHK', 'Per_Vehicle')),
  rate numeric(10, 2) not null
    constraint maintenance_charges_rate_check check (rate >= 0),
  is_active boolean not null default true,
  effective_from date not null default current_date,
  effective_until date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint maintenance_charges_name_not_blank check (length(btrim(charge_name)) > 0),
  constraint maintenance_charges_period_check
    check (effective_until is null or effective_until >= effective_from)
);

create index idx_maintenance_charges_active_period
  on public.maintenance_charges (is_active, effective_from, effective_until);
create unique index uq_maintenance_charges_name_from
  on public.maintenance_charges (lower(charge_name), effective_from);

create trigger trg_maintenance_charges_updated_at
  before update on public.maintenance_charges
  for each row execute function public.set_updated_at();

-- Rates are immutable once inserted: create a new effective record instead.
-- Also reject overlapping effective periods for the same charge name.
create function public.validate_maintenance_charge()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    if new.rate is distinct from old.rate then
      raise exception 'Charge rates are historical. Create a new effective charge record instead of editing the rate.'
        using errcode = '23514';
    end if;
  end if;

  if exists (
    select 1
    from public.maintenance_charges mc
    where mc.charge_id <> coalesce(new.charge_id, 0)
      and lower(mc.charge_name) = lower(new.charge_name)
      and daterange(mc.effective_from, mc.effective_until, '[]')
          && daterange(new.effective_from, new.effective_until, '[]')
  ) then
    raise exception 'Effective dates overlap another record for this charge name.' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger trg_validate_maintenance_charge
  before insert or update on public.maintenance_charges
  for each row execute function public.validate_maintenance_charge();

-- ============================================================================
-- 6. MAINTENANCE_BILLS
-- ============================================================================
create table public.maintenance_bills (
  bill_id bigint generated always as identity primary key,
  flat_id bigint not null references public.flats (flat_id) on delete restrict,
  assignment_id bigint not null references public.flat_assignments (assignment_id) on delete restrict,
  billing_month integer not null
    constraint maintenance_bills_month_check check (billing_month between 1 and 12),
  billing_year integer not null
    constraint maintenance_bills_year_check check (billing_year between 2000 and 2200),
  base_amount numeric(10, 2) not null
    constraint maintenance_bills_base_check check (base_amount >= 0),
  late_fee numeric(10, 2) not null default 0
    constraint maintenance_bills_late_fee_check check (late_fee >= 0),
  total_amount numeric(10, 2) not null
    constraint maintenance_bills_total_check check (total_amount = base_amount + late_fee),
  due_date date not null,
  status text not null default 'Pending'
    constraint maintenance_bills_status_check
    check (status in ('Pending', 'Paid', 'Overdue')),
  generated_at timestamptz not null default now(),
  constraint maintenance_bills_period_unique unique (flat_id, billing_month, billing_year)
);

create index idx_maintenance_bills_period
  on public.maintenance_bills (billing_year, billing_month, status);
create index idx_maintenance_bills_assignment
  on public.maintenance_bills (assignment_id);
create index idx_maintenance_bills_resident_lookup
  on public.maintenance_bills (flat_id, status, due_date);

-- The assignment used for a bill must belong to the same flat and be approved.
create function public.validate_maintenance_bill()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.flat_assignments
    where assignment_id = new.assignment_id
      and flat_id = new.flat_id
      and approval_status = 'Approved'
  ) then
    raise exception 'Bill assignment must be an approved assignment for the same flat.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger trg_validate_maintenance_bill
  before insert or update on public.maintenance_bills
  for each row execute function public.validate_maintenance_bill();

-- ============================================================================
-- 7. BILL_ITEMS
-- ============================================================================
create table public.bill_items (
  item_id bigint generated always as identity primary key,
  bill_id bigint not null references public.maintenance_bills (bill_id) on delete cascade,
  charge_id bigint not null references public.maintenance_charges (charge_id) on delete restrict,
  charge_name text not null,
  quantity numeric(10, 2) not null
    constraint bill_items_quantity_check check (quantity >= 0),
  rate numeric(10, 2) not null
    constraint bill_items_rate_check check (rate >= 0),
  amount numeric(10, 2) not null
    constraint bill_items_amount_check check (amount = round(quantity * rate, 2))
);

create index idx_bill_items_bill on public.bill_items (bill_id);
create index idx_bill_items_charge on public.bill_items (charge_id);

-- ============================================================================
-- 8. PAYMENTS
--    bill_id is a minimal link for the current one-bill-per-payment workflow,
--    replacing payment_allocations until combined multi-bill payments are added.
-- ============================================================================
create table public.payments (
  payment_id bigint generated always as identity primary key,
  resident_id uuid not null references public.resident_details (resident_id) on delete restrict,
  bill_id bigint not null references public.maintenance_bills (bill_id) on delete restrict,
  amount numeric(10, 2) not null
    constraint payments_amount_check check (amount > 0),
  payment_method text not null
    constraint payments_method_check check (payment_method in ('UPI', 'Bank Transfer', 'Cash')),
  transaction_id text,
  payment_proof text,
  payment_proof_uploaded_at timestamptz,
  payment_date date not null default current_date,
  status text not null default 'Pending'
    constraint payments_status_check check (status in ('Pending', 'Approved', 'Rejected')),
  verified_by uuid references public.users (user_id) on delete set null,
  verified_at timestamptz,
  rejection_reason text,
  submitted_at timestamptz not null default now(),
  constraint payments_rejection_reason_check check (
    status <> 'Rejected'
    or (rejection_reason is not null and length(btrim(rejection_reason)) > 0)
  ),
  constraint payments_pending_review_fields_check check (
    status <> 'Pending'
    or (verified_by is null and verified_at is null and rejection_reason is null)
  ),
  constraint payments_reviewed_fields_check check (
    status = 'Pending'
    or (verified_by is not null and verified_at is not null)
  )
);

create index idx_payments_resident on public.payments (resident_id, status);
create index idx_payments_bill on public.payments (bill_id, status);
create index idx_payments_status_submitted on public.payments (status, submitted_at desc);

-- Only one open (Pending) payment per bill at a time.
create unique index uq_payments_pending_bill
  on public.payments (bill_id)
  where status = 'Pending';

-- Validate submission ownership, overpayment, duplicate pending and immutability.
create function public.validate_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bill record;
  v_approved_total numeric(10, 2);
  v_paid_total numeric(10, 2);
begin
  if tg_op = 'INSERT' then
    if new.status <> 'Pending' then
      raise exception 'A new payment must start as Pending.' using errcode = '23514';
    end if;
    new.verified_by := null;
    new.verified_at := null;
    new.rejection_reason := null;

    select b.bill_id, b.total_amount, b.status as bill_status,
           fa.resident_id, fa.approval_status
      into v_bill
    from public.maintenance_bills b
    join public.flat_assignments fa on fa.assignment_id = b.assignment_id
    where b.bill_id = new.bill_id;

    if v_bill is null then
      raise exception 'Bill not found.' using errcode = '23503';
    end if;
    if v_bill.resident_id <> new.resident_id or v_bill.approval_status <> 'Approved' then
      raise exception 'You can only submit payment for your own approved bill.' using errcode = '42501';
    end if;
    if v_bill.bill_status = 'Paid' then
      raise exception 'This bill is already fully paid.' using errcode = '23514';
    end if;

    select coalesce(sum(amount), 0) into v_approved_total
    from public.payments
    where bill_id = new.bill_id and status = 'Approved';

    if new.amount > (v_bill.total_amount - v_approved_total) then
      raise exception 'Payment amount exceeds the outstanding bill amount.' using errcode = '23514';
    end if;

    if exists (
      select 1 from public.payments
      where bill_id = new.bill_id and status = 'Pending'
    ) then
      raise exception 'This bill already has a pending payment submission.' using errcode = '23505';
    end if;

    return new;
  end if;

  -- UPDATE
  if old.status <> 'Pending' then
    raise exception 'A reviewed payment cannot be modified.' using errcode = '23514';
  end if;

  if new.resident_id <> old.resident_id
     or new.bill_id <> old.bill_id
     or new.amount <> old.amount
     or new.payment_method <> old.payment_method
     or new.transaction_id is distinct from old.transaction_id
     or new.payment_proof is distinct from old.payment_proof
     or new.payment_proof_uploaded_at is distinct from old.payment_proof_uploaded_at
     or new.payment_date <> old.payment_date
     or new.submitted_at <> old.submitted_at then
    raise exception 'Submitted payment details are immutable; only review status can change.'
      using errcode = '23514';
  end if;

  if new.status not in ('Approved', 'Rejected') then
    raise exception 'A pending payment can only be Approved or Rejected.' using errcode = '23514';
  end if;

  if new.verified_by is null or not exists (
    select 1 from public.users
    where user_id = new.verified_by
      and type in ('admin', 'super_admin')
      and status = 'active'
  ) then
    raise exception 'verified_by must identify an active authorized admin.' using errcode = '42501';
  end if;

  if new.verified_at is null then
    new.verified_at := now();
  end if;

  if new.status = 'Approved' then
    new.rejection_reason := null;
  else
    if new.rejection_reason is null or length(btrim(new.rejection_reason)) = 0 then
      raise exception 'A rejection reason is required.' using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

create trigger trg_validate_payment
  before insert or update on public.payments
  for each row execute function public.validate_payment();

-- When an approved payment fully covers a bill, mark that bill Paid.
create function public.sync_bill_status_after_payment_review()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total numeric(10, 2);
  v_paid numeric(10, 2);
begin
  if new.status = 'Approved' then
    select total_amount into v_total from public.maintenance_bills where bill_id = new.bill_id;
    select coalesce(sum(amount), 0) into v_paid
    from public.payments
    where bill_id = new.bill_id and status = 'Approved';

    if v_paid >= v_total then
      update public.maintenance_bills
      set status = 'Paid'
      where bill_id = new.bill_id and status <> 'Paid';
    end if;
  end if;

  return new;
end;
$$;

create trigger trg_sync_bill_status_after_payment_review
  after update on public.payments
  for each row execute function public.sync_bill_status_after_payment_review();

-- ============================================================================
-- SUPPORTING TABLES: RESIDENT COMPLAINTS
-- ============================================================================
create table public.complaints (
  complaint_id bigint generated always as identity primary key,
  resident_id uuid not null references public.users (user_id) on delete cascade,
  flat_id bigint references public.flats (flat_id) on delete set null,
  subject text not null
    constraint complaints_subject_check check (length(btrim(subject)) between 3 and 140),
  description text not null
    constraint complaints_description_check check (length(btrim(description)) between 5 and 2000),
  status text not null default 'Open'
    constraint complaints_status_check check (status in ('Open', 'In Progress', 'Resolved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_complaints_created_at on public.complaints (created_at desc);
create index idx_complaints_resident on public.complaints (resident_id);

create trigger trg_complaints_updated_at
  before update on public.complaints
  for each row execute function public.set_updated_at();

create table public.complaint_upvotes (
  complaint_id bigint not null references public.complaints (complaint_id) on delete cascade,
  resident_id uuid not null references public.users (user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (complaint_id, resident_id)
);

create index idx_complaint_upvotes_resident on public.complaint_upvotes (resident_id);

-- ============================================================================
-- SUPPORTING TABLE: AUTH_AUDIT_LOGS
-- ============================================================================
create table public.auth_audit_logs (
  id bigint generated always as identity primary key,
  event_type text not null,
  actor_id uuid,
  actor_name text,
  actor_email text,
  target_user_id uuid,
  target_name text,
  target_email text,
  ip text,
  user_agent text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- SUPPORTING TABLE: ADMIN_CREDENTIALS (Generated Admin ID & Access Key)
-- ============================================================================
create table public.admin_credentials (
  id bigint generated always as identity primary key,
  user_id uuid not null unique references public.users (user_id) on delete cascade,
  admin_code text not null unique,
  access_key_hash text not null,
  is_active boolean not null default true,
  created_by uuid references public.users (user_id) on delete set null,
  created_at timestamptz not null default now()
);

create index idx_admin_credentials_code on public.admin_credentials (admin_code);

create index idx_auth_audit_logs_event_type on public.auth_audit_logs (event_type);
create index idx_auth_audit_logs_created_at on public.auth_audit_logs (created_at desc);
create index idx_auth_audit_logs_target_user on public.auth_audit_logs (target_user_id);
create index idx_auth_audit_logs_target_email on public.auth_audit_logs (lower(target_email));

-- ============================================================================
-- DEFAULT MAINTENANCE CHARGE CATEGORIES (example configuration)
-- ============================================================================
insert into public.maintenance_charges
  (charge_name, charge_type, calculation_type, rate, is_active, effective_from)
values
  ('Repair Fund', 'Common', 'Fixed_Per_Flat', 390.00, true, current_date),
  ('Sinking Fund', 'Common', 'Fixed_Per_Flat', 130.00, true, current_date),
  ('Cultural Fund', 'Common', 'Fixed_Per_Flat', 100.00, true, current_date),
  ('Maintenance Charges', 'Common', 'Fixed_Per_Flat', 1060.00, true, current_date),
  ('Parking Charges', 'Common', 'Fixed_Per_Flat', 0.00, true, current_date),
  ('Insurance Charges', 'Common', 'Fixed_Per_Flat', 0.00, true, current_date),
  ('Non Occupancy Charges', 'Common', 'Fixed_Per_Flat', 0.00, true, current_date),
  ('Water Charges', 'Common', 'Fixed_Per_Flat', 120.00, true, current_date),
  ('Other Charges', 'Common', 'Fixed_Per_Flat', 0.00, true, current_date);

-- ============================================================================
-- TRANSACTIONAL BUSINESS FUNCTIONS
-- ============================================================================

-- Generate monthly bills for every eligible approved assignment.
-- Idempotent per flat/month/year (unique constraint + NOT EXISTS guard).
create function public.generate_monthly_bills(
  p_billing_year integer,
  p_billing_month integer,
  p_due_date date
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_period_start date;
  v_assignment record;
  v_charge record;
  v_bill_id bigint;
  v_quantity numeric(10, 2);
  v_amount numeric(10, 2);
  v_total numeric(10, 2);
  v_generated integer := 0;
begin
  if p_billing_month < 1 or p_billing_month > 12 then
    raise exception 'billing_month must be between 1 and 12.' using errcode = '22023';
  end if;
  if p_billing_year < 2000 or p_billing_year > 2200 then
    raise exception 'billing_year must be between 2000 and 2200.' using errcode = '22023';
  end if;

  v_period_start := make_date(p_billing_year, p_billing_month, 1);

  for v_assignment in
    select fa.assignment_id, fa.flat_id, f.bhk,
           rd.two_wheeler_count, rd.four_wheeler_count
    from public.flat_assignments fa
    join public.flats f on f.flat_id = fa.flat_id
    join public.resident_details rd on rd.resident_id = fa.resident_id
    where fa.approval_status = 'Approved'
      and (fa.ended_at is null or fa.ended_at >= v_period_start)
      and fa.approved_at::date <= p_due_date
      and not exists (
        select 1 from public.maintenance_bills mb
        where mb.flat_id = fa.flat_id
          and mb.billing_month = p_billing_month
          and mb.billing_year = p_billing_year
      )
  loop
    insert into public.maintenance_bills
      (flat_id, assignment_id, billing_month, billing_year, base_amount, late_fee, total_amount, due_date, status)
    values
      (v_assignment.flat_id, v_assignment.assignment_id, p_billing_month, p_billing_year,
       0, 0, 0, p_due_date, 'Pending')
    returning bill_id into v_bill_id;

    v_total := 0;

    for v_charge in
      select * from public.maintenance_charges
      where is_active = true
        and effective_from <= p_due_date
        and (effective_until is null or effective_until >= p_due_date)
      order by charge_id
    loop
      v_quantity := case v_charge.calculation_type
        when 'Fixed_Per_Flat' then 1
        when 'Per_BHK' then v_assignment.bhk
        when 'Per_Vehicle' then
          case
            when lower(v_charge.charge_name) ~ '(two|2|bike)' then v_assignment.two_wheeler_count
            when lower(v_charge.charge_name) ~ '(four|4|car)' then v_assignment.four_wheeler_count
            else v_assignment.two_wheeler_count + v_assignment.four_wheeler_count
          end
        else 0
      end;

      if v_quantity > 0 then
        v_amount := round(v_quantity * v_charge.rate, 2);
        insert into public.bill_items
          (bill_id, charge_id, charge_name, quantity, rate, amount)
        values
          (v_bill_id, v_charge.charge_id, v_charge.charge_name,
           v_quantity, v_charge.rate, v_amount);
        v_total := v_total + v_amount;
      end if;
    end loop;

    update public.maintenance_bills
    set base_amount = v_total, total_amount = v_total
    where bill_id = v_bill_id;

    v_generated := v_generated + 1;
  end loop;

  return v_generated;
end;
$$;

-- Approve or reject a pending payment submission atomically.
create function public.review_payment(
  p_payment_id bigint,
  p_action text,
  p_reviewer_id uuid,
  p_reason text default null
)
returns public.payments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.payments;
begin
  if p_action not in ('Approved', 'Rejected') then
    raise exception 'Payment action must be Approved or Rejected.' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.users
    where user_id = p_reviewer_id
      and type in ('admin', 'super_admin')
      and status = 'active'
  ) then
    raise exception 'Only an active authorized admin can review payments.' using errcode = '42501';
  end if;

  update public.payments
  set status = p_action,
      verified_by = p_reviewer_id,
      verified_at = now(),
      rejection_reason = case
        when p_action = 'Rejected' then nullif(btrim(coalesce(p_reason, '')), '')
        else null
      end
  where payment_id = p_payment_id
    and status = 'Pending'
  returning * into v_payment;

  if not found then
    raise exception 'Payment not found or already reviewed.' using errcode = 'P0002';
  end if;

  return v_payment;
end;
$$;

-- ============================================================================
-- TRUSTED ROLE HELPERS FOR RLS
-- ============================================================================
create function public.current_user_type()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select type from public.users
  where user_id = auth.uid() and status = 'active';
$$;

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.users
    where user_id = auth.uid()
      and status = 'active'
      and type in ('admin', 'super_admin')
  );
$$;

create function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.users
    where user_id = auth.uid()
      and status = 'active'
      and type = 'super_admin'
  );
$$;

revoke all on function public.current_user_type() from public, anon, authenticated;
revoke all on function public.is_admin() from public, anon, authenticated;
revoke all on function public.is_super_admin() from public, anon, authenticated;
grant execute on function public.current_user_type() to authenticated, service_role;
grant execute on function public.is_admin() to authenticated, service_role;
grant execute on function public.is_super_admin() to authenticated, service_role;

-- ============================================================================
-- ROW LEVEL SECURITY
-- ============================================================================
alter table public.users enable row level security;
alter table public.resident_details enable row level security;
alter table public.flats enable row level security;
alter table public.flat_assignments enable row level security;
alter table public.maintenance_charges enable row level security;
alter table public.maintenance_bills enable row level security;
alter table public.bill_items enable row level security;
alter table public.payments enable row level security;
alter table public.complaints enable row level security;
alter table public.complaint_upvotes enable row level security;
alter table public.auth_audit_logs enable row level security;

grant usage on schema public to authenticated, service_role;

-- Browser clients are read-only. All mutations go through authenticated
-- server routes using the service-role key after server-side authorization.
grant select on public.users to authenticated;
grant select on public.resident_details to authenticated;
grant select on public.flats to authenticated;
grant select on public.flat_assignments to authenticated;
grant select on public.maintenance_charges to authenticated;
grant select on public.maintenance_bills to authenticated;
grant select on public.bill_items to authenticated;
grant select on public.payments to authenticated;
grant select on public.complaints to authenticated;
grant select on public.complaint_upvotes to authenticated;
grant select on public.auth_audit_logs to authenticated;
revoke all on public.users, public.resident_details, public.flats,
  public.flat_assignments, public.maintenance_charges, public.maintenance_bills,
  public.bill_items, public.payments, public.complaints, public.complaint_upvotes,
  public.auth_audit_logs
  from anon;

-- users
create policy "Users read own profile or admin reads all"
  on public.users for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- resident_details
create policy "Residents read own details or admin reads all"
  on public.resident_details for select to authenticated
  using (resident_id = auth.uid() or public.is_admin());

-- flats
create policy "Authenticated users read flats"
  on public.flats for select to authenticated
  using (true);

-- flat_assignments
create policy "Residents read own assignments or admin reads all"
  on public.flat_assignments for select to authenticated
  using (resident_id = auth.uid() or public.is_admin());

-- maintenance_charges
create policy "Authenticated users read charges"
  on public.maintenance_charges for select to authenticated
  using (true);

-- maintenance_bills
create policy "Residents read own bills or admin reads all"
  on public.maintenance_bills for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.flat_assignments fa
      where fa.assignment_id = maintenance_bills.assignment_id
        and fa.resident_id = auth.uid()
        and fa.approval_status = 'Approved'
    )
  );

-- bill_items
create policy "Residents read own bill items or admin reads all"
  on public.bill_items for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1
      from public.maintenance_bills mb
      join public.flat_assignments fa on fa.assignment_id = mb.assignment_id
      where mb.bill_id = bill_items.bill_id
        and fa.resident_id = auth.uid()
        and fa.approval_status = 'Approved'
    )
  );

-- payments
create policy "Residents read own payments or admin reads all"
  on public.payments for select to authenticated
  using (resident_id = auth.uid() or public.is_admin());

-- complaints: authenticated users can read the community board
create policy "Authenticated users read complaints"
  on public.complaints for select to authenticated
  using (true);

create policy "Authenticated users read complaint upvotes"
  on public.complaint_upvotes for select to authenticated
  using (true);

-- audit logs: only active Super Admin reads
create policy "Super admins read auth audit logs"
  on public.auth_audit_logs for select to authenticated
  using (public.is_super_admin());

-- Service role: full access for server routes and transactional functions.
grant select, insert, update, delete on public.users to service_role;
grant select, insert, update, delete on public.resident_details to service_role;
grant select, insert, update, delete on public.flats to service_role;
grant select, insert, update, delete on public.flat_assignments to service_role;
grant select, insert, update, delete on public.maintenance_charges to service_role;
grant select, insert, update, delete on public.maintenance_bills to service_role;
grant select, insert, update, delete on public.bill_items to service_role;
grant select, insert, update, delete on public.payments to service_role;
grant select, insert, update, delete on public.complaints to service_role;
grant select, insert, update, delete on public.complaint_upvotes to service_role;
grant select, insert, update, delete on public.auth_audit_logs to service_role;
grant usage, select on all sequences in schema public to service_role;

revoke all on function public.generate_monthly_bills(integer, integer, date) from public, anon, authenticated;
revoke all on function public.review_payment(bigint, text, uuid, text) from public, anon, authenticated;
grant execute on function public.generate_monthly_bills(integer, integer, date) to service_role;
grant execute on function public.review_payment(bigint, text, uuid, text) to service_role;

revoke all on function public.validate_flat_assignment() from public, anon, authenticated;
revoke all on function public.validate_maintenance_charge() from public, anon, authenticated;
revoke all on function public.validate_maintenance_bill() from public, anon, authenticated;
revoke all on function public.validate_payment() from public, anon, authenticated;
revoke all on function public.sync_bill_status_after_payment_review() from public, anon, authenticated;
revoke all on function public.guard_users_client_write() from public, anon, authenticated;
revoke all on function public.guard_resident_details_role() from public, anon, authenticated;

-- ============================================================================
-- SUPPORTING TABLES: POSTS, POST_VOTES, EXPENSES, ANNOUNCEMENTS
-- (merged from the admin/resident branches)
-- ============================================================================
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  post_type text not null
    constraint posts_type_check check (post_type in ('ANNOUNCEMENT', 'PROBLEM')),
  request_code text,
  title text not null,
  description text not null,
  category text,
  related_ref text,
  created_by uuid references public.users (user_id) on delete set null,
  flat_id bigint references public.flats (flat_id) on delete set null,
  scope text not null default 'All Residents',
  status text not null default 'OPEN',
  admin_response text,
  reviewed_by uuid references public.users (user_id) on delete set null,
  reviewed_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_posts_type_status on public.posts (post_type, status, created_at desc);

create trigger trg_posts_updated_at
  before update on public.posts
  for each row execute function public.set_updated_at();

create table public.post_votes (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  resident_id uuid not null references public.users (user_id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint uq_post_votes_post_resident unique (post_id, resident_id)
);

create index idx_post_votes_post_id on public.post_votes (post_id);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  expense_code text not null unique,
  category text not null,
  vendor text not null,
  description text not null,
  amount_paise bigint not null check (amount_paise > 0),
  expense_date date not null default current_date,
  payment_method text not null,
  status text not null default 'APPROVED'
    constraint expenses_status_check check (status in ('APPROVED', 'PENDING_APPROVAL')),
  created_by uuid references public.users (user_id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_expenses_date on public.expenses (expense_date desc);
create index idx_expenses_category on public.expenses (category);

create trigger trg_expenses_updated_at
  before update on public.expenses
  for each row execute function public.set_updated_at();

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text not null,
  scope text not null default 'All Residents',
  status text not null default 'PUBLISHED'
    constraint announcements_status_check check (status in ('PUBLISHED', 'DRAFT', 'ARCHIVED')),
  created_by uuid references public.users (user_id) on delete set null,
  published_at timestamptz default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_announcements_status on public.announcements (status, published_at desc);

create trigger trg_announcements_updated_at
  before update on public.announcements
  for each row execute function public.set_updated_at();

-- Legacy standalone discrepancy table retained for schema compatibility.
-- The active resident/admin discrepancy workflow uses public.posts with post_type = 'PROBLEM'.
create table public.discrepancy_requests (
  id uuid primary key default gen_random_uuid(),
  request_code text not null unique,
  resident_id uuid references public.users (user_id) on delete set null,
  flat_id bigint references public.flats (flat_id) on delete set null,
  category text not null,
  related_ref text,
  description text not null,
  status text not null default 'OPEN'
    constraint discrepancy_requests_status_check
    check (status in ('OPEN', 'UNDER_REVIEW', 'INFO_REQUIRED', 'RESOLVED', 'REJECTED')),
  admin_response text,
  reviewed_by uuid references public.users (user_id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_discrepancy_requests_status
  on public.discrepancy_requests (status, created_at desc);

create trigger trg_discrepancy_requests_updated_at
  before update on public.discrepancy_requests
  for each row execute function public.set_updated_at();

-- ============================================================================
-- SUPPORTING TABLE: RESIDENT_REGISTRATION_REQUESTS
-- Used by the admin request approval workflow.
-- ============================================================================
create table public.resident_registration_requests (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null,
  phone text not null,
  flat_id bigint references public.flats (flat_id) on delete set null,
  occupancy_type text not null default 'Owner'
    constraint resident_registration_requests_occupancy_check
    check (occupancy_type in ('Owner', 'Tenant')),
  status text not null default 'Pending'
    constraint resident_registration_requests_status_check
    check (status in ('Pending', 'Approved', 'Rejected')),
  rejection_reason text,
  reviewed_by uuid references public.users (user_id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_resident_registration_requests_status
  on public.resident_registration_requests (status, created_at desc);
create index idx_resident_registration_requests_email
  on public.resident_registration_requests (lower(email));
create unique index uq_resident_registration_requests_pending_email_flat
  on public.resident_registration_requests (lower(email), flat_id)
  where status = 'Pending';

create trigger trg_resident_registration_requests_updated_at
  before update on public.resident_registration_requests
  for each row execute function public.set_updated_at();

-- ============================================================================
-- SUPPORTING TABLE: SOCIETY_DOCUMENTS
-- Metadata for PDFs stored in the private `society-documents` bucket.
-- ============================================================================
create table public.society_documents (
  document_id bigint generated always as identity primary key,
  document_name text not null
    constraint society_documents_name_check
    check (length(btrim(document_name)) between 2 and 160),
  description text not null default '',
  category text not null
    constraint society_documents_category_check
    check (category in ('Legal', 'Financial', 'Meetings', 'Notices', 'Rules', 'Other')),
  storage_path text not null unique,
  original_filename text not null,
  mime_type text not null default 'application/pdf'
    constraint society_documents_mime_check check (mime_type = 'application/pdf'),
  file_size_bytes bigint not null
    constraint society_documents_size_check check (file_size_bytes between 1 and 20971520),
  uploaded_by uuid not null references public.users (user_id) on delete restrict,
  uploaded_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_society_documents_category on public.society_documents (category);
create index idx_society_documents_uploaded_at on public.society_documents (uploaded_at desc);

create trigger trg_society_documents_updated_at
  before update on public.society_documents
  for each row execute function public.set_updated_at();

-- RLS for supporting tables. Browser clients have no write access; server routes
-- use the service-role client after role verification.
alter table public.posts enable row level security;
alter table public.post_votes enable row level security;
alter table public.expenses enable row level security;
alter table public.announcements enable row level security;
alter table public.discrepancy_requests enable row level security;
alter table public.resident_registration_requests enable row level security;
alter table public.society_documents enable row level security;

revoke all on public.posts, public.post_votes, public.expenses, public.announcements,
  public.discrepancy_requests, public.resident_registration_requests, public.society_documents
  from anon, authenticated;

grant select, insert, update, delete on public.posts to service_role;
grant select, insert, update, delete on public.post_votes to service_role;
grant select, insert, update, delete on public.expenses to service_role;
grant select, insert, update, delete on public.announcements to service_role;
grant select, insert, update, delete on public.discrepancy_requests to service_role;
grant select, insert, update, delete on public.resident_registration_requests to service_role;
grant select, insert, update, delete on public.society_documents to service_role;

-- Admin and Super Admin may read document metadata through the API; writes are
-- performed only by server routes and are additionally restricted to Super Admin.
create policy "Admins read society documents"
  on public.society_documents for select to authenticated
  using (public.is_admin());

-- ============================================================================
-- TRANSACTIONAL PAYMENT RPCs (matching the current Pending/Approved/Rejected schema)
-- ============================================================================
create function public.admin_record_offline_payment(
  p_bill_id bigint,
  p_resident_id uuid,
  p_amount numeric,
  p_payment_method text,
  p_payment_date date,
  p_transaction_id text,
  p_admin_id uuid
)
returns bigint
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_total_amount numeric;
  v_bill_status text;
  v_verified_sum numeric;
  v_remaining numeric;
  v_payment_id bigint;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'Amount must be positive';
  end if;

  if not exists (
    select 1 from public.users
    where user_id = p_admin_id
      and type in ('admin', 'super_admin')
      and status = 'active'
  ) then
    raise exception 'Only an active authorized admin can record a payment.';
  end if;

  select total_amount, status
    into v_total_amount, v_bill_status
    from public.maintenance_bills
   where bill_id = p_bill_id
   for update;

  if not found then
    raise exception 'Bill not found';
  end if;

  if lower(coalesce(v_bill_status, '')) = 'cancelled' then
    raise exception 'Cannot record payment for a cancelled bill';
  end if;

  select coalesce(sum(amount), 0)
    into v_verified_sum
    from public.payments
   where bill_id = p_bill_id
     and status = 'Approved';

  v_remaining := greatest(0, coalesce(v_total_amount, 0) - v_verified_sum);

  if p_amount > v_remaining then
    raise exception 'Amount exceeds remaining balance of %', round(v_remaining, 2);
  end if;

  -- The payment validation trigger requires new rows to begin as Pending.
  insert into public.payments (
    resident_id, bill_id, amount, payment_method, transaction_id,
    payment_date, status
  ) values (
    p_resident_id, p_bill_id, p_amount, p_payment_method, p_transaction_id,
    p_payment_date, 'Pending'
  )
  returning payment_id into v_payment_id;

  update public.payments
     set status = 'Approved',
         verified_by = p_admin_id,
         verified_at = now()
   where payment_id = v_payment_id;

  if (v_verified_sum + p_amount) >= coalesce(v_total_amount, 0) then
    update public.maintenance_bills
       set status = 'Paid'
     where bill_id = p_bill_id;
  end if;

  return v_payment_id;
end;
$$;

create function public.admin_approve_payment(
  p_payment_id bigint,
  p_admin_id uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_bill_id bigint;
  v_amount numeric;
  v_pay_status text;
  v_bill_status text;
  v_total_amount numeric;
  v_verified_sum numeric;
  v_remaining numeric;
begin
  select bill_id, amount, status
    into v_bill_id, v_amount, v_pay_status
    from public.payments
   where payment_id = p_payment_id
   for update;

  if not found then
    raise exception 'Payment not found';
  end if;

  if v_pay_status <> 'Pending' then
    raise exception 'Payment has already been %', lower(coalesce(v_pay_status, 'processed'));
  end if;

  select total_amount, status
    into v_total_amount, v_bill_status
    from public.maintenance_bills
   where bill_id = v_bill_id
   for update;

  if not found then
    raise exception 'Associated bill not found';
  end if;

  select coalesce(sum(amount), 0)
    into v_verified_sum
    from public.payments
   where bill_id = v_bill_id
     and payment_id <> p_payment_id
     and status = 'Approved';

  v_remaining := greatest(0, coalesce(v_total_amount, 0) - v_verified_sum);

  if v_amount > v_remaining then
    raise exception 'Amount exceeds remaining balance of %', round(v_remaining, 2);
  end if;

  update public.payments
     set status = 'Approved',
         verified_by = p_admin_id,
         verified_at = now()
   where payment_id = p_payment_id;

  if (v_verified_sum + v_amount) >= coalesce(v_total_amount, 0) then
    update public.maintenance_bills
       set status = 'Paid'
     where bill_id = v_bill_id;
  end if;
end;
$$;

revoke all on function public.admin_record_offline_payment(bigint, uuid, numeric, text, date, text, uuid) from public, anon, authenticated;
grant execute on function public.admin_record_offline_payment(bigint, uuid, numeric, text, date, text, uuid) to service_role;

revoke all on function public.admin_approve_payment(bigint, uuid) from public, anon, authenticated;
grant execute on function public.admin_approve_payment(bigint, uuid) to service_role;

-- ============================================================================
-- PRIVATE STORAGE POLICIES
-- Buckets must already exist in Supabase Storage:
--   payment-proofs      (private, 5 MB, image/jpeg, image/png, image/webp)
--   society-documents   (private, 20 MB, application/pdf)
-- Server routes upload/view using the service-role client after auth checks.
-- These policies protect any direct authenticated Storage requests too.
-- ============================================================================
create policy "payment_proofs_resident_read_own"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'payment-proofs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "payment_proofs_admin_read_all"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'payment-proofs'
    and public.is_admin()
  );

create policy "payment_proofs_resident_insert_own"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'payment-proofs'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (storage.foldername(name))[2] ~ '^bill-[0-9]+$'
  );

create policy "payment_proofs_admin_manage"
  on storage.objects for all to authenticated
  using (
    bucket_id = 'payment-proofs'
    and public.is_admin()
  )
  with check (
    bucket_id = 'payment-proofs'
    and public.is_admin()
  );

create policy "society_documents_admin_read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'society-documents'
    and public.is_admin()
  );

create policy "society_documents_super_admin_insert"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'society-documents'
    and public.is_super_admin()
  );

create policy "society_documents_super_admin_update"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'society-documents'
    and public.is_super_admin()
  )
  with check (
    bucket_id = 'society-documents'
    and public.is_super_admin()
  );

create policy "society_documents_super_admin_delete"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'society-documents'
    and public.is_super_admin()
  );

-- Ensure sequences created above are usable by the server-side service role.
grant usage, select on all sequences in schema public to service_role;

-- Ask PostgREST to pick up the complete schema immediately.
notify pgrst, 'reload schema';
