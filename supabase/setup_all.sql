-- Oline Industries — one-shot setup for the Supabase SQL editor.
-- Generated from supabase/migrations/0001…0012. Run the numbered files instead
-- when using the Supabase CLI; this file exists only so the editor needs one paste.
-- Requires the PostGIS extension (0003 creates it when permitted).


-- Oline Industries — public site leads (Phase 1/2)
-- Demo requests and security waitlist signups submitted from the marketing site.
-- Both tables are written only through server actions using the service role key.
-- RLS is enabled with no anon/authenticated policies, so browser keys can never read them.

create extension if not exists "pgcrypto";
create extension if not exists citext;

do $$ begin
  create type demo_request_status as enum ('new', 'contacted', 'meeting', 'pilot', 'won', 'lost');
exception when duplicate_object then null; end $$;

do $$ begin
  create type organisation_type as enum ('pipeline_contractor', 'oil_company', 'government', 'insurer', 'ngo', 'other');
exception when duplicate_object then null; end $$;

create table if not exists public.demo_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  company text not null,
  role text,
  email citext not null,
  phone text,
  organisation_type organisation_type not null default 'other',
  area_of_interest text,
  approx_km text,
  message text,
  status demo_request_status not null default 'new',
  source text not null default 'demo_page',
  created_at timestamptz not null default now()
);

create index if not exists demo_requests_status_created_idx
  on public.demo_requests (status, created_at desc);

create table if not exists public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email citext not null,
  name text,
  organisation text,
  interest text,
  created_at timestamptz not null default now()
);

create unique index if not exists waitlist_email_key on public.waitlist (email);
create index if not exists waitlist_created_idx on public.waitlist (created_at desc);

alter table public.demo_requests enable row level security;
alter table public.waitlist enable row level security;

-- Deliberately no policies: only the service role (server-side actions and the
-- admin console) can read or write these tables.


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


-- Oline Industries — watch areas, alerts, imagery and map views (Phase 4)
-- Depends on 0002_organisations_auth.sql for organisations, profiles and role helpers.

create extension if not exists postgis;

do $$ begin
  create type area_kind as enum ('pipeline_corridor', 'zone', 'facility');
exception when duplicate_object then null; end $$;

