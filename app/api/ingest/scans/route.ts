import { NextResponse } from "next/server";
import { authenticateIngest } from "@/lib/ingest/auth";
import { ingestScanSchema } from "@/lib/ingest/schema";
import { recordScan } from "@/lib/ingest/store";
import { getServiceClient } from "@/lib/supabase/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function failure(status: number, message: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

/** POST /api/ingest/scans — records a pipeline run with the same auth as alerts. */
export async function POST(request: Request) {
  const rawBody = await request.text();
  if (rawBody.length === 0) return failure(400, "Empty request body.");
  if (rawBody.length > 200_000) return failure(413, "Payload exceeds 200 KB.");

  const auth = await authenticateIngest(request, rawBody);
  if (!auth.ok) return failure(auth.status, auth.message);

  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return failure(400, "Body is not valid JSON.");
  }

  const parsed = ingestScanSchema.safeParse(json);
  if (!parsed.success) {
    return failure(422, "Payload failed validation.", {
      issues: parsed.error.issues.slice(0, 8).map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  try {
    const result = await recordScan(parsed.data, auth.key);
    if (!result.ok) return failure(result.status, result.message);

    const service = getServiceClient();
    if (service) {
      await service.from("audit_log").insert({
        actor_id: null,
        org_id: result.orgId,
        action: "ingest.scan",
        entity: "scan",
        entity_id: result.id,
        metadata: {
          keyPrefix: auth.key.prefix,
          status: parsed.data.status,
          alertsCreated: parsed.data.alerts_created ?? 0,
        },
      });
    }

    return NextResponse.json({ id: result.id, org_id: result.orgId });
  } catch (error) {
    console.error("[oline] scan ingest failed", error);
    return failure(500, "The scan could not be recorded.");
  }
}
