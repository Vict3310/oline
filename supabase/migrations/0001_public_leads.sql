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
