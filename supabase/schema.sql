-- =============================================================================
-- Urlaubsplaner Supabase Database Schema
-- Idempotent, Security-Hardened, Multi-Trip Ready Schema
-- Pre-seeded with Silvester 2026/27 (2026-12-30 to 2027-01-03)
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Table: public.profiles
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  username text not null,
  role text not null default 'member' check (role in ('admin', 'member')),
  avatar_color text default '#234236',
  avatar_url text default '',
  updated_at timestamptz default now()
);

-- -----------------------------------------------------------------------------
-- 2. Table: public.trips & public.trip_members (Multi-Trip Foundation)
-- -----------------------------------------------------------------------------
create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subtitle text default '',
  start_date date not null,
  end_date date not null,
  location text default '',
  accommodation_url text default '',
  accommodation_info text default '',
  cover_image_url text default '',
  pinned_notes text default '',
  invite_code text default '',
  czk_rate numeric(8,2) not null default 25.00,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz default now()
);

create table if not exists public.trip_members (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  joined_at timestamptz default now(),
  unique(trip_id, user_id)
);

-- -----------------------------------------------------------------------------
-- 3. Planning Tables (scoped by trip_id)
-- -----------------------------------------------------------------------------
create table if not exists public.meals (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  title text not null,
  planned_day date,
  cook_ids uuid[] not null default '{}',
  notes text default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz default now()
);

create table if not exists public.bring_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  category text not null default 'other' check (category in ('cooking', 'food', 'tech', 'games', 'other')),
  title text not null,
  quantity text default '',
  notes text default '',
  assigned_to uuid references public.profiles(id) on delete set null,
  assigned_label text default '',
  assigned_to_ids uuid[] not null default '{}',
  assigned_labels text[] not null default '{}',
  status text not null default 'open' check (status in ('open', 'claimed', 'packed')),
  meal_id uuid references public.meals(id) on delete set null,
  game_type text check (game_type is null or game_type in ('board', 'card', 'switch', 'other')),
  game_players text default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz default now()
);

create table if not exists public.personal_packing_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  category text default 'Allgemein',
  checked boolean not null default false,
  created_at timestamptz default now()
);

create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  title text not null,
  category text not null default 'other' check (category in ('party', 'daytrip', 'outdoor', 'games', 'wellness', 'other')),
  planned_day date,
  status text not null default 'idea' check (status in ('idea', 'planned', 'done')),
  notes text default '',
  votes jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz default now()
);

create table if not exists public.cars (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  driver_id uuid references public.profiles(id) on delete set null,
  driver_label text not null,
  seats_total int not null default 5 check (seats_total >= 1 and seats_total <= 12),
  departure_info text default '',
  trunk_notes text default '',
  passenger_ids uuid[] not null default '{}',
  passenger_labels text[] not null default '{}',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz default now()
);

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  title text not null,
  details text default '',
  answer text default '',
  status text not null default 'open' check (status in ('open', 'resolved')),
  assigned_to uuid references public.profiles(id) on delete set null,
  assigned_label text default '',
  created_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz default now(),
  created_at timestamptz default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  title text not null,
  original_amount numeric(10,2) not null check (original_amount >= 0),
  currency text not null default 'EUR' check (currency in ('EUR', 'CZK')),
  amount_eur numeric(10,2) not null check (amount_eur >= 0),
  paid_by uuid references public.profiles(id) on delete set null,
  paid_by_label text default '',
  split_between uuid[] not null default '{}',
  expense_date date not null default current_date,
  settled boolean not null default false,
  notes text default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz default now()
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  entity_type text not null check (entity_type in ('activity', 'question', 'meal', 'bring_item')),
  entity_id uuid not null,
  author_id uuid references public.profiles(id) on delete set null,
  author_name text not null,
  body text not null,
  created_at timestamptz default now()
);

create table if not exists public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  title text not null,
  quantity text not null default '',
  category text not null default 'other',
  notes text not null default '',
  checked boolean not null default false,
  checked_by uuid references public.profiles(id) on delete set null,
  checked_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 4. Performance Indexes
