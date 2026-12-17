-- ============================================================================
-- Migration: Admin Group 4 Tables (Expenses, Discrepancy Requests, Announcements)
-- ============================================================================

-- 1. Society Expenses
create table if not exists public.expenses (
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

create index if not exists idx_expenses_date on public.expenses (expense_date desc);
create index if not exists idx_expenses_category on public.expenses (category);

create trigger trg_expenses_updated_at
  before update on public.expenses
  for each row execute function public.set_updated_at();

alter table public.expenses enable row level security;
revoke all on public.expenses from anon, authenticated;

-- 2. Resident Discrepancy Requests
create table if not exists public.discrepancy_requests (
  id uuid primary key default gen_random_uuid(),
  request_code text not null unique,
  resident_id uuid references public.users (user_id) on delete set null,
  flat_id bigint references public.flats (flat_id) on delete set null,
  category text not null,
  related_ref text,
  description text not null,
  status text not null default 'OPEN'
    constraint discrepancy_status_check check (status in ('OPEN', 'UNDER_REVIEW', 'INFO_REQUIRED', 'RESOLVED', 'REJECTED')),
  admin_response text,
  reviewed_by uuid references public.users (user_id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_discrepancy_status on public.discrepancy_requests (status, created_at desc);

create trigger trg_discrepancy_updated_at
  before update on public.discrepancy_requests
  for each row execute function public.set_updated_at();

alter table public.discrepancy_requests enable row level security;
revoke all on public.discrepancy_requests from anon, authenticated;

-- 3. Society Announcements / Notices
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text not null,
  scope text not null default 'All Residents',
  status text not null default 'PUBLISHED'
    constraint announcements_status_check check (status in ('PUBLISHED', 'DRAFT', 'ARCHIVED')),
  created_by uuid references public.users (user_id) on delete set null,
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_announcements_status on public.announcements (status, published_at desc);

create trigger trg_announcements_updated_at
  before update on public.announcements
  for each row execute function public.set_updated_at();

alter table public.announcements enable row level security;
revoke all on public.announcements from anon, authenticated;

notify pgrst, 'reload schema';
