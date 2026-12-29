-- CampusCrave — Migration 0002: Explicit Table Grants & Headcount Access Lockdown
-- Safe / idempotent to run on top of 0001_init.sql

-- ---------------------------------------------------------------------------
-- 1. Explicit schema & table grants (defense-in-depth alongside RLS)
--    Fixes "permission denied for table ..." on projects without default grants.
-- ---------------------------------------------------------------------------
grant usage on schema public to authenticated, service_role;

-- Service role (trusted server scripts like scripts/seed.ts)
grant all on table
  public.dining_halls,
  public.users,
  public.meals,
  public.meal_rsvps,
  public.waste_logs
to service_role;

-- Revoke broad anon access (no anonymous endpoints in v1)
revoke all on table
  public.dining_halls,
  public.users,
  public.meals,
  public.meal_rsvps,
  public.waste_logs
from anon;

-- Authenticated role: minimal table grants; RLS enforces row-level authorization.
-- meal_rsvps is SELECT-only because all writes go through public.upsert_meal_rsvp().
grant select, insert, update, delete on table public.dining_halls to authenticated;
grant select, insert, update, delete on table public.users to authenticated;
grant select, insert, update, delete on table public.meals to authenticated;
revoke insert, update, delete on table public.meal_rsvps from authenticated;
grant select on table public.meal_rsvps to authenticated;
grant select, insert, update, delete on table public.waste_logs to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Lock down public.meal_headcounts view from direct Data API access
--    Why: with security_invoker = true, STUDENT queries return misleading
--    partial counts (only own RSVPs) and HALL_ADMIN queries return other halls
--    with misleading zero counts. Keep security_invoker = true for safety,
--    revoke direct client access, and expose get_meal_headcounts() RPC instead.
-- ---------------------------------------------------------------------------
alter view public.meal_headcounts set (security_invoker = true);

revoke all on public.meal_headcounts from public;
revoke all on public.meal_headcounts from anon;
revoke all on public.meal_headcounts from authenticated;
grant select on public.meal_headcounts to service_role;

-- ---------------------------------------------------------------------------
-- 3. Role- & hall-guarded RPC for accurate kitchen headcounts
-- ---------------------------------------------------------------------------
create or replace function public.get_meal_headcounts(
  p_hall_id uuid default null,
  p_date_from date default null,
  p_date_to date default null
)
returns table (
  meal_id uuid,
  hall_id uuid,
  meal_date date,
  meal_type public.meal_type,
  cutoff_at timestamptz,
  is_locked boolean,
  opt_in_total integer,
  resident_opt_in integer,
  guest_opt_in integer,
  opt_out_total integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_role public.user_role;
  v_managed_hall_id uuid;
  v_effective_hall_id uuid;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'UNAUTHORIZED' using errcode = '28000';
  end if;

  select role, managed_hall_id
    into v_role, v_managed_hall_id
  from public.users
  where id = v_user_id;

  if v_role = 'SUPER_ADMIN' then
    v_effective_hall_id := p_hall_id;
  elsif v_role = 'HALL_ADMIN' then
    if v_managed_hall_id is null then
      raise exception 'FORBIDDEN_HALL' using errcode = '42501';
    end if;
    if p_hall_id is not null and p_hall_id is distinct from v_managed_hall_id then
      raise exception 'FORBIDDEN_HALL' using errcode = '42501';
    end if;
    v_effective_hall_id := v_managed_hall_id;
  else
    raise exception 'FORBIDDEN_ROLE' using errcode = '42501';
  end if;

  return query
  select
    m.id as meal_id,
    m.hall_id,
    m.meal_date,
    m.meal_type,
    m.cutoff_at,
    (now() >= m.cutoff_at) as is_locked,
    count(r.id) filter (where r.status = 'OPT_IN')::integer as opt_in_total,
    count(r.id) filter (where r.status = 'OPT_IN' and u.default_hall_id = m.hall_id)::integer as resident_opt_in,
    count(r.id) filter (where r.status = 'OPT_IN' and u.default_hall_id is distinct from m.hall_id)::integer as guest_opt_in,
    count(r.id) filter (where r.status = 'OPT_OUT')::integer as opt_out_total
  from public.meals m
  left join public.meal_rsvps r on r.meal_id = m.id
  left join public.users u on u.id = r.student_id
  where (v_effective_hall_id is null or m.hall_id = v_effective_hall_id)
    and (p_date_from is null or m.meal_date >= p_date_from)
    and (p_date_to is null or m.meal_date <= p_date_to)
  group by m.id, m.hall_id, m.meal_date, m.meal_type, m.cutoff_at
  order by m.meal_date asc, m.meal_type asc;
end;
$$;

revoke all on function public.get_meal_headcounts(uuid, date, date) from public;
revoke all on function public.get_meal_headcounts(uuid, date, date) from anon;
grant execute on function public.get_meal_headcounts(uuid, date, date) to authenticated, service_role;