do $$ begin
  create type scan_status as enum ('queued', 'running', 'succeeded', 'failed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type alert_type as enum ('illegal_refinery', 'pipeline_tap', 'oil_spill', 'vessel_cluster', 'clearing', 'heat_anomaly', 'other');
exception when duplicate_object then null; end $$;

do $$ begin
  create type severity_level as enum ('critical', 'high', 'medium', 'low');
exception when duplicate_object then null; end $$;

do $$ begin
  create type alert_status as enum ('new', 'under_review', 'confirmed', 'false_alarm', 'resolved');
exception when duplicate_object then null; end $$;

do $$ begin
  create type image_kind as enum ('before', 'after', 'heat', 'radar', 'field_photo');
exception when duplicate_object then null; end $$;

do $$ begin
  create type alert_event_action as enum ('viewed', 'status_changed', 'note_added', 'assigned', 'photo_added');
exception when duplicate_object then null; end $$;

create table if not exists public.watch_areas (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  name text not null,
  kind area_kind not null,
  geom geometry(Geometry, 4326) not null,
  buffer_m integer,
  length_km numeric(10, 2),
  area_km2 numeric(10, 2),
  active boolean not null default true,
  scan_frequency_days integer not null default 7,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists watch_areas_geom_idx on public.watch_areas using gist (geom);
create index if not exists watch_areas_org_idx on public.watch_areas (org_id, active);

create table if not exists public.scans (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  area_id uuid references public.watch_areas (id) on delete set null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status scan_status not null default 'queued',
  sources text[] not null default '{}',
  images_processed integer not null default 0,
  alerts_created integer not null default 0,
  model_version text,
  error text,
  created_at timestamptz not null default now()
);

create index if not exists scans_org_idx on public.scans (org_id, started_at desc);

create table if not exists public.alerts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  area_id uuid references public.watch_areas (id) on delete set null,
  scan_id uuid references public.scans (id) on delete set null,
  type alert_type not null,
  severity severity_level not null,
  confidence numeric(3, 2) check (confidence >= 0 and confidence <= 1),
  location geometry(Point, 4326) not null,
  distance_to_asset_m integer,
  detected_at timestamptz not null,
  image_before_date date,
  image_after_date date,
  summary text,
  status alert_status not null default 'new',
  released boolean not null default false,
  released_at timestamptz,
  released_by uuid references public.profiles (id) on delete set null,
  model_version text,
  raw jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists alerts_location_idx on public.alerts using gist (location);
create index if not exists alerts_org_status_detected_idx on public.alerts (org_id, status, detected_at desc);
create index if not exists alerts_org_released_detected_idx on public.alerts (org_id, released, detected_at desc);
create index if not exists alerts_area_idx on public.alerts (area_id, detected_at desc);

create table if not exists public.alert_images (
  id uuid primary key default gen_random_uuid(),
  alert_id uuid not null references public.alerts (id) on delete cascade,
  kind image_kind not null,
  storage_path text not null,
  captured_at timestamptz,
  source text,
  created_at timestamptz not null default now()
);

create index if not exists alert_images_alert_idx on public.alert_images (alert_id, kind);

create table if not exists public.alert_events (
  id uuid primary key default gen_random_uuid(),
  alert_id uuid not null references public.alerts (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  action alert_event_action not null,
  from_status alert_status,
  to_status alert_status,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists alert_events_alert_idx on public.alert_events (alert_id, created_at);

-- ---------------------------------------------------------------------------
-- Geometry maintenance
-- ---------------------------------------------------------------------------

create or replace function public.compute_area_metrics()
returns trigger
language plpgsql
as $$
begin
  if new.kind = 'pipeline_corridor' then
    new.length_km := round((st_length(new.geom::geography) / 1000.0)::numeric, 2);
    new.area_km2 := case
      when new.buffer_m is null then null
      else round((st_area(st_buffer(new.geom::geography, new.buffer_m)) / 1000000.0)::numeric, 2)
    end;
  else
    new.area_km2 := round((st_area(new.geom::geography) / 1000000.0)::numeric, 2);
    new.length_km := round((st_perimeter(new.geom::geography) / 1000.0)::numeric, 2);
  end if;
  return new;
end;
$$;

drop trigger if exists watch_areas_metrics on public.watch_areas;
create trigger watch_areas_metrics
  before insert or update of geom, kind, buffer_m on public.watch_areas
  for each row execute function public.compute_area_metrics();

drop trigger if exists watch_areas_touch_updated_at on public.watch_areas;
create trigger watch_areas_touch_updated_at
  before update on public.watch_areas
  for each row execute function public.touch_updated_at();

drop trigger if exists alerts_touch_updated_at on public.alerts;
create trigger alerts_touch_updated_at
  before update on public.alerts
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.watch_areas enable row level security;
alter table public.scans enable row level security;
alter table public.alerts enable row level security;
alter table public.alert_images enable row level security;
alter table public.alert_events enable row level security;

drop policy if exists watch_areas_select on public.watch_areas;
create policy watch_areas_select on public.watch_areas
  for select to authenticated
  using (public.is_staff() or org_id = public.current_org_id());

drop policy if exists watch_areas_write on public.watch_areas;
create policy watch_areas_write on public.watch_areas
  for all to authenticated
  using (
    public.is_staff()
    or (org_id = public.current_org_id() and public.has_role(array['org_admin']::user_role[]))
  )
  with check (
    public.is_staff()
    or (org_id = public.current_org_id() and public.has_role(array['org_admin']::user_role[]))
  );

-- Customers only ever see released alerts; staff see the QA queue as well.
drop policy if exists alerts_select on public.alerts;
create policy alerts_select on public.alerts
  for select to authenticated
  using (
    public.is_staff()
    or (org_id = public.current_org_id() and released = true)
  );

drop policy if exists alerts_update on public.alerts;
create policy alerts_update on public.alerts
  for update to authenticated
  using (
    public.is_staff()
    or (
      org_id = public.current_org_id()
      and released = true
      and public.has_role(array['org_admin', 'analyst', 'field']::user_role[])
    )
  )
  with check (
    public.is_staff()
    or (
      org_id = public.current_org_id()
      and released = true
      and public.has_role(array['org_admin', 'analyst', 'field']::user_role[])
    )
  );

-- Alerts are inserted by the ingest API with the service role, never the browser.

drop policy if exists alert_images_select on public.alert_images;
create policy alert_images_select on public.alert_images
  for select to authenticated
  using (
    public.is_staff()
    or exists (
      select 1 from public.alerts a
      where a.id = alert_images.alert_id
        and a.org_id = public.current_org_id()
        and a.released = true
    )
  );

drop policy if exists alert_events_select on public.alert_events;
create policy alert_events_select on public.alert_events
  for select to authenticated
  using (
    public.is_staff()
    or exists (
      select 1 from public.alerts a
      where a.id = alert_events.alert_id
        and a.org_id = public.current_org_id()
        and a.released = true
    )
  );

drop policy if exists alert_events_insert on public.alert_events;
create policy alert_events_insert on public.alert_events
  for insert to authenticated
  with check (
    public.is_staff()
    or exists (
      select 1 from public.alerts a
      where a.id = alert_events.alert_id
        and a.org_id = public.current_org_id()
        and a.released = true
        and public.has_role(array['org_admin', 'analyst', 'field']::user_role[])
    )
  );

drop policy if exists scans_select on public.scans;
create policy scans_select on public.scans
  for select to authenticated
  using (public.is_staff() or org_id = public.current_org_id());

-- ---------------------------------------------------------------------------
-- Map views
-- PostgREST returns geometry as EWKB hex, so the map reads lat/lng and GeoJSON
-- from these views. `security_invoker` keeps the base-table RLS policies in force.
-- ---------------------------------------------------------------------------

create or replace view public.alert_map_points
with (security_invoker = true) as
select
  a.id,
  a.org_id,
  a.area_id,
  a.type,
  a.severity,
  a.confidence,
  a.status,
  a.released,
  a.summary,
  a.detected_at,
  a.distance_to_asset_m,
  a.released_at,
  coalesce((a.raw ->> 'demo')::boolean, false) as is_demo,
  st_y(a.location) as lat,
  st_x(a.location) as lng
from public.alerts a;

create or replace view public.watch_area_shapes
with (security_invoker = true) as
select
  w.id,
  w.org_id,
  w.name,
  w.kind,
  w.buffer_m,
  w.length_km,
  w.area_km2,
  w.active,
  w.scan_frequency_days,
  st_asgeojson(w.geom)::jsonb as geometry
from public.watch_areas w;

grant select on public.alert_map_points to authenticated;
grant select on public.watch_area_shapes to authenticated;
grant select on public.watch_areas to authenticated;
grant select, update on public.alerts to authenticated;
grant select on public.alert_images to authenticated;
grant select, insert on public.alert_events to authenticated;
grant select on public.scans to authenticated;

-- Realtime for released alerts (idempotent).
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'alerts'
  ) then
    alter publication supabase_realtime add table public.alerts;
  end if;
end $$;


-- Oline Industries — alert verification, field photos and audit log (Phase 5)
-- Depends on 0002_organisations_auth.sql (roles, current_org_id) and
-- 0003_watch_areas_alerts.sql (alerts, alert_images, alert_events).

-- ---------------------------------------------------------------------------
-- Field photo capture metadata
-- ---------------------------------------------------------------------------

alter table public.alert_images
  add column if not exists lat double precision,
  add column if not exists lng double precision,
  add column if not exists uploaded_by uuid references public.profiles (id) on delete set null,
  add column if not exists byte_size integer;

-- ---------------------------------------------------------------------------
-- Audit log
-- Every status change writes here as well as to alert_events (§7.7, §10).
-- Rows are append-only for authenticated users; staff can read everything.
-- ---------------------------------------------------------------------------

create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  org_id uuid references public.organisations (id) on delete cascade,
  action text not null,
  entity text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  ip text,
  created_at timestamptz not null default now()
);

create index if not exists audit_log_org_created_idx on public.audit_log (org_id, created_at desc);
create index if not exists audit_log_actor_idx on public.audit_log (actor_id, created_at desc);
create index if not exists audit_log_entity_idx on public.audit_log (entity, entity_id);

alter table public.audit_log enable row level security;

drop policy if exists audit_log_select on public.audit_log;
create policy audit_log_select on public.audit_log
  for select to authenticated
  using (
    public.is_staff()
    or (org_id = public.current_org_id() and public.has_role(array['org_admin']::user_role[]))
  );

drop policy if exists audit_log_insert on public.audit_log;
create policy audit_log_insert on public.audit_log
  for insert to authenticated
  with check (
    public.is_staff()
    or (
      actor_id = auth.uid()
      and (org_id = public.current_org_id() or org_id is null)
    )
  );

-- ---------------------------------------------------------------------------
-- Field photos written by analysts and field users
-- ---------------------------------------------------------------------------

drop policy if exists alert_images_insert on public.alert_images;
create policy alert_images_insert on public.alert_images
  for insert to authenticated
  with check (
    public.is_staff()
    or exists (
      select 1 from public.alerts a
      where a.id = alert_images.alert_id
        and a.org_id = public.current_org_id()
        and a.released = true
        and public.has_role(array['org_admin', 'analyst', 'field']::user_role[])
    )
  );

grant insert on public.alert_images to authenticated;
grant select, insert on public.audit_log to authenticated;

-- ---------------------------------------------------------------------------
-- Private bucket for alert imagery.
-- Objects live under `<org_id>/<alert_id>/<file>` so storage policies can scope
-- access by organisation folder. Imagery is only ever served through
-- short-lived signed URLs.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('alert-images', 'alert-images', false)
on conflict (id) do nothing;

drop policy if exists alert_images_storage_read on storage.objects;
create policy alert_images_storage_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'alert-images'
    and (
      public.is_staff()
      or (storage.foldername(name))[1] = public.current_org_id()::text
    )
  );

drop policy if exists alert_images_storage_insert on storage.objects;
create policy alert_images_storage_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'alert-images'
    and (storage.foldername(name))[1] = public.current_org_id()::text
    and public.has_role(array['org_admin', 'analyst', 'field']::user_role[])
  );


