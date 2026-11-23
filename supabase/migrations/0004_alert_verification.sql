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
