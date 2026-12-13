-- Society Maintenance Management System - Shared Database Schema
-- Compatible with PostgreSQL & Self-Hosted Supabase
-- All monetary values are stored in integer paise (BIGINT) to avoid floating-point errors.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Roles & Permissions
CREATE TABLE IF NOT EXISTS roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE CHECK (name IN ('SUPER_ADMIN', 'SOCIETY_ADMIN', 'RESIDENT')),
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  module TEXT NOT NULL,
  description TEXT
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

-- 2. Users (linked to Supabase auth.users when using Supabase Auth)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE,
  role_id UUID NOT NULL REFERENCES roles(id),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  designation TEXT,
  status TEXT NOT NULL DEFAULT 'INVITED' CHECK (status IN ('ACTIVE', 'INACTIVE', 'INVITED', 'SUSPENDED')),
  mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users(role_id);
CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);

-- 3. Building & Society Configuration
CREATE TABLE IF NOT EXISTS society_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_name TEXT NOT NULL,
  building_name TEXT NOT NULL,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  pin_code TEXT NOT NULL,
  contact_number TEXT NOT NULL,
  official_email TEXT NOT NULL,
  logo_url TEXT,
  financial_year TEXT NOT NULL DEFAULT '2026-2027',
  currency TEXT NOT NULL DEFAULT 'INR',
  billing_cycle TEXT NOT NULL DEFAULT 'MONTHLY' CHECK (billing_cycle IN ('MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'YEARLY')),
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  updated_by UUID REFERENCES users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Wings, Floors, Flats
CREATE TABLE IF NOT EXISTS wings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  code TEXT NOT NULL UNIQUE,
  total_floors INT NOT NULL DEFAULT 1 CHECK (total_floors >= 1),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS floors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wing_id UUID NOT NULL REFERENCES wings(id) ON DELETE RESTRICT,
  floor_number INT NOT NULL,
  label TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (wing_id, floor_number)
);

CREATE TABLE IF NOT EXISTS flats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wing_id UUID NOT NULL REFERENCES wings(id) ON DELETE RESTRICT,
  floor_id UUID NOT NULL REFERENCES floors(id) ON DELETE RESTRICT,
  flat_number TEXT NOT NULL,
  bhk_category TEXT NOT NULL CHECK (bhk_category IN ('1BHK', '2BHK', '3BHK', '4BHK', 'PENTHOUSE', 'SHOP')),
  occupancy_status TEXT NOT NULL DEFAULT 'VACANT' CHECK (occupancy_status IN ('OWNER_OCCUPIED', 'TENANT_OCCUPIED', 'VACANT', 'UNDER_MAINTENANCE')),
  two_wheeler_parking INT NOT NULL DEFAULT 0 CHECK (two_wheeler_parking >= 0),
  four_wheeler_parking INT NOT NULL DEFAULT 0 CHECK (four_wheeler_parking >= 0),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (wing_id, flat_number)
);

CREATE INDEX IF NOT EXISTS idx_flats_wing_floor ON flats(wing_id, floor_id);

-- 5. Owners, Residents & Historical Flat Relationships
CREATE TABLE IF NOT EXISTS owners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS owner_flats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES owners(id) ON DELETE RESTRICT,
  flat_id UUID NOT NULL REFERENCES flats(id) ON DELETE RESTRICT,
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  end_date DATE,
  is_current BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS residents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  relationship_type TEXT NOT NULL CHECK (relationship_type IN ('OWNER', 'TENANT', 'AUTHORIZED_OCCUPANT')),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE', 'MOVED_OUT')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS resident_flats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resident_id UUID NOT NULL REFERENCES residents(id) ON DELETE RESTRICT,
  flat_id UUID NOT NULL REFERENCES flats(id) ON DELETE RESTRICT,
  relationship_type TEXT NOT NULL CHECK (relationship_type IN ('OWNER', 'TENANT', 'AUTHORIZED_OCCUPANT')),
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  end_date DATE,
  is_current BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Maintenance & Parking Rates (Effective-dated, immutable for past bills)