-- Oline Industries — table privileges for the service role (Phase 5 fix)
-- The service role bypasses RLS, but it still needs table privileges. The
-- numbered migrations grant only what browser sessions need, so server-side
-- tooling (seed script, ingest API, storage uploads) failed with
-- "permission denied for table organisations".

grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Keep future tables usable by the service role without another grant pass.
alter default privileges in schema public
  grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public
  grant usage, select on sequences to service_role;


-- Oline Industries — watch area quota enforcement (Phase 6)
-- Coverage counts a corridor by its length and a zone/facility by its area, in
-- km (or km² for zones) against organisations.km_quota. The metrics trigger
-- (0003) runs first because BEFORE triggers fire in name order, so the quota
-- check always sees freshly computed length/area.

create or replace function public.watch_area_coverage_km(
  p_kind area_kind,
  p_length numeric,
  p_area numeric
)
returns numeric
language sql
immutable
as $$
  select case
    when p_kind = 'pipeline_corridor' then coalesce(p_length, 0)
    else coalesce(p_area, 0)
  end;
$$;

create or replace function public.guard_watch_area_quota()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_quota numeric := 0;
  v_used numeric := 0;
  v_new numeric := 0;
begin
  -- Staff and server-side tooling may exceed a customer's quota; only a
  -- customer session is blocked.
  if public.is_staff() or public.is_service_role() then
    return new;
  end if;

  select km_quota into v_quota
  from public.organisations
  where id = new.org_id;

  v_new := public.watch_area_coverage_km(new.kind, new.length_km, new.area_km2);

  select coalesce(sum(public.watch_area_coverage_km(w.kind, w.length_km, w.area_km2)), 0)
  into v_used
  from public.watch_areas w
  where w.org_id = new.org_id
    and w.active
    and w.id is distinct from new.id;

  if new.active and v_used + v_new > coalesce(v_quota, 0) then
    raise exception
      'Watch area quota exceeded: % km of % km already monitored, this area needs % km',
      round(v_used, 2), round(coalesce(v_quota, 0), 2), round(v_new, 2)
      using errcode = 'check_violation',
            hint = 'Deactivate another area or ask Oline to raise the quota.';
  end if;

  return new;