-- -----------------------------------------------------------------------------
create index if not exists idx_trip_members_trip_id on public.trip_members(trip_id);
create index if not exists idx_trip_members_user_id on public.trip_members(user_id);
create index if not exists idx_meals_trip_id on public.meals(trip_id);
create index if not exists idx_bring_items_trip_id on public.bring_items(trip_id);
create index if not exists idx_bring_items_meal_id on public.bring_items(meal_id);
create index if not exists idx_personal_packing_trip_user on public.personal_packing_items(trip_id, user_id);
create index if not exists idx_activities_trip_id on public.activities(trip_id);
create index if not exists idx_cars_trip_id on public.cars(trip_id);
create index if not exists idx_questions_trip_id on public.questions(trip_id);
create index if not exists idx_expenses_trip_id on public.expenses(trip_id);
create index if not exists idx_comments_trip_entity on public.comments(trip_id, entity_type, entity_id);
create index if not exists idx_shopping_items_trip_id on public.shopping_items(trip_id);
create index if not exists idx_shopping_items_trip_checked on public.shopping_items(trip_id, checked);

-- -----------------------------------------------------------------------------
-- 5. Authorization Helper Functions
-- -----------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

create or replace function public.is_trip_member(p_trip_id uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.trip_members
    where trip_id = p_trip_id
      and user_id = (select auth.uid())
  ) or public.is_admin();
$$;

revoke all on function public.is_trip_member(uuid) from public, anon;
grant execute on function public.is_trip_member(uuid) to authenticated;

create or replace function public.is_trip_admin(p_trip_id uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.trip_members
    where trip_id = p_trip_id
      and user_id = (select auth.uid())
      and role = 'admin'
  ) or public.is_admin();
$$;

revoke all on function public.is_trip_admin(uuid) from public, anon;
grant execute on function public.is_trip_admin(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 6. Auth Triggers (Auto-Confirm & User Registration + Default Trip Membership)
-- -----------------------------------------------------------------------------
create or replace function public.auto_confirm_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.email_confirmed_at := coalesce(new.email_confirmed_at, now());
  return new;
end;
$$;

revoke all on function public.auto_confirm_user() from public, anon, authenticated;

drop trigger if exists before_auth_user_created on auth.users;
create trigger before_auth_user_created
  before insert on auth.users
  for each row execute function public.auto_confirm_user();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_assigned_role text;
  v_invite_code text;
  v_trip_id uuid;
begin
  if not exists (select 1 from public.profiles) then
    v_assigned_role := 'admin';
  else
    v_assigned_role := 'member';
  end if;

  insert into public.profiles (id, email, username, role)
  values (
    new.id,
    new.email,
    coalesce(nullif(trim(new.raw_user_meta_data->>'username'), ''), split_part(new.email, '@', 1)),
    v_assigned_role
  )
  on conflict (id) do update set
    email = excluded.email,
    username = coalesce(nullif(public.profiles.username, ''), excluded.username);

  v_invite_code := lower(trim(coalesce(new.raw_user_meta_data->>'invite_code', '')));

  if v_invite_code <> '' then
    select id into v_trip_id
    from public.trips
    where lower(trim(coalesce(invite_code, ''))) = v_invite_code
    order by created_at asc
    limit 1;
  end if;

  if v_trip_id is null then
    select id into v_trip_id
    from public.trips
    where coalesce(trim(invite_code), '') = '' or v_assigned_role = 'admin'
    order by created_at asc
    limit 1;
  end if;

  if v_trip_id is not null then
    insert into public.trip_members (trip_id, user_id, role)
    values (v_trip_id, new.id, v_assigned_role)
    on conflict (trip_id, user_id) do nothing;
  end if;

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.prevent_profile_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role is distinct from old.role and (select auth.uid()) is not null then
    new.role := old.role;
  end if;
  return new;
end;
$$;

revoke all on function public.prevent_profile_role_escalation() from public, anon, authenticated;

drop trigger if exists before_profile_role_update on public.profiles;
create trigger before_profile_role_update
  before update on public.profiles
  for each row execute function public.prevent_profile_role_escalation();

-- -----------------------------------------------------------------------------
-- 7. Grants & Row Level Security (RLS)
-- -----------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.trips to authenticated;
grant select, insert, update, delete on public.trip_members to authenticated;
grant select, insert, update, delete on public.meals to authenticated;
grant select, insert, update, delete on public.bring_items to authenticated;
grant select, insert, update, delete on public.personal_packing_items to authenticated;
grant select, insert, update, delete on public.activities to authenticated;
grant select, insert, update, delete on public.cars to authenticated;
grant select, insert, update, delete on public.questions to authenticated;
grant select, insert, update, delete on public.expenses to authenticated;
grant select, insert, update, delete on public.comments to authenticated;
grant select, insert, update, delete on public.shopping_items to authenticated;

alter table public.profiles enable row level security;
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.meals enable row level security;
alter table public.bring_items enable row level security;
alter table public.personal_packing_items enable row level security;
alter table public.activities enable row level security;
alter table public.cars enable row level security;
alter table public.questions enable row level security;
alter table public.expenses enable row level security;
alter table public.comments enable row level security;
alter table public.shopping_items enable row level security;

-- Profiles
drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles for select to authenticated
  using ((select auth.uid()) is not null);

drop policy if exists "profiles_insert" on public.profiles;
create policy "profiles_insert" on public.profiles for insert to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "profiles_update" on public.profiles;
create policy "profiles_update" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id or public.is_admin())
  with check ((select auth.uid()) = id or public.is_admin());

