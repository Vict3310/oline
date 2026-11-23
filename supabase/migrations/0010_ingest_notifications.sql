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