end;
$$;

drop trigger if exists watch_areas_quota_check on public.watch_areas;
create trigger watch_areas_quota_check
  before insert or update of geom, kind, buffer_m, active on public.watch_areas
  for each row execute function public.guard_watch_area_quota();


-- Oline Industries — watch area privileges for customer sessions (Phase 6)
-- 0003 created the RLS policies but only granted SELECT on watch_areas, so an
-- authenticated org admin could read areas yet every save failed with
-- "permission denied for table watch_areas". RLS still decides which rows and
-- which roles may write; this only supplies the table privilege.

grant select, insert, update on public.watch_areas to authenticated;


-- Oline Industries — watch_area_shapes.created_at (Phase 6)
-- The detail page loads area columns through the view, and `created_at` was
-- missing there, so the query errored and the page returned 404. Recreating the
-- view with one extra column at the end keeps existing consumers intact.

create or replace view public.watch_area_shapes
with (security_invoker = true) as
select
  w.id,
  w.org_id,
  w.name,
  w.kind,
  w.buffer_m,
  w.length_km,
  w.area_km2,
  w.active,
  w.scan_frequency_days,
  st_asgeojson(w.geom)::jsonb as geometry,
  w.created_at
from public.watch_areas w;

grant select on public.watch_area_shapes to authenticated;


