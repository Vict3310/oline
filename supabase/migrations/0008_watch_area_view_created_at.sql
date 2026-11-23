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
