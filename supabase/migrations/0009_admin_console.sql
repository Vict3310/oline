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