-- Trips
drop policy if exists "trips_select" on public.trips;
create policy "trips_select" on public.trips for select to authenticated
  using (public.is_trip_member(id));

drop policy if exists "trips_insert" on public.trips;
create policy "trips_insert" on public.trips for insert to authenticated
  with check ((select auth.uid()) is not null);

drop policy if exists "trips_update" on public.trips;
create policy "trips_update" on public.trips for update to authenticated
  using (public.is_trip_admin(id))
  with check (public.is_trip_admin(id));

drop policy if exists "trips_delete" on public.trips;
create policy "trips_delete" on public.trips for delete to authenticated
  using (public.is_trip_admin(id));

-- Trip Members
drop policy if exists "trip_members_select" on public.trip_members;
create policy "trip_members_select" on public.trip_members for select to authenticated
  using (public.is_trip_member(trip_id));

drop policy if exists "trip_members_insert" on public.trip_members;
create policy "trip_members_insert" on public.trip_members for insert to authenticated
  with check (public.is_trip_admin(trip_id));

drop policy if exists "trip_members_update" on public.trip_members;
create policy "trip_members_update" on public.trip_members for update to authenticated
  using (public.is_trip_admin(trip_id))
  with check (public.is_trip_admin(trip_id));

drop policy if exists "trip_members_delete" on public.trip_members;
create policy "trip_members_delete" on public.trip_members for delete to authenticated
  using (public.is_trip_admin(trip_id) or user_id = (select auth.uid()));

-- Shared Collaborative Trip Tables (meals, bring_items, activities, cars, questions, expenses, comments)
-- Members can read, insert & update within their trip; creators or trip/global admins can delete.
do $$
declare
  tbl text;
begin
  foreach tbl in array array['meals', 'bring_items', 'activities', 'cars', 'questions', 'expenses', 'comments'] loop
    execute format('drop policy if exists "%1$s_select" on public.%1$s', tbl);
    execute format('create policy "%1$s_select" on public.%1$s for select to authenticated using (public.is_trip_member(trip_id))', tbl);

    execute format('drop policy if exists "%1$s_insert" on public.%1$s', tbl);
    execute format('create policy "%1$s_insert" on public.%1$s for insert to authenticated with check (public.is_trip_member(trip_id))', tbl);

    execute format('drop policy if exists "%1$s_update" on public.%1$s', tbl);
    execute format('create policy "%1$s_update" on public.%1$s for update to authenticated using (public.is_trip_member(trip_id)) with check (public.is_trip_member(trip_id))', tbl);

    execute format('drop policy if exists "%1$s_delete" on public.%1$s', tbl);
    if tbl = 'comments' then
      execute format('create policy "%1$s_delete" on public.%1$s for delete to authenticated using (public.is_trip_member(trip_id) and (author_id = (select auth.uid()) or public.is_trip_admin(trip_id)))', tbl);
    else
      execute format('create policy "%1$s_delete" on public.%1$s for delete to authenticated using (public.is_trip_member(trip_id) and (created_by = (select auth.uid()) or created_by is null or public.is_trip_admin(trip_id)))', tbl);
    end if;
  end loop;
end;
$$;

-- Personal Packing Items (strictly private per user)
drop policy if exists "personal_packing_select" on public.personal_packing_items;
create policy "personal_packing_select" on public.personal_packing_items for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "personal_packing_insert" on public.personal_packing_items;
create policy "personal_packing_insert" on public.personal_packing_items for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_trip_member(trip_id));