CREATE TABLE IF NOT EXISTS maintenance_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_name TEXT NOT NULL,
  charge_type TEXT NOT NULL CHECK (charge_type IN ('FIXED', 'BHK_BASED', 'TWO_WHEELER_PARKING', 'FOUR_WHEELER_PARKING', 'ADDITIONAL_RECURRING', 'ONE_TIME', 'DISCOUNT_EXEMPTION')),
  applicable_bhk TEXT,
  amount_paise BIGINT NOT NULL CHECK (amount_paise >= 0),
  frequency TEXT NOT NULL CHECK (frequency IN ('MONTHLY', 'QUARTERLY', 'ONE_TIME')),
  effective_date DATE NOT NULL,
  applicable_wing_id UUID REFERENCES wings(id),
  description TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Late Fee / Interest Rules
CREATE TABLE IF NOT EXISTS late_fee_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  annual_rate_bps INT NOT NULL CHECK (annual_rate_bps >= 0), -- basis points, e.g. 1200 = 12.00%
  calculation_method TEXT NOT NULL CHECK (calculation_method IN ('SIMPLE', 'DAILY_PRO_RATA', 'MONTHLY')),
  calculation_frequency TEXT NOT NULL CHECK (calculation_frequency IN ('DAILY', 'MONTHLY')),
  grace_period_days INT NOT NULL DEFAULT 10 CHECK (grace_period_days >= 0),
  interest_start_date DATE NOT NULL,
  eligible_balance_paise BIGINT NOT NULL DEFAULT 0,
  max_interest_cap_paise BIGINT,
  rounding_method TEXT NOT NULL DEFAULT 'NEAREST_RUPEE' CHECK (rounding_method IN ('NEAREST_RUPEE', 'ROUND_UP', 'EXACT_PAISE')),
  effective_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Payment Configurations (Versioned & Protected)
CREATE TABLE IF NOT EXISTS payment_configurations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version INT NOT NULL,
  upi_id TEXT NOT NULL,
  qr_code_url TEXT,
  beneficiary_name TEXT NOT NULL,
  payment_instructions TEXT,
  account_holder TEXT NOT NULL,
  bank_name TEXT NOT NULL,
  account_number_masked TEXT NOT NULL,
  ifsc_code TEXT NOT NULL,
  branch_name TEXT NOT NULL,
  effective_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL' CHECK (status IN ('PENDING_APPROVAL', 'ACTIVE', 'SUPERSEDED', 'REJECTED')),
  submitted_by UUID REFERENCES users(id),
  approved_by UUID REFERENCES users(id),
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Financial Adjustments & Payment Reversals (Never delete original bills/payments)
CREATE TABLE IF NOT EXISTS financial_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id TEXT NOT NULL,
  flat_id UUID REFERENCES flats(id),
  flat_label TEXT NOT NULL,
  resident_name TEXT NOT NULL,
  original_amount_paise BIGINT NOT NULL,
  adjustment_amount_paise BIGINT NOT NULL,
  balance_before_paise BIGINT NOT NULL,
  balance_after_paise BIGINT NOT NULL,
  request_type TEXT NOT NULL CHECK (request_type IN ('CORRECTION', 'REVERSAL')),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'INFO_REQUESTED')),
  requested_by TEXT NOT NULL,
  reviewed_by UUID REFERENCES users(id),
  review_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ
);

-- 10. Configuration History & Audit Logs (Read-only in UI)
CREATE TABLE IF NOT EXISTS configuration_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module TEXT NOT NULL,
  record_id UUID NOT NULL,
  summary TEXT NOT NULL,
  changed_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  module TEXT NOT NULL,
  related_record_id TEXT NOT NULL,
  previous_value JSONB,
  new_value JSONB,
  reason TEXT,
  reference_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_module ON audit_logs(module);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);

-- 11. Backup Logs & Notifications
CREATE TABLE IF NOT EXISTS backup_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  backup_type TEXT NOT NULL CHECK (backup_type IN ('SCHEDULED', 'MANUAL')),
  destination TEXT NOT NULL,
  size_bytes BIGINT NOT NULL DEFAULT 0,
  checksum TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('SUCCESS', 'FAILED', 'IN_PROGRESS')),
  restore_tested BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_role TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable Row Level Security (RLS) on sensitive tables
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_configurations ENABLE ROW LEVEL SECURITY;
ALTER TABLE financial_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE backup_logs ENABLE ROW LEVEL SECURITY;
