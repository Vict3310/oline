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