drop policy if exists "personal_packing_update" on public.personal_packing_items;
create policy "personal_packing_update" on public.personal_packing_items for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "personal_packing_delete" on public.personal_packing_items;
create policy "personal_packing_delete" on public.personal_packing_items for delete to authenticated
  using (user_id = (select auth.uid()));

-- Shopping Items (collaborative per trip)
drop policy if exists "shopping_items_select" on public.shopping_items;
create policy "shopping_items_select" on public.shopping_items for select to authenticated
  using (public.is_trip_member(trip_id));

drop policy if exists "shopping_items_insert" on public.shopping_items;
create policy "shopping_items_insert" on public.shopping_items for insert to authenticated
  with check (public.is_trip_member(trip_id));

drop policy if exists "shopping_items_update" on public.shopping_items;
create policy "shopping_items_update" on public.shopping_items for update to authenticated
  using (public.is_trip_member(trip_id))
  with check (public.is_trip_member(trip_id));

drop policy if exists "shopping_items_delete" on public.shopping_items;
create policy "shopping_items_delete" on public.shopping_items for delete to authenticated
  using (public.is_trip_member(trip_id));

-- -----------------------------------------------------------------------------
-- 8. Security-Hardened RPCs
-- -----------------------------------------------------------------------------
create or replace function public.validate_invite_code(p_code text)
returns boolean
language plpgsql
security definer
stable
set search_path = ''
as $$
declare
  v_clean text;
  v_requires_code boolean;
begin
  v_clean := lower(trim(coalesce(p_code, '')));

  -- First user ever can always register without invite code
  if not exists (select 1 from public.profiles) then
    return true;
  end if;

  -- Check if any trip has an invite code set
  select exists (
    select 1 from public.trips where coalesce(trim(invite_code), '') <> ''
  ) into v_requires_code;

  if not v_requires_code then
    return true;
  end if;

  if v_clean = '' then
    return false;
  end if;

  return exists (
    select 1
    from public.trips
    where lower(trim(coalesce(invite_code, ''))) = v_clean
  );
end;
$$;

revoke all on function public.validate_invite_code(text) from public;
grant execute on function public.validate_invite_code(text) to anon, authenticated;

