import { alertRowsToCsv, type AlertCsvRow } from "@/lib/alerts/csv";
import { alertSince, parseAlertQuery } from "@/lib/alerts/filters";
import { isStaff } from "@/lib/auth/roles";
import { getSessionContext } from "@/lib/auth/session";
import type { AlertStatus, AlertType, Severity } from "@/lib/map/types";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const EXPORT_LIMIT = 5000;

type ExportRow = {
  id: string;
  type: AlertType;
  severity: Severity;
  status: AlertStatus;
  confidence: number | string | null;
  detected_at: string;
  distance_to_asset_m: number | null;
  area_id: string | null;
  is_demo: boolean;
};

export async function GET(request: Request) {
  const context = await getSessionContext();
  if (!context?.profile) {
    return new Response("Sign in to export alerts.", { status: 401 });
  }
  if (isStaff(context.profile.role)) {
    return new Response("Staff export runs from the admin console.", { status: 403 });
  }
  if (!context.organisation || context.organisation.status !== "active") {
    return new Response("Your organisation is not active.", { status: 403 });
  }

  const supabase = await createServerSupabase();
  if (!supabase) {
    return new Response("Supabase is not connected.", { status: 503 });
  }

  const searchParams = new URL(request.url).searchParams;
  const params: Record<string, string> = {};
  searchParams.forEach((value, key) => {
    params[key] = value;
  });

  const { filters, sort, dir } = parseAlertQuery(params);

  const { data: areaData } = await supabase
    .from("watch_area_shapes")
    .select("id, name")
    .eq("org_id", context.organisation.id);

  const areaNames = new Map(
    ((areaData as { id: string; name: string }[] | null) ?? []).map((area) => [
      area.id,
      area.name,
    ]),
  );

  let builder = supabase
    .from("alert_map_points")
    .select(
      "id, type, severity, status, confidence, detected_at, distance_to_asset_m, area_id, is_demo",
    )
    .eq("org_id", context.organisation.id)
    .eq("released", true);

  const since = alertSince(filters);
  if (since) builder = builder.gte("detected_at", since);
  if (filters.severity !== "all") builder = builder.eq("severity", filters.severity);
  if (filters.type !== "all") builder = builder.eq("type", filters.type);
  if (filters.status !== "all") builder = builder.eq("status", filters.status);
  if (filters.area) builder = builder.eq("area_id", filters.area);

  const { data, error } = await builder
    .order(sort, { ascending: dir === "asc" })
    .limit(EXPORT_LIMIT);

  if (error) {
    console.error("[oline] could not export alerts", error);
    return new Response("Alerts could not be exported.", { status: 500 });
  }

  const rows = (data as ExportRow[] | null) ?? [];
  const csvRows: AlertCsvRow[] = rows.map((row) => ({
    id: row.id,
    type: row.type,
    severity: row.severity,
    status: row.status,
    confidence: row.confidence === null ? null : Number(row.confidence),
    areaName: row.area_id ? areaNames.get(row.area_id) ?? null : null,
    distanceToAssetM: row.distance_to_asset_m,
    detectedAt: row.detected_at,
    isDemo: row.is_demo,
  }));

  const filename = `oline-alerts-${new Date().toISOString().slice(0, 10)}.csv`;

  return new Response(alertRowsToCsv(csvRows), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "private, no-store",
    },
  });
}
