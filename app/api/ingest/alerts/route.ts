import { NextResponse } from "next/server";
import { authenticateIngest } from "@/lib/ingest/auth";
import { ingestBatchSchema } from "@/lib/ingest/schema";
import { ingestAlerts } from "@/lib/ingest/store";
import { getServiceClient } from "@/lib/supabase/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 12_000_000;

function failure(status: number, message: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

/**
 * POST /api/ingest/alerts — pipeline entry point (§7.13).
 * Requires a bearer ingest key and an HMAC-SHA256 signature over the raw body.
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  if (rawBody.length === 0) return failure(400, "Empty request body.");
  if (rawBody.length > MAX_BODY_BYTES) return failure(413, "Payload exceeds 12 MB.");

  const auth = await authenticateIngest(request, rawBody);
  if (!auth.ok) return failure(auth.status, auth.message);

  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return failure(400, "Body is not valid JSON.");
  }

  const parsed = ingestBatchSchema.safeParse(json);
  if (!parsed.success) {
    return failure(422, "Payload failed validation.", {
      issues: parsed.error.issues.slice(0, 8).map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  try {
    const outcome = await ingestAlerts(parsed.data, auth.key);

    const service = getServiceClient();
    if (service) {
      await service.from("audit_log").insert({
        actor_id: null,
        action: "ingest.alerts",
        entity: "ingest",
        entity_id: parsed.data.scan_id ?? null,
        metadata: {
          keyPrefix: auth.key.prefix,
          keyName: auth.key.name,
          received: parsed.data.alerts.length,
          created: outcome.created.length,
          merged: outcome.merged.length,
          rejected: outcome.rejected.length,
          imagesStored: outcome.imagesStored,
          imageErrors: outcome.imageErrors,
        },
      });
    }

    return NextResponse.json({
      received: parsed.data.alerts.length,
      created: outcome.created,
      merged: outcome.merged,
      rejected: outcome.rejected,
      imagesStored: outcome.imagesStored,
      imageErrors: outcome.imageErrors,
    });
  } catch (error) {
    console.error("[oline] ingest failed", error);
    return failure(500, "The ingest batch could not be stored.");
  }
}
