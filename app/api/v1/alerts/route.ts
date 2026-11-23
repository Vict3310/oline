import { NextResponse } from "next/server";
import { authenticateCustomer } from "@/lib/customer-api/auth";
import { getServiceClient } from "@/lib/supabase/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SEVERITIES = ["critical", "high", "medium", "low"];
const STATUSES = ["new", "under_review", "confirmed", "false_alarm", "resolved"];
const TYPES = [
  "illegal_refinery",
  "pipeline_tap",
  "oil_spill",
  "vessel_cluster",
  "clearing",
  "heat_anomaly",
  "other",
];

function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

function parseDate(value: string | null, fallback: Date): Date | null {
  if (!value) return fallback;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** GET /api/v1/alerts - released alerts for the key's organisation. */
export async function GET(request: Request) {
  const auth = await authenticateCustomer(request);
  if (!auth.ok) return bad(auth.message, auth.status);

  const service = getServiceClient();
  if (!service) return bad("The customer API is not configured.", 503);

  const params = new URL(request.url).searchParams;
  const since = parseDate(params.get("since"), new Date(Date.now() - 30 * 86_400_000));
  const until = parseDate(params.get("until"), new Date());
  if (!since || !until) return bad("since/until must be valid dates.");
  if (since > until) return bad("since must be before until.");

  const severity = params.get("severity");
  if (severity && !SEVERITIES.includes(severity)) return bad("Unknown severity filter.");
  const status = params.get("status");
  if (status && !STATUSES.includes(status)) return bad("Unknown status filter.");
  const type = params.get("type");
  if (type && !TYPES.includes(type)) return bad("Unknown type filter.");
  const areaId = params.get("area_id");
  if (areaId && !/^[0-9a-f-]{36}$/i.test(areaId)) return bad("area_id must be a UUID.");

  const limit = Math.min(500, Math.max(1, Number.parseInt(params.get("limit") ?? "100", 10) || 100));
  const offset = Math.min(5000, Math.max(0, Number.parseInt(params.get("offset") ?? "0", 10) || 0));

  let query = service
    .from("alert_map_points")
    .select(
      "id, area_id, type, severity, confidence, status, summary, detected_at, released_at, distance_to_asset_m, lat, lng, is_demo",
      { count: "exact" },
    )
    .eq("org_id", auth.key.orgId)
    .eq("released", true)
    .gte("detected_at", since.toISOString())
    .lte("detected_at", until.toISOString())
    .order("detected_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (severity) query = query.eq("severity", severity);
  if (status) query = query.eq("status", status);
  if (type) query = query.eq("type", type);
  if (areaId) query = query.eq("area_id", areaId);

  const { data, error, count } = await query;
  if (error) {
    console.error("[oline] customer api alerts", error);
    return bad("The alerts could not be read.", 500);
  }

  const rows = (data as
    | {
        id: string;
        area_id: string | null;
        type: string;
        severity: string;
        confidence: number | string | null;
        status: string;
        summary: string;
        detected_at: string;
        released_at: string | null;
        distance_to_asset_m: number | null;
        lat: number | string;
        lng: number | string;
        is_demo: boolean;
      }[]
    | null) ?? [];

  const areaIds = [...new Set(rows.map((row) => row.area_id).filter((id): id is string => Boolean(id)))];
  const areaNames = new Map<string, string>();
  if (areaIds.length > 0) {
    const { data: areas } = await service.from("watch_area_shapes").select("id, name").in("id", areaIds);
    for (const area of (areas as { id: string; name: string }[] | null) ?? []) areaNames.set(area.id, area.name);
  }

  return NextResponse.json(
    {
      org_id: auth.key.orgId,
      total: count ?? rows.length,
      count: rows.length,
      limit,
      offset,
      data: rows.map((row) => ({
        id: row.id,
        area_id: row.area_id,
        area_name: row.area_id ? areaNames.get(row.area_id) ?? null : null,
        type: row.type,
        severity: row.severity,
        confidence: row.confidence === null ? null : Number(row.confidence),
        status: row.status,
        summary: row.summary,
        detected_at: row.detected_at,
        released_at: row.released_at,
        distance_to_asset_m: row.distance_to_asset_m,
        location: { lon: Number(row.lng), lat: Number(row.lat) },
        demo: row.is_demo,
        unverified_ai_flag: true,
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
