-- CampusCrave — Milestone 1 Initial Schema, RLS, RPC & Views
-- Idempotent migration: safe to run multiple times on Supabase / PostgreSQL 15+

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Enums
-- ---------------------------------------------------------------------------
do $$
begin
  create type public.user_role as enum ('STUDENT', 'HALL_ADMIN', 'SUPER_ADMIN');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.meal_type as enum ('BREAKFAST', 'LUNCH', 'SNACKS', 'DINNER');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.rsvp_status as enum ('OPT_IN', 'OPT_OUT');
exception
  when duplicate_object then null;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------------
create table if not exists public.dining_halls (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text unique not null,
  location text,
  capacity integer not null default 300 check (capacity > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text not null,
  roll_number text unique,
  role public.user_role not null default 'STUDENT',
  default_hall_id uuid references public.dining_halls(id),
  managed_hall_id uuid references public.dining_halls(id),
  created_at timestamptz not null default now(),
  constraint users_student_default_hall_chk
    check (role <> 'STUDENT' or default_hall_id is not null),
  constraint users_hall_admin_managed_hall_chk
    check (role <> 'HALL_ADMIN' or managed_hall_id is not null)
);

create table if not exists public.meals (
  id uuid primary key default gen_random_uuid(),
  hall_id uuid not null references public.dining_halls(id) on delete cascade,
  meal_date date not null,
  meal_type public.meal_type not null,
  main_course text not null,
  sides text not null default '',
  dietary_tags text[] not null default '{}',
  cutoff_at timestamptz not null,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint meals_hall_date_type_unique unique (hall_id, meal_date, meal_type)
);

create table if not exists public.meal_rsvps (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.users(id) on delete cascade,
  meal_id uuid not null references public.meals(id) on delete cascade,
  hall_id uuid not null references public.dining_halls(id),
  meal_date date not null,
  meal_type public.meal_type not null,
  status public.rsvp_status not null,
  updated_at timestamptz not null default now(),
  constraint meal_rsvps_student_date_type_unique unique (student_id, meal_date, meal_type)
);

create table if not exists public.waste_logs (
  id uuid primary key default gen_random_uuid(),
  meal_id uuid unique not null references public.meals(id) on delete cascade,
  hall_id uuid not null references public.dining_halls(id),
  prepared_kg numeric(8,2) not null check (prepared_kg >= 0),
  wasted_kg numeric(8,2) not null check (wasted_kg >= 0 and wasted_kg <= prepared_kg),
  waste_pct numeric(5,2) generated always as (
    case
      when prepared_kg > 0 then round((wasted_kg / prepared_kg) * 100, 2)
      else 0
    end
  ) stored,
  notes text,
  logged_by uuid references public.users(id) on delete set null,
  logged_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 3. Indexes
-- ---------------------------------------------------------------------------
create index if not exists idx_meals_date_hall_type
  on public.meals (meal_date, hall_id, meal_type);

create index if not exists idx_meals_cutoff_at
  on public.meals (cutoff_at);

create index if not exists idx_meal_rsvps_meal_status
  on public.meal_rsvps (meal_id, status);

create index if not exists idx_meal_rsvps_hall_date_type
  on public.meal_rsvps (hall_id, meal_date, meal_type);

create index if not exists idx_meal_rsvps_student_date
  on public.meal_rsvps (student_id, meal_date desc);

create index if not exists idx_waste_logs_hall_logged_at
  on public.waste_logs (hall_id, logged_at desc);

-- ---------------------------------------------------------------------------
-- 4. Updated-at triggers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_meals_set_updated_at on public.meals;
create trigger trg_meals_set_updated_at
  before update on public.meals
  for each row execute function public.set_updated_at();

drop trigger if exists trg_meal_rsvps_set_updated_at on public.meal_rsvps;
create trigger trg_meal_rsvps_set_updated_at
  before update on public.meal_rsvps
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 5. RLS helper functions (avoids recursive policy lookups on public.users)
-- ---------------------------------------------------------------------------
create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.users where id = auth.uid();
$$;

create or replace function public.current_managed_hall_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select managed_hall_id from public.users where id = auth.uid();
$$;

revoke all on function public.current_user_role() from public;
grant execute on function public.current_user_role() to authenticated;

revoke all on function public.current_managed_hall_id() from public;
grant execute on function public.current_managed_hall_id() to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Row Level Security Policies
-- ---------------------------------------------------------------------------
alter table public.dining_halls enable row level security;
alter table public.users enable row level security;
alter table public.meals enable row level security;
alter table public.meal_rsvps enable row level security;
alter table public.waste_logs enable row level security;

-- dining_halls: readable by all authenticated users; writable by SUPER_ADMIN
drop policy if exists dining_halls_select_authenticated on public.dining_halls;
create policy dining_halls_select_authenticated
  on public.dining_halls for select
  to authenticated
  using (true);

drop policy if exists dining_halls_insert_super_admin on public.dining_halls;
create policy dining_halls_insert_super_admin
  on public.dining_halls for insert
  to authenticated
  with check (public.current_user_role() = 'SUPER_ADMIN');

drop policy if exists dining_halls_update_super_admin on public.dining_halls;
create policy dining_halls_update_super_admin
  on public.dining_halls for update
  to authenticated
  using (public.current_user_role() = 'SUPER_ADMIN')
  with check (public.current_user_role() = 'SUPER_ADMIN');

drop policy if exists dining_halls_delete_super_admin on public.dining_halls;
create policy dining_halls_delete_super_admin
  on public.dining_halls for delete
  to authenticated
  using (public.current_user_role() = 'SUPER_ADMIN');

-- users: self read; HALL_ADMIN can read students (for resident/guest splits); SUPER_ADMIN full access
drop policy if exists users_select_scoped on public.users;
create policy users_select_scoped
  on public.users for select
  to authenticated
  using (
    id = auth.uid()
    or public.current_user_role() = 'SUPER_ADMIN'
    or (public.current_user_role() = 'HALL_ADMIN' and role = 'STUDENT')
  );

drop policy if exists users_write_super_admin on public.users;
create policy users_write_super_admin
  on public.users for all
  to authenticated
  using (public.current_user_role() = 'SUPER_ADMIN')
  with check (public.current_user_role() = 'SUPER_ADMIN');

-- meals: readable by authenticated; writable by HALL_ADMIN (own hall) or SUPER_ADMIN
drop policy if exists meals_select_authenticated on public.meals;
create policy meals_select_authenticated
  on public.meals for select
  to authenticated
  using (true);

drop policy if exists meals_insert_admin on public.meals;
create policy meals_insert_admin
  on public.meals for insert
  to authenticated
  with check (
    public.current_user_role() = 'SUPER_ADMIN'
    or (
      public.current_user_role() = 'HALL_ADMIN'
      and hall_id = public.current_managed_hall_id()
    )
  );

drop policy if exists meals_update_admin on public.meals;
create policy meals_update_admin
  on public.meals for update
  to authenticated
  using (
    public.current_user_role() = 'SUPER_ADMIN'
    or (
      public.current_user_role() = 'HALL_ADMIN'
      and hall_id = public.current_managed_hall_id()
    )
  )
  with check (
    public.current_user_role() = 'SUPER_ADMIN'
    or (
      public.current_user_role() = 'HALL_ADMIN'
      and hall_id = public.current_managed_hall_id()
    )
  );

drop policy if exists meals_delete_admin on public.meals;
create policy meals_delete_admin
  on public.meals for delete
  to authenticated
  using (
    public.current_user_role() = 'SUPER_ADMIN'
    or (
      public.current_user_role() = 'HALL_ADMIN'
      and hall_id = public.current_managed_hall_id()
    )
  );

-- meal_rsvps: students read own; HALL_ADMIN reads own hall; SUPER_ADMIN reads all.
-- No direct client write policies: writes go through public.upsert_meal_rsvp() RPC.
drop policy if exists meal_rsvps_select_scoped on public.meal_rsvps;
create policy meal_rsvps_select_scoped
  on public.meal_rsvps for select
  to authenticated
  using (
    student_id = auth.uid()
    or public.current_user_role() = 'SUPER_ADMIN'
    or (
      public.current_user_role() = 'HALL_ADMIN'
      and hall_id = public.current_managed_hall_id()
    )
  );

-- waste_logs: HALL_ADMIN (own hall) and SUPER_ADMIN read/write
drop policy if exists waste_logs_select_admin on public.waste_logs;
create policy waste_logs_select_admin
  on public.waste_logs for select
  to authenticated
  using (
    public.current_user_role() = 'SUPER_ADMIN'
    or (
      public.current_user_role() = 'HALL_ADMIN'
      and hall_id = public.current_managed_hall_id()
    )
  );

drop policy if exists waste_logs_insert_admin on public.waste_logs;
create policy waste_logs_insert_admin
  on public.waste_logs for insert
  to authenticated
  with check (
    public.current_user_role() = 'SUPER_ADMIN'
    or (
      public.current_user_role() = 'HALL_ADMIN'
      and hall_id = public.current_managed_hall_id()
    )
  );

drop policy if exists waste_logs_update_admin on public.waste_logs;
create policy waste_logs_update_admin
  on public.waste_logs for update
  to authenticated
  using (
    public.current_user_role() = 'SUPER_ADMIN'
    or (
      public.current_user_role() = 'HALL_ADMIN'
      and hall_id = public.current_managed_hall_id()
    )
  )
  with check (
    public.current_user_role() = 'SUPER_ADMIN'
    or (
      public.current_user_role() = 'HALL_ADMIN'
      and hall_id = public.current_managed_hall_id()
    )
  );

drop policy if exists waste_logs_delete_admin on public.waste_logs;
create policy waste_logs_delete_admin
  on public.waste_logs for delete
  to authenticated
  using (
    public.current_user_role() = 'SUPER_ADMIN'
    or (
      public.current_user_role() = 'HALL_ADMIN'
      and hall_id = public.current_managed_hall_id()
    )
  );

-- ---------------------------------------------------------------------------
-- 7. Atomic RSVP RPC (Single source of truth for cutoff & hall derivation)
-- ---------------------------------------------------------------------------
create or replace function public.upsert_meal_rsvp(
  p_meal_id uuid,
  p_status public.rsvp_status
)
returns public.meal_rsvps
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_role public.user_role;
  v_meal public.meals%rowtype;
  v_result public.meal_rsvps%rowtype;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'UNAUTHORIZED' using errcode = '28000';
  end if;

  select role into v_role
  from public.users
  where id = v_user_id;

  if v_role is distinct from 'STUDENT' then
    raise exception 'FORBIDDEN_ROLE' using errcode = '42501';
  end if;

  select * into v_meal
  from public.meals
  where id = p_meal_id;

  if not found then
    raise exception 'MEAL_NOT_FOUND' using errcode = 'P0002';
  end if;

  if now() >= v_meal.cutoff_at then
    raise exception 'CUTOFF_PASSED' using errcode = 'P0001';
  end if;

  insert into public.meal_rsvps (
    student_id,
    meal_id,
    hall_id,
    meal_date,
    meal_type,
    status,
    updated_at
  )
  values (
    v_user_id,
    v_meal.id,
    v_meal.hall_id,
    v_meal.meal_date,
    v_meal.meal_type,
    p_status,
    now()
  )
  on conflict (student_id, meal_date, meal_type)
  do update set
    meal_id = excluded.meal_id,
    hall_id = excluded.hall_id,
    status = excluded.status,
    updated_at = now()
  returning * into v_result;

  return v_result;
end;
$$;

revoke all on function public.upsert_meal_rsvp(uuid, public.rsvp_status) from public;
grant execute on function public.upsert_meal_rsvp(uuid, public.rsvp_status) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Explicit table grants (defense-in-depth alongside RLS)
-- ---------------------------------------------------------------------------
grant usage on schema public to authenticated, service_role;

grant all on table
  public.dining_halls,
  public.users,
  public.meals,
  public.meal_rsvps,
  public.waste_logs
to service_role;

revoke all on table
  public.dining_halls,
  public.users,
  public.meals,
  public.meal_rsvps,
  public.waste_logs
from anon;

grant select, insert, update, delete on table public.dining_halls to authenticated;
grant select, insert, update, delete on table public.users to authenticated;
grant select, insert, update, delete on table public.meals to authenticated;
revoke insert, update, delete on table public.meal_rsvps from authenticated;
grant select on table public.meal_rsvps to authenticated;
grant select, insert, update, delete on table public.waste_logs to authenticated;

-- ---------------------------------------------------------------------------
-- 9. Headcount aggregation view (server/service_role only; no direct client access)
--    With security_invoker = true, direct client access would return misleading
--    partial/zero counts under meal_rsvps RLS. Clients call get_meal_headcounts().
-- ---------------------------------------------------------------------------
create or replace view public.meal_headcounts
with (security_invoker = true)
as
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
group by m.id, m.hall_id, m.meal_date, m.meal_type, m.cutoff_at;

revoke all on public.meal_headcounts from public;
revoke all on public.meal_headcounts from anon;
revoke all on public.meal_headcounts from authenticated;
grant select on public.meal_headcounts to service_role;

-- ---------------------------------------------------------------------------
-- 10. Role- & hall-guarded RPC for accurate kitchen headcounts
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