-- Oline Industries — admin console fields (Phase 7)
-- The review queue needs to reject a detection without releasing it, and the
-- demo kanban needs a place for follow-up notes.

alter table public.alerts
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references public.profiles (id) on delete set null,
  add column if not exists rejected boolean not null default false,
  add column if not exists rejection_reason text;

create index if not exists alerts_review_queue_idx
  on public.alerts (released, rejected, detected_at desc);

alter table public.demo_requests
  add column if not exists notes text,
  add column if not exists updated_at timestamptz not null default now();

drop trigger if exists demo_requests_touch_updated_at on public.demo_requests;
create trigger demo_requests_touch_updated_at
  before update on public.demo_requests
  for each row execute function public.touch_updated_at();


-- Oline Industries — ingest API keys, notification delivery and webhooks (Phase 8)
-- Ingest keys are stored as a SHA-256 hash plus a short prefix used for lookup;
-- the plaintext key is shown once by scripts/ingest-key.mjs.
-- Notifications record every delivery attempt so the staff console can show
-- failures. Webhook secrets are per-endpoint HMAC-SHA256 keys.

do $$ begin
  create type api_key_scope as enum ('customer_read', 'ingest');
exception when duplicate_object then null; end $$;

do $$ begin
  create type notification_channel as enum ('email', 'sms', 'whatsapp', 'webhook');
exception when duplicate_object then null; end $$;

do $$ begin
  create type notification_status as enum ('queued', 'sent', 'failed', 'suppressed');
exception when duplicate_object then null; end $$;

create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references public.organisations (id) on delete cascade,
  name text not null,
  prefix text not null unique,
  key_hash text not null unique,
  scope api_key_scope not null default 'ingest',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

create index if not exists api_keys_active_idx
  on public.api_keys (scope, org_id) where revoked_at is null;

