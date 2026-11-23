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