create or replace function public.join_trip_by_code(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_clean text;
  v_trip_id uuid;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Nicht authentifiziert.';
  end if;

  v_clean := lower(trim(coalesce(p_code, '')));
  if v_clean = '' then
    raise exception 'Bitte gib einen Einladungscode ein.';
  end if;

  select id into v_trip_id
  from public.trips
  where lower(trim(coalesce(invite_code, ''))) = v_clean
  limit 1;

  if v_trip_id is null then
    raise exception 'Kein Trip mit diesem Einladungscode gefunden.';
  end if;

  insert into public.trip_members (trip_id, user_id, role)
  values (v_trip_id, v_uid, 'member')
  on conflict (trip_id, user_id) do nothing;

  return v_trip_id;
end;
$$;

revoke all on function public.join_trip_by_code(text) from public, anon;
grant execute on function public.join_trip_by_code(text) to authenticated;

create or replace function public.create_trip(
  p_title text,
  p_subtitle text,
  p_start_date date,
  p_end_date date,
  p_location text,
  p_invite_code text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_trip_id uuid;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Nicht authentifiziert.';
  end if;

  insert into public.trips (title, subtitle, start_date, end_date, location, invite_code, created_by)
  values (
    trim(p_title),
    coalesce(trim(p_subtitle), ''),
    p_start_date,
    p_end_date,
    coalesce(trim(p_location), ''),
    coalesce(trim(p_invite_code), ''),
    v_uid
  )
  returning id into v_trip_id;

  insert into public.trip_members (trip_id, user_id, role)
  values (v_trip_id, v_uid, 'admin')
  on conflict (trip_id, user_id) do nothing;

  return v_trip_id;
end;
$$;

revoke all on function public.create_trip(text, text, date, date, text, text) from public, anon;
grant execute on function public.create_trip(text, text, date, date, text, text) to authenticated;

create or replace function public.vote_activity(p_activity_id uuid, p_vote text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_trip_id uuid;
  v_votes jsonb;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Nicht authentifiziert.';
  end if;

  if p_vote not in ('yes', 'maybe', 'no', 'clear') then
    raise exception 'Ungültige Stimme.';
  end if;

  select trip_id into v_trip_id
  from public.activities
  where id = p_activity_id;

  if not found or not public.is_trip_member(v_trip_id) then
    raise exception 'Aktivität nicht gefunden oder kein Zugriff.';
  end if;

  if p_vote = 'clear' then
    update public.activities
    set votes = coalesce(votes, '{}'::jsonb) - v_uid::text
    where id = p_activity_id
    returning votes into v_votes;
  else
    update public.activities
    set votes = jsonb_set(coalesce(votes, '{}'::jsonb), array[v_uid::text], to_jsonb(p_vote), true)
    where id = p_activity_id
    returning votes into v_votes;
  end if;

  return v_votes;
end;
$$;

revoke all on function public.vote_activity(uuid, text) from public, anon;
grant execute on function public.vote_activity(uuid, text) to authenticated;

create or replace function public.toggle_car_seat(p_car_id uuid)
returns uuid[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_car public.cars%rowtype;
  v_next uuid[];
  v_occupied int;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Nicht authentifiziert.';
  end if;

  select * into v_car
  from public.cars
  where id = p_car_id;

  if not found or not public.is_trip_member(v_car.trip_id) then
    raise exception 'Auto nicht gefunden oder kein Zugriff.';
  end if;

  if v_uid = any(v_car.passenger_ids) then
    v_next := array_remove(v_car.passenger_ids, v_uid);
  else
    -- Seats available for passengers = seats_total - 1 (driver occupies 1 seat)
    v_occupied := coalesce(array_length(v_car.passenger_ids, 1), 0) + coalesce(array_length(v_car.passenger_labels, 1), 0);
    if v_occupied >= greatest(0, v_car.seats_total - 1) then
      raise exception 'In diesem Auto sind leider keine Plätze mehr frei.';
    end if;
    v_next := array_append(coalesce(v_car.passenger_ids, '{}'), v_uid);
  end if;

  update public.cars
  set passenger_ids = v_next
  where id = p_car_id;

  return v_next;
end;
$$;

revoke all on function public.toggle_car_seat(uuid) from public, anon;
grant execute on function public.toggle_car_seat(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 9. Supabase Realtime Publication (Idempotent)
-- -----------------------------------------------------------------------------
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'profiles', 'trips', 'trip_members', 'meals', 'bring_items',
    'activities', 'cars', 'questions', 'expenses', 'comments',
    'polls', 'trip_photos', 'shopping_items'
  ] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    exception when duplicate_object or undefined_object then
      null;
    end;
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- 10. Initial Seed Data: Silvester 2026/27 (30.12.2026 - 03.01.2027)
-- -----------------------------------------------------------------------------
do $$
declare
  v_trip_id uuid;
begin
  if not exists (select 1 from public.trips) then
    insert into public.trips (title, subtitle, start_date, end_date, location, pinned_notes, invite_code, czk_rate)
    values (
      'Silvester 2026/27',
      'Tschechien · Gruppenhaus',
      date '2026-12-30',
      date '2027-01-03',
      'Tschechien',
      'Dresscode: Schick für Silvester und Cider-Abend',
      'silvester26',
      25.00
    )
    returning id into v_trip_id;

    insert into public.meals (trip_id, title, planned_day, notes)
    values
      (v_trip_id, 'Raclette', date '2026-12-31', 'Silvesterabend'),
      (v_trip_id, 'Chili con Carne', null, ''),
      (v_trip_id, 'Burger', null, ''),
      (v_trip_id, 'Nudeln', null, ''),
      (v_trip_id, 'Ramen', null, '');

    insert into public.bring_items (trip_id, category, title, notes, assigned_label, status, game_type, game_players)
    values
      (v_trip_id, 'cooking', 'Pfannen', '', '', 'open', null, ''),
      (v_trip_id, 'cooking', 'Messer', '', '', 'open', null, ''),
      (v_trip_id, 'cooking', 'Grilltisch', '', '', 'open', null, ''),
      (v_trip_id, 'cooking', 'Verlängerungskabel & Mehrfachstecker', '', '', 'open', null, ''),
      (v_trip_id, 'cooking', 'Müllbeutel & Geschirrtücher', '', '', 'open', null, ''),
      (v_trip_id, 'cooking', 'Schwämme & Spüli', '', '', 'open', null, ''),
      (v_trip_id, 'tech', 'Musikbox', '', 'Paul', 'claimed', null, ''),
      (v_trip_id, 'tech', 'Beamer', 'Mit Oli abklären', 'Oli', 'open', null, ''),
      (v_trip_id, 'food', 'Cider für schicken Cider-Abend', '', '', 'open', null, ''),
      (v_trip_id, 'games', 'Nintendo Switch + Controller & Spiele', '', '', 'open', 'switch', '2–8'),
      (v_trip_id, 'games', 'Krimidinner-Set', '', '', 'open', 'board', '6–10');

    insert into public.activities (trip_id, title, category, planned_day, status, notes)
    values
      (v_trip_id, 'Schickes Cider', 'party', null, 'idea', 'Dresscode: schick'),
      (v_trip_id, 'Schickes Silvester + Saufen', 'party', date '2026-12-31', 'planned', 'Dresscode: schick'),
      (v_trip_id, 'Prag Daytrip', 'daytrip', null, 'idea', ''),
      (v_trip_id, 'Skifahren', 'outdoor', null, 'idea', ''),
      (v_trip_id, 'Spieleabend', 'games', null, 'idea', ''),
      (v_trip_id, 'Switchspiele', 'games', null, 'idea', ''),
      (v_trip_id, 'Burg 1 oder 2 besuchen', 'daytrip', null, 'idea', 'Entscheidung über Abstimmung'),
      (v_trip_id, 'Stadt Tábor oder Pelhřimov besuchen', 'daytrip', null, 'idea', 'Entscheidung über Abstimmung'),
      (v_trip_id, 'Sauna', 'wellness', null, 'idea', ''),
      (v_trip_id, 'Krimidinner', 'games', null, 'idea', '');

    insert into public.cars (trip_id, driver_label, seats_total, trunk_notes)
    values
      (v_trip_id, 'Pawel', 5, ''),
      (v_trip_id, 'Paul', 5, 'Platz für Musikbox / Gepäck');

    insert into public.questions (trip_id, title, details, status, assigned_label)
    values
      (v_trip_id, 'Küchenequipment', 'Was ist vor Ort vorhanden (Töpfe, Pfannen, Backofen, Geschirr)?', 'open', ''),
      (v_trip_id, 'Bettsachen', 'Sind Bettwäsche & Decken vorhanden oder selbst mitbringen?', 'open', ''),
      (v_trip_id, 'Waschsachen, Handtücher etc.', 'Werden Handtücher gestellt?', 'open', ''),
      (v_trip_id, 'Reinigungssachen', 'Was müssen wir mitbringen bzw. wie läuft die Endreinigung?', 'open', ''),
      (v_trip_id, 'Oli Beamer', 'Kann Oli den Beamer mitbringen?', 'open', 'Oli'),
      (v_trip_id, 'Geld abheben ???', 'Wie viel Bargeld (EUR / CZK) brauchen wir vor Ort?', 'open', '');
  end if;
end;
$$;


-- -----------------------------------------------------------------------------
-- 11. Polls, Trip Photos & Storage Bucket (trip-media)
-- -----------------------------------------------------------------------------
alter table public.profiles add column if not exists avatar_url text default '';
alter table public.trips add column if not exists cover_image_url text default '';
alter table public.trips add column if not exists accommodation_info text default '';

create table if not exists public.polls (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  question text not null,
  options jsonb not null default '[]'::jsonb,
  multiple_choice boolean not null default false,
  votes jsonb not null default '{}'::jsonb,
  closed boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz default now()
);

create index if not exists idx_polls_trip_id on public.polls(trip_id);
grant select, insert, update, delete on public.polls to authenticated;
alter table public.polls enable row level security;

drop policy if exists "polls_select" on public.polls;
create policy "polls_select" on public.polls for select to authenticated using (public.is_trip_member(trip_id));
drop policy if exists "polls_insert" on public.polls;
create policy "polls_insert" on public.polls for insert to authenticated with check (public.is_trip_member(trip_id));
drop policy if exists "polls_update" on public.polls;
create policy "polls_update" on public.polls for update to authenticated using (public.is_trip_member(trip_id)) with check (public.is_trip_member(trip_id));
drop policy if exists "polls_delete" on public.polls;
create policy "polls_delete" on public.polls for delete to authenticated using (public.is_trip_member(trip_id) and (created_by = (select auth.uid()) or created_by is null or public.is_trip_admin(trip_id)));

create or replace function public.vote_poll(p_poll_id uuid, p_option_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_poll public.polls%rowtype;
  v_curr jsonb;
  v_next jsonb;
  v_votes jsonb;
begin
  v_uid := (select auth.uid());
  if v_uid is null then raise exception 'Nicht authentifiziert.'; end if;
  select * into v_poll from public.polls where id = p_poll_id;
  if not found or not public.is_trip_member(v_poll.trip_id) then raise exception 'Umfrage nicht gefunden.'; end if;
  if v_poll.closed then raise exception 'Diese Umfrage ist bereits geschlossen.'; end if;

  v_curr := coalesce(v_poll.votes -> v_uid::text, '[]'::jsonb);
  if jsonb_typeof(v_curr) <> 'array' then v_curr := '[]'::jsonb; end if;

  if v_poll.multiple_choice then
    if exists (select 1 from jsonb_array_elements_text(v_curr) as elem where elem = p_option_id) then
      select coalesce(jsonb_agg(elem), '[]'::jsonb) into v_next from jsonb_array_elements_text(v_curr) as elem where elem <> p_option_id;
    else
      v_next := v_curr || jsonb_build_array(p_option_id);
    end if;
  else
    if exists (select 1 from jsonb_array_elements_text(v_curr) as elem where elem = p_option_id) then
      v_next := '[]'::jsonb;
    else
      v_next := jsonb_build_array(p_option_id);
    end if;
  end if;

  update public.polls set votes = jsonb_set(coalesce(votes, '{}'::jsonb), array[v_uid::text], v_next, true)
  where id = p_poll_id returning votes into v_votes;
  return v_votes;
end;
$$;

revoke all on function public.vote_poll(uuid, text) from public, anon;
grant execute on function public.vote_poll(uuid, text) to authenticated;

create table if not exists public.trip_photos (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  image_url text not null,
  storage_path text default '',
  caption text default '',
  category text not null default 'trip' check (category in ('cabin', 'trip')),
  uploaded_by uuid references public.profiles(id) on delete set null,
  uploaded_by_name text default '',
  created_at timestamptz default now()
);

create index if not exists idx_trip_photos_trip_id on public.trip_photos(trip_id);
grant select, insert, update, delete on public.trip_photos to authenticated;
alter table public.trip_photos enable row level security;

drop policy if exists "trip_photos_select" on public.trip_photos;
create policy "trip_photos_select" on public.trip_photos for select to authenticated using (public.is_trip_member(trip_id));
drop policy if exists "trip_photos_insert" on public.trip_photos;
create policy "trip_photos_insert" on public.trip_photos for insert to authenticated with check (public.is_trip_member(trip_id));
drop policy if exists "trip_photos_update" on public.trip_photos;
create policy "trip_photos_update" on public.trip_photos for update to authenticated using (public.is_trip_member(trip_id)) with check (public.is_trip_member(trip_id));
drop policy if exists "trip_photos_delete" on public.trip_photos;
create policy "trip_photos_delete" on public.trip_photos for delete to authenticated using (public.is_trip_member(trip_id) and (uploaded_by = (select auth.uid()) or uploaded_by is null or public.is_trip_admin(trip_id)));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('trip-media', 'trip-media', true, 5242880, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public = true, file_size_limit = 5242880;

-- -----------------------------------------------------------------------------
-- 12. Multi-Person Bring Items Migration & Backfill (Idempotent)
-- -----------------------------------------------------------------------------
alter table public.bring_items add column if not exists assigned_to_ids uuid[] not null default '{}';
alter table public.bring_items add column if not exists assigned_labels text[] not null default '{}';

create index if not exists idx_bring_items_assigned_to_ids on public.bring_items using gin (assigned_to_ids);

update public.bring_items
set assigned_to_ids = array[assigned_to]
where assigned_to is not null
  and coalesce(array_length(assigned_to_ids, 1), 0) = 0;

update public.bring_items
set assigned_labels = array[trim(assigned_label)]
where assigned_to is null
  and coalesce(trim(assigned_label), '') <> ''
  and coalesce(array_length(assigned_labels, 1), 0) = 0;
