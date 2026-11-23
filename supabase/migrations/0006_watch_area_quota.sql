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
