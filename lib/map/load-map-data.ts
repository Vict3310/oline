import type { Geometry } from "geojson";
import { resolveAlertImage } from "@/lib/alert-images";
import type { AlertStatus, AlertType, AreaKind, MapAlert, MapArea, MapDataset, Severity } from "@/lib/map/types";
import { createServerSupabase } from "@/lib/supabase/server";

const LOOKBACK_DAYS = 90;
const ALERT_LIMIT = 500;

type PointRow = {
  id: string;
  type: AlertType;
  severity: Severity;
  status: AlertStatus;
  confidence: number | string | null;
  summary: string | null;
  detected_at: string;
  distance_to_asset_m: number | null;
  area_id: string | null;
  is_demo: boolean;
  lat: number;
  lng: number;
};

type ShapeRow = {
  id: string;
  name: string;
  kind: AreaKind;
  buffer_m: number | null;
  length_km: number | string | null;
  area_km2: number | string | null;
  geometry: Geometry;
};

type ImageRow = { alert_id: string; kind: string; storage_path: string };

function toNumber(value: number | string | null): number | null {
  if (value === null) return null;
  const parsed = typeof value === "number" ? value : Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function loadMapDataset(orgId: string | null): Promise<MapDataset> {
  const supabase = await createServerSupabase();

  // Callers reach this page only with a session and an active organisation, so a
  // missing client means the project is not configured; the page renders empty
  // rather than inventing incidents.
  if (!supabase || !orgId) {
    return { alerts: [], areas: [] };
  }

  const since = new Date(Date.now() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000).toISOString();

  const [{ data: points, error: pointsError }, { data: shapes, error: shapesError }] = await Promise.all([
    supabase
      .from("alert_map_points")
      .select(
        "id, type, severity, status, confidence, summary, detected_at, distance_to_asset_m, area_id, is_demo, lat, lng",
      )
      .eq("org_id", orgId)
      .gte("detected_at", since)
      .order("detected_at", { ascending: false })
      .limit(ALERT_LIMIT),
    supabase
      .from("watch_area_shapes")
      .select("id, name, kind, buffer_m, length_km, area_km2, geometry")
      .eq("org_id", orgId)
      .eq("active", true),
  ]);

  if (pointsError) console.error("[oline] could not load alert points", pointsError);
  if (shapesError) console.error("[oline] could not load watch areas", shapesError);

  const areaRows = (shapes as ShapeRow[] | null) ?? [];
  const areaNames = new Map(areaRows.map((area) => [area.id, area.name]));
  const pointRows = (points as PointRow[] | null) ?? [];

  const alertIds = pointRows.map((point) => point.id);
  let imageRows: ImageRow[] = [];
  if (alertIds.length > 0) {
    const { data: images, error } = await supabase
      .from("alert_images")
      .select("alert_id, kind, storage_path")
      .in("alert_id", alertIds)
      .in("kind", ["after", "before"]);
    if (error) console.error("[oline] could not load alert images", error);
    imageRows = (images as ImageRow[] | null) ?? [];
  }

  const thumbnails = new Map<string, string>();
  for (const image of imageRows) {
    if (image.kind === "after" || !thumbnails.has(image.alert_id)) {
      thumbnails.set(image.alert_id, image.storage_path);
    }
  }

  const alerts: MapAlert[] = pointRows.map((point) => ({
    id: point.id,
    type: point.type,
    severity: point.severity,
    status: point.status,
    confidence: toNumber(point.confidence),
    summary: point.summary,
    detectedAt: point.detected_at,
    distanceToAssetM: point.distance_to_asset_m,
    lat: point.lat,
    lng: point.lng,
    areaName: point.area_id ? areaNames.get(point.area_id) ?? null : null,
    thumbnail: resolveAlertImage(thumbnails.get(point.id)),
    isDemo: point.is_demo,
  }));

  const areas: MapArea[] = areaRows
    .filter((area) => Boolean(area.geometry))
    .map((area) => ({
      id: area.id,
      name: area.name,
      kind: area.kind,
      bufferM: area.buffer_m,
      lengthKm: toNumber(area.length_km),
      areaKm2: toNumber(area.area_km2),
      geometry: area.geometry,
    }));

  return { alerts, areas };
}

export type { MapAlert, MapArea, MapDataset };
