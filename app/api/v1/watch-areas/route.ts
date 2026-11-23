import { NextResponse } from "next/server";
import { authenticateCustomer } from "@/lib/customer-api/auth";
import { getServiceClient } from "@/lib/supabase/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/v1/watch-areas - watch areas and PostGIS metrics for the key's org. */
export async function GET(request: Request) {
  const auth = await authenticateCustomer(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }

  const service = getServiceClient();
  if (!service) {
    return NextResponse.json({ error: "The customer API is not configured." }, { status: 503 });
  }

  const active = new URL(request.url).searchParams.get("active");
  let query = service
    .from("watch_area_shapes")
    .select("id, name, kind, buffer_m, length_km, area_km2, active, scan_frequency_days, geometry, created_at")
    .eq("org_id", auth.key.orgId)
    .order("name");

  if (active === "true" || active === "false") query = query.eq("active", active === "true");

  const { data, error } = await query;
  if (error) {
    console.error("[oline] customer api areas", error);
    return NextResponse.json({ error: "The watch areas could not be read." }, { status: 500 });
  }

  const rows = (data as
    | {
        id: string;
        name: string;
        kind: string;
        buffer_m: number | null;
        length_km: number | string | null;
        area_km2: number | string | null;
        active: boolean;
        scan_frequency_days: number;
        geometry: unknown;
        created_at: string;
      }[]
    | null) ?? [];

  return NextResponse.json(
    {
      org_id: auth.key.orgId,
      count: rows.length,
      data: rows.map((row) => ({
        id: row.id,
        name: row.name,
        kind: row.kind,
        buffer_m: row.buffer_m,
        length_km: row.length_km === null ? null : Number(row.length_km),
        area_km2: row.area_km2 === null ? null : Number(row.area_km2),
        active: row.active,
        scan_frequency_days: row.scan_frequency_days,
        created_at: row.created_at,
        geometry: row.geometry,
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
