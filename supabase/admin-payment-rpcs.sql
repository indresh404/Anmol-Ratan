-- ============================================================================
-- Atomic Payment RPC Functions for Admin Portal
-- ============================================================================

create or replace function public.admin_record_offline_payment(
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

  -- Lock bill row first (consistent lock order)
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
     and lower(trim(coalesce(status, ''))) in ('approved', 'verified', 'paid');

  v_remaining := greatest(0, coalesce(v_total_amount, 0) - v_verified_sum);

  if p_amount > v_remaining + 0.01 then
    raise exception 'Amount exceeds remaining balance of %', round(v_remaining, 2);
  end if;

  insert into public.payments (
    resident_id,
    bill_id,
    amount,
    payment_method,
    transaction_id,
    payment_date,
    status,
    verified_by,
    verified_at
  ) values (
    p_resident_id,
    p_bill_id,
    p_amount,
    p_payment_method,
    p_transaction_id,
    p_payment_date,
    'approved',
    p_admin_id,
    now()
  )
  returning payment_id into v_payment_id;

  if (v_verified_sum + p_amount) >= (coalesce(v_total_amount, 0) - 0.01) then
    update public.maintenance_bills
       set status = 'paid'
     where bill_id = p_bill_id;
  end if;

  return v_payment_id;
end;
$$;

create or replace function public.admin_approve_payment(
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

  if lower(trim(coalesce(v_pay_status, ''))) not in ('pending', 'submitted') then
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

  if lower(coalesce(v_bill_status, '')) = 'cancelled' then
    raise exception 'Cannot approve payment for a cancelled bill';
  end if;

  select coalesce(sum(amount), 0)
    into v_verified_sum
    from public.payments
   where bill_id = v_bill_id
     and payment_id <> p_payment_id
     and lower(trim(coalesce(status, ''))) in ('approved', 'verified', 'paid');

  v_remaining := greatest(0, coalesce(v_total_amount, 0) - v_verified_sum);

  if v_amount > v_remaining then
    raise exception 'Amount exceeds remaining balance of %', round(v_remaining, 2);
  end if;

  update public.payments
     set status = 'approved',
         verified_by = p_admin_id,
         verified_at = now()
   where payment_id = p_payment_id;

  if (v_verified_sum + v_amount) >= (coalesce(v_total_amount, 0) - 0.01) then
    update public.maintenance_bills
       set status = 'paid'
     where bill_id = v_bill_id;
  end if;
end;
$$;

revoke all on function public.admin_record_offline_payment(bigint, uuid, numeric, text, date, text, uuid) from public, anon, authenticated;
grant execute on function public.admin_record_offline_payment(bigint, uuid, numeric, text, date, text, uuid) to service_role;

revoke all on function public.admin_approve_payment(bigint, uuid) from public, anon, authenticated;
grant execute on function public.admin_approve_payment(bigint, uuid) to service_role;

notify pgrst, 'reload schema';
