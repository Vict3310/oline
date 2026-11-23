-- Oline Industries — organisations, profiles, invites and role checks (Phase 3)
-- Depends on 0001_public_leads.sql (which creates the organisation_type enum).

create extension if not exists citext;

do $$ begin
  create type org_status as enum ('pending', 'active', 'suspended');
exception when duplicate_object then null; end $$;

do $$ begin
  create type plan as enum ('pilot', 'standard', 'enterprise');
exception when duplicate_object then null; end $$;

do $$ begin
  create type user_role as enum ('super_admin', 'oline_analyst', 'org_admin', 'analyst', 'field', 'viewer');
exception when duplicate_object then null; end $$;

create table if not exists public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  type organisation_type not null default 'other',
  status org_status not null default 'pending',
  plan plan not null default 'pilot',
  km_quota numeric(12, 2) not null default 0,
  country text not null default 'NG',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  org_id uuid references public.organisations (id) on delete set null,
  full_name text,
  phone text,
  role user_role not null default 'viewer',
  notification_prefs jsonb not null default '{}'::jsonb,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_org_idx on public.profiles (org_id);
create index if not exists profiles_role_idx on public.profiles (role);

create table if not exists public.invites (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  email citext not null,
  role user_role not null default 'field',
  token_hash text not null unique,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists invites_org_idx on public.invites (org_id, created_at desc);
create index if not exists invites_email_idx on public.invites (email);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists organisations_touch_updated_at on public.organisations;
create trigger organisations_touch_updated_at
  before update on public.organisations
  for each row execute function public.touch_updated_at();

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

-- Staff detection. SECURITY DEFINER so RLS policies on profiles can call it
-- without recursing into the profiles policies themselves.
create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role in ('super_admin', 'oline_analyst')
  );
$$;

create or replace function public.current_org_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select org_id from public.profiles where id = auth.uid();
$$;

create or replace function public.has_role(required user_role[])
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = any (required)
  );
$$;

-- True when the request is made with the service role key (server actions,
-- seed scripts, admin tooling). Guards below must not block trusted provisioning.
create or replace function public.is_service_role()
returns boolean
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
    ''
  ) = 'service_role';
$$;

create or replace function public.slugify(value text)
returns text
language sql
immutable
as $$
  select trim(both '-' from regexp_replace(lower(coalesce(value, 'org')), '[^a-z0-9]+', '-', 'g'));
$$;

-- Signup: create a pending organisation and its first org_admin profile.
-- Invited users are created by the invite server action, which passes
-- `invited: true` and writes the profile itself against an existing org.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_org_id uuid;
  v_org_name text;
  v_org_type organisation_type;
  v_slug text;
begin
  if coalesce((new.raw_user_meta_data ->> 'invited')::boolean, false) then
    return new;
  end if;

  v_org_name := nullif(trim(new.raw_user_meta_data ->> 'org_name'), '');
  if v_org_name is null then
    v_org_name := coalesce(split_part(coalesce(new.email, ''), '@', 1), 'New organisation');
  end if;

  v_org_type := coalesce(
    nullif(new.raw_user_meta_data ->> 'org_type', '')::organisation_type,
    'other'
  );

  v_slug := public.slugify(v_org_name) || '-' || substr(replace(new.id::text, '-', ''), 1, 6);

  insert into public.organisations (name, slug, type, status, plan, km_quota, country)
  values (v_org_name, v_slug, v_org_type, 'pending', 'pilot', 0, 'NG')
  returning id into v_org_id;

  insert into public.profiles (id, org_id, full_name, phone, role)
  values (
    new.id,
    v_org_id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(new.email, ''), '@', 1)),
    nullif(trim(new.raw_user_meta_data ->> 'phone'), ''),
    'org_admin'
  );

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Non-staff cannot change commercial or access fields on their organisation.
create or replace function public.guard_org_updates()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if public.is_staff() or public.is_service_role() then
    return new;
  end if;

  if new.status is distinct from old.status
     or new.plan is distinct from old.plan
     or new.km_quota is distinct from old.km_quota
     or new.type is distinct from old.type
     or new.slug is distinct from old.slug then
    raise exception 'Only Oline staff can change organisation status, plan, quota, type or slug';
  end if;

  return new;
end;
$$;

drop trigger if exists organisations_guard_updates on public.organisations;
create trigger organisations_guard_updates
  before update on public.organisations
  for each row execute function public.guard_org_updates();

-- Non-staff cannot move themselves between organisations or grant themselves
-- a role above org_admin. Org admins may change roles inside their own org.
create or replace function public.guard_profile_updates()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if public.is_staff() or public.is_service_role() then
    return new;
  end if;

  if new.org_id is distinct from old.org_id then
    raise exception 'Organisation membership cannot be changed from the client';
  end if;

  if new.role is distinct from old.role then
    if old.id = auth.uid() then
      raise exception 'You cannot change your own role';
    end if;

    if not (old.org_id = public.current_org_id() and public.has_role(array['org_admin']::user_role[])) then
      raise exception 'Only an organisation admin can change roles';
    end if;

    if new.role not in ('org_admin', 'analyst', 'field', 'viewer') then
      raise exception 'That role cannot be granted inside an organisation';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_guard_updates on public.profiles;
create trigger profiles_guard_updates
  before update on public.profiles
  for each row execute function public.guard_profile_updates();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.organisations enable row level security;
alter table public.profiles enable row level security;
alter table public.invites enable row level security;

drop policy if exists organisations_select on public.organisations;
create policy organisations_select on public.organisations
  for select to authenticated
  using (id = public.current_org_id() or public.is_staff());

drop policy if exists organisations_update on public.organisations;
create policy organisations_update on public.organisations
  for update to authenticated
  using (public.is_staff() or (id = public.current_org_id() and public.has_role(array['org_admin']::user_role[])))
  with check (public.is_staff() or (id = public.current_org_id() and public.has_role(array['org_admin']::user_role[])));

-- No insert/delete policy: organisations are created by the signup trigger and
-- deleted by staff tooling using the service role.

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_staff() or org_id = public.current_org_id());

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update to authenticated
  using (
    id = auth.uid()
    or public.is_staff()
    or (org_id = public.current_org_id() and public.has_role(array['org_admin']::user_role[]))
  )
  with check (
    id = auth.uid()
    or public.is_staff()
    or (org_id = public.current_org_id() and public.has_role(array['org_admin']::user_role[]))
  );

drop policy if exists invites_select on public.invites;
create policy invites_select on public.invites
  for select to authenticated
  using (public.is_staff() or (org_id = public.current_org_id() and public.has_role(array['org_admin']::user_role[])));

drop policy if exists invites_insert on public.invites;
create policy invites_insert on public.invites
  for insert to authenticated
  with check (public.is_staff() or (org_id = public.current_org_id() and public.has_role(array['org_admin']::user_role[])));

drop policy if exists invites_update on public.invites;
create policy invites_update on public.invites
  for update to authenticated
  using (public.is_staff() or (org_id = public.current_org_id() and public.has_role(array['org_admin']::user_role[])))
  with check (public.is_staff() or (org_id = public.current_org_id() and public.has_role(array['org_admin']::user_role[])));

drop policy if exists invites_delete on public.invites;
create policy invites_delete on public.invites
  for delete to authenticated
  using (public.is_staff() or (org_id = public.current_org_id() and public.has_role(array['org_admin']::user_role[])));

grant select, update on public.organisations to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.invites to authenticated;
