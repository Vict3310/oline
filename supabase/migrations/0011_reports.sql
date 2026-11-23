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