create table if not exists public.notification_rules (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  name text not null default 'Default rule',
  min_severity severity_level not null default 'low',
  alert_types alert_type[] not null default '{}',
  channels notification_channel[] not null default '{email}',
  recipients jsonb not null default '[]'::jsonb,
  quiet_hours jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists notification_rules_org_idx
  on public.notification_rules (org_id, active);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  alert_id uuid not null references public.alerts (id) on delete cascade,
  org_id uuid not null references public.organisations (id) on delete cascade,
  channel notification_channel not null,
  recipient text not null,
  status notification_status not null default 'queued',
  provider_id text,
  error text,
  attempts integer not null default 0,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_alert_idx on public.notifications (alert_id);
create index if not exists notifications_org_created_idx
  on public.notifications (org_id, created_at desc);
create index if not exists notifications_failed_idx
  on public.notifications (created_at desc) where status = 'failed';

create table if not exists public.webhooks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  url text not null,
  secret text not null,
  description text,
  active boolean not null default true,
  last_status integer,
  last_attempt_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists webhooks_org_idx on public.webhooks (org_id, active);

-- Dedupe lookup: same area and type within 100 m and 14 days merges into the
-- existing alert instead of creating a near-duplicate detection.
create or replace function public.find_duplicate_alert(
  p_area_id uuid,
  p_type alert_type,
  p_lon double precision,
  p_lat double precision,
  p_days integer default 14,
  p_metres integer default 100
)
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select a.id
  from public.alerts a
  where a.area_id = p_area_id
    and a.type = p_type
    and a.detected_at >= now() - make_interval(days => p_days)
    and st_dwithin(
      a.location::geography,
      st_setsrid(st_makepoint(p_lon, p_lat), 4326)::geography,
      p_metres
    )
  order by a.detected_at desc
  limit 1
$$;

revoke all on function public.find_duplicate_alert(uuid, alert_type, double precision, double precision, integer, integer) from public;
grant execute on function public.find_duplicate_alert(uuid, alert_type, double precision, double precision, integer, integer) to service_role;

alter table public.api_keys enable row level security;
alter table public.notification_rules enable row level security;
alter table public.notifications enable row level security;
alter table public.webhooks enable row level security;

drop policy if exists api_keys_select on public.api_keys;
create policy api_keys_select on public.api_keys
  for select to authenticated
  using (
    public.is_staff()
    or (org_id = public.current_org_id() and public.has_role(array['org_admin']::user_role[]))
  );

drop policy if exists notification_rules_select on public.notification_rules;
create policy notification_rules_select on public.notification_rules
  for select to authenticated
  using (public.is_staff() or org_id = public.current_org_id());

drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications
  for select to authenticated
  using (public.is_staff() or org_id = public.current_org_id());

drop policy if exists webhooks_select on public.webhooks;
create policy webhooks_select on public.webhooks
  for select to authenticated
  using (
    public.is_staff()
    or (org_id = public.current_org_id() and public.has_role(array['org_admin']::user_role[]))
  );

-- Rules and endpoints are written by org admins from the settings phase and by
-- the service role; no browser insert/update policy until that UI exists.
grant select on public.api_keys to authenticated;
grant select on public.notification_rules to authenticated;
grant select on public.notifications to authenticated;
grant select on public.webhooks to authenticated;


-- Oline Industries — weekly PDF reports (Phase 9)
-- Generated report files live in the private `reports` bucket under the org
-- folder, and each row records the period and who generated it.

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  period_start date not null,
  period_end date not null,
  storage_path text not null,
  size_bytes integer,
  generated_by uuid references public.profiles (id) on delete set null,
  generated_at timestamptz not null default now()
);

create index if not exists reports_org_generated_idx
  on public.reports (org_id, generated_at desc);

alter table public.reports enable row level security;

drop policy if exists reports_select on public.reports;
create policy reports_select on public.reports
  for select to authenticated
  using (public.is_staff() or org_id = public.current_org_id());

grant select on public.reports to authenticated;

-- Settings save rules in place; keep updated_at honest for the console.
drop trigger if exists notification_rules_touch_updated_at on public.notification_rules;
create trigger notification_rules_touch_updated_at
  before update on public.notification_rules
  for each row execute function public.touch_updated_at();

-- Private bucket for generated PDFs; only signed URLs are handed out.
insert into storage.buckets (id, name, public)
values ('reports', 'reports', false)
on conflict (id) do nothing;

drop policy if exists reports_storage_read on storage.objects;
create policy reports_storage_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'reports'
    and (
      public.is_staff()
      or (storage.foldername(name))[1] = public.current_org_id()::text
    )
  );


-- Oline Industries — one report per organisation and period (Phase 9 follow-up)
-- Retrying a cron run or re-generating a period must update the existing report
-- rather than creating a second row or file. `emailed_at` marks the weekly
-- delivery so a retry does not send the same report twice.

alter table public.reports
  add column if not exists emailed_at timestamptz;

-- Defensive clean-up for any project that generated duplicates before the key.
delete from public.reports
where id in (
  select id
  from (
    select
      id,
      row_number() over (
        partition by org_id, period_start, period_end
        order by generated_at desc, id desc
      ) as rn
    from public.reports
  ) ranked
  where ranked.rn > 1
);

create unique index if not exists reports_org_period_key
  on public.reports (org_id, period_start, period_end);

alter table public.reports
  drop constraint if exists reports_period_order_check;

alter table public.reports
  add constraint reports_period_order_check check (period_start <= period_end);

