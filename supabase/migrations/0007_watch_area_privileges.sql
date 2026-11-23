-- Oline Industries — watch area privileges for customer sessions (Phase 6)
-- 0003 created the RLS policies but only granted SELECT on watch_areas, so an
-- authenticated org admin could read areas yet every save failed with
-- "permission denied for table watch_areas". RLS still decides which rows and
-- which roles may write; this only supplies the table privilege.

grant select, insert, update on public.watch_areas to authenticated;
