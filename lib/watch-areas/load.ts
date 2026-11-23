import type { Geometry } from "geojson";
import type { AreaKind, Severity } from "@/lib/map/types";
import { createServerSupabase } from "@/lib/supabase/server";

export type WatchAreaSummary = {
  id: string;
  name: string;
  kind: AreaKind;
  bufferM: number | null;
  lengthKm: number | null;
  areaKm2: number | null;
  active: boolean;
  scanFrequencyDays: number;
  alerts30d: number;
};

export type WatchAreaDetail = WatchAreaSummary & {
  geometry: Geometry | null;
  createdAt: string;
};

export type WeeklySeverity = {
  week: string;
  critical: number;
  high: number;
  medium: number;
  low: number;
  total: number;
};

type AreaRow = {
  id: string;
  name: string;
  kind: AreaKind;
  buffer_m: number | null;
  length_km: number | string | null;
  area_km2: number | string | null;
  active: boolean;
  scan_frequency_days: number;
  created_at?: string;
  geometry?: Geometry | null;
};

function toNumber(value: number | string | null): number | null {
  if (value === null) return null;
  const parsed = typeof value === "number" ? value : Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Coverage in km: corridor length, or zone area in km². Mirrors the DB function. */
export function coverageKm(area: Pick<WatchAreaSummary, "kind" | "lengthKm" | "areaKm2">): number {
  if (area.kind === "pipeline_corridor") return area.lengthKm ?? 0;
  return area.areaKm2 ?? 0;
}

export function quotaUsed(areas: WatchAreaSummary[]): number {
  return areas
    .filter((area) => area.active)
    .reduce((total, area) => total + coverageKm(area), 0);
}

const AREA_COLUMNS =
  "id, name, kind, buffer_m, length_km, area_km2, active, scan_frequency_days, geometry, created_at";

export async function loadWatchAreas(orgId: string): Promise<WatchAreaSummary[]> {
  const supabase = await createServerSupabase();
  if (!supabase) return [];

  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const [{ data: areaData, error: areaError }, { data: alertData, error: alertError }] = await Promise.all([
    supabase
      .from("watch_area_shapes")
      .select("id, name, kind, buffer_m, length_km, area_km2, active, scan_frequency_days")
      .eq("org_id", orgId)
      .order("active", { ascending: false })
      .order("name", { ascending: true }),
    supabase
      .from("alerts")
      .select("area_id")
      .eq("org_id", orgId)
      .eq("released", true)
      .gte("detected_at", since),
  ]);

  if (areaError) console.error("[oline] could not load watch areas", areaError);
  if (alertError) console.error("[oline] could not load area alert counts", alertError);

  const counts = new Map<string, number>();
  for (const row of (alertData as { area_id: string | null }[] | null) ?? []) {
    if (!row.area_id) continue;
    counts.set(row.area_id, (counts.get(row.area_id) ?? 0) + 1);
  }

  return ((areaData as AreaRow[] | null) ?? []).map((area) => ({
    id: area.id,
    name: area.name,
    kind: area.kind,
    bufferM: area.buffer_m,
    lengthKm: toNumber(area.length_km),
    areaKm2: toNumber(area.area_km2),
    active: area.active,
    scanFrequencyDays: area.scan_frequency_days,
    alerts30d: counts.get(area.id) ?? 0,
  }));
}

export async function loadWatchArea(orgId: string, id: string): Promise<WatchAreaDetail | null> {
  const supabase = await createServerSupabase();
  if (!supabase) return null;

  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const [{ data: areaData }, { data: alertData }] = await Promise.all([
    supabase
      .from("watch_area_shapes")
      .select(AREA_COLUMNS)
      .eq("id", id)
      .eq("org_id", orgId)
      .maybeSingle<AreaRow>(),
    supabase
      .from("alerts")
      .select("id")
      .eq("area_id", id)
      .eq("org_id", orgId)
      .eq("released", true)
      .gte("detected_at", since),
  ]);

  if (!areaData) return null;

  return {
    id: areaData.id,
    name: areaData.name,
    kind: areaData.kind,
    bufferM: areaData.buffer_m,
    lengthKm: toNumber(areaData.length_km),
    areaKm2: toNumber(areaData.area_km2),
    active: areaData.active,
    scanFrequencyDays: areaData.scan_frequency_days,
    alerts30d: (alertData as { id: string }[] | null)?.length ?? 0,
    geometry: areaData.geometry ?? null,
    createdAt: areaData.created_at ?? new Date().toISOString(),
  };
}

function weekStart(date: Date): Date {
  const copy = new Date(date);
  const day = copy.getUTCDay();
  const diff = (day + 6) % 7; // Monday as the first day
  copy.setUTCDate(copy.getUTCDate() - diff);
  copy.setUTCHours(0, 0, 0, 0);
  return copy;
}

export async function loadAreaWeeklySeverity(areaId: string, weeks = 12): Promise<WeeklySeverity[]> {
  const supabase = await createServerSupabase();
  if (!supabase) return [];

  const start = weekStart(new Date(Date.now() - (weeks - 1) * 7 * 24 * 60 * 60 * 1000));

  const { data, error } = await supabase
    .from("alerts")
    .select("detected_at, severity")
    .eq("area_id", areaId)
    .eq("released", true)
    .gte("detected_at", start.toISOString());

  if (error) console.error("[oline] could not load weekly area alerts", error);

  const buckets = new Map<string, WeeklySeverity>();
  for (let index = 0; index < weeks; index += 1) {
    const week = new Date(start.getTime() + index * 7 * 24 * 60 * 60 * 1000);
    const key = week.toISOString().slice(0, 10);
    buckets.set(key, {
      week: week.toLocaleDateString("en-NG", { day: "2-digit", month: "short", timeZone: "UTC" }),
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
      total: 0,
    });
  }

  for (const row of (data as { detected_at: string; severity: Severity }[] | null) ?? []) {
    const key = weekStart(new Date(row.detected_at)).toISOString().slice(0, 10);
    const bucket = buckets.get(key);
    if (!bucket) continue;
    bucket[row.severity] += 1;
    bucket.total += 1;
  }

  return [...buckets.values()];
}
