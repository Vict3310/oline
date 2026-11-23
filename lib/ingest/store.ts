import type { SupabaseClient } from "@supabase/supabase-js";
import type { Severity } from "@/lib/map/types";
import { getServiceClient } from "@/lib/supabase/service";
import { storeAlertImage } from "@/lib/ingest/images";
import type { IngestAlertInput, IngestBatchInput, IngestScanInput } from "@/lib/ingest/schema";

const SEVERITY_RANK: Record<Severity, number> = { low: 0, medium: 1, high: 2, critical: 3 };

type AreaLookup = { id: string; org_id: string; name: string };

export type IngestOutcome = {
  created: string[];
  merged: string[];
  rejected: { index: number; reason: string }[];
  imagesStored: number;
  imageErrors: number;
};

type ExistingAlert = {
  id: string;
  org_id: string;
  severity: Severity;
  confidence: number | string | null;
  summary: string;
  raw: unknown;
  model_version: string | null;
  image_before_date: string | null;
  image_after_date: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function serviceOrThrow(): SupabaseClient {
  const service = getServiceClient();
  if (!service) throw new Error("Supabase service role is not configured.");
  return service;
}

async function attachImages(
  supabase: SupabaseClient,
  orgId: string,
  alertId: string,
  images: IngestAlertInput["images"],
): Promise<{ stored: number; errors: number }> {
  let stored = 0;
  let errors = 0;

  for (const image of images) {
    const result = await storeAlertImage(supabase, orgId, alertId, image.kind, image.url_or_base64);
    if (result.error) {
      errors += 1;
      console.warn(`[oline] ingest image skipped (${image.kind}): ${result.error}`);
      continue;
    }

    const { error } = await supabase.from("alert_images").insert({
      alert_id: alertId,
      kind: image.kind,
      storage_path: result.path,
      captured_at: image.captured_at ?? null,
      source: "ingest",
    });

    if (error) {
      errors += 1;
      console.warn(`[oline] ingest image row failed (${image.kind}): ${error.message}`);
      continue;
    }
    stored += 1;
  }

  return { stored, errors };
}

/**
 * Validates each detection's area, merges near-duplicates (same area and type
 * within 100 m and 14 days) and inserts the rest as unreleased alerts.
 */
export async function ingestAlerts(
  batch: IngestBatchInput,
  key: { id: string; orgId: string | null },
): Promise<IngestOutcome> {
  const supabase = serviceOrThrow();
  const outcome: IngestOutcome = { created: [], merged: [], rejected: [], imagesStored: 0, imageErrors: 0 };
  const areaCache = new Map<string, AreaLookup | null>();

  async function area(id: string): Promise<AreaLookup | null> {
    if (!areaCache.has(id)) {
      const { data } = await supabase
        .from("watch_areas")
        .select("id, org_id, name")
        .eq("id", id)
        .maybeSingle<AreaLookup>();
      areaCache.set(id, data ?? null);
    }
    return areaCache.get(id) ?? null;
  }

  for (const [index, alert] of batch.alerts.entries()) {
    const watchArea = await area(alert.area_id);
    if (!watchArea) {
      outcome.rejected.push({ index, reason: "Unknown watch area." });
      continue;
    }
    if (key.orgId && key.orgId !== watchArea.org_id) {
      outcome.rejected.push({ index, reason: "Watch area belongs to another organisation." });
      continue;
    }

    const orgId = watchArea.org_id;
    const provenance = {
      keyId: key.id,
      modelVersion: batch.model_version ?? null,
      receivedAt: new Date().toISOString(),
    };

    const { data: duplicateId } = await supabase.rpc("find_duplicate_alert", {
      p_area_id: alert.area_id,
      p_type: alert.type,
      p_lon: alert.lon,
      p_lat: alert.lat,
    });

    if (typeof duplicateId === "string") {
      const { data: existing } = await supabase
        .from("alerts")
        .select(
          "id, org_id, severity, confidence, summary, raw, model_version, image_before_date, image_after_date",
        )
        .eq("id", duplicateId)
        .maybeSingle<ExistingAlert>();

      if (existing) {
        const existingConfidence =
          existing.confidence === null ? null : Number.parseFloat(String(existing.confidence));
        const candidateConfidence = alert.confidence ?? null;
        const nextConfidence =
          existingConfidence === null
            ? candidateConfidence
            : candidateConfidence === null
              ? existingConfidence
              : Math.max(existingConfidence, candidateConfidence);

        const { error } = await supabase
          .from("alerts")
          .update({
            severity:
              SEVERITY_RANK[alert.severity] > SEVERITY_RANK[existing.severity]
                ? alert.severity
                : existing.severity,
            confidence: nextConfidence,
            summary: alert.summary,
            image_before_date: alert.image_before_date ?? existing.image_before_date,
            image_after_date: alert.image_after_date ?? existing.image_after_date,
            model_version: batch.model_version ?? existing.model_version,
            raw: {
              ...(isRecord(existing.raw) ? existing.raw : {}),
              ...(alert.raw ?? {}),
              ingest: provenance,
            },
          })
          .eq("id", existing.id);

        if (error) {
          outcome.rejected.push({ index, reason: `Could not merge the detection: ${error.message}` });
          continue;
        }

        const images = await attachImages(supabase, orgId, existing.id, alert.images);
        outcome.imagesStored += images.stored;
        outcome.imageErrors += images.errors;
        outcome.merged.push(existing.id);
        continue;
      }
    }

    const { data: created, error } = await supabase
      .from("alerts")
      .insert({
        org_id: orgId,
        area_id: alert.area_id,
        scan_id: batch.scan_id ?? null,
        type: alert.type,
        severity: alert.severity,
        confidence: alert.confidence ?? null,
        location: `SRID=4326;POINT(${alert.lon} ${alert.lat})`,
        distance_to_asset_m: alert.distance_to_asset_m ?? null,
        detected_at: alert.detected_at,
        image_before_date: alert.image_before_date ?? null,
        image_after_date: alert.image_after_date ?? null,
        summary: alert.summary,
        status: "new",
        released: false,
        model_version: batch.model_version ?? null,
        raw: { ...(alert.raw ?? {}), ingest: provenance },
      })
      .select("id")
      .single<{ id: string }>();

    if (error || !created) {
      outcome.rejected.push({ index, reason: error?.message ?? "Insert failed." });
      continue;
    }

    const images = await attachImages(supabase, orgId, created.id, alert.images);
    outcome.imagesStored += images.stored;
    outcome.imageErrors += images.errors;
    outcome.created.push(created.id);
  }

  return outcome;
}

export type ScanResult =
  | { ok: true; id: string; orgId: string }
  | { ok: false; status: number; message: string };

/** Records an ingest scan run, resolving the organisation from the area or key. */
export async function recordScan(
  input: IngestScanInput,
  key: { id: string; orgId: string | null },
): Promise<ScanResult> {
  const supabase = serviceOrThrow();
  let orgId = key.orgId;

  if (input.area_id) {
    const { data: watchArea } = await supabase
      .from("watch_areas")
      .select("id, org_id")
      .eq("id", input.area_id)
      .maybeSingle<{ id: string; org_id: string }>();

    if (!watchArea) return { ok: false, status: 422, message: "Unknown watch area." };
    if (key.orgId && key.orgId !== watchArea.org_id) {
      return { ok: false, status: 422, message: "Watch area belongs to another organisation." };
    }
    orgId = watchArea.org_id;
  }

  if (!orgId) {
    return { ok: false, status: 422, message: "Provide area_id or use a key bound to an organisation." };
  }

  const { data, error } = await supabase
    .from("scans")
    .insert({
      org_id: orgId,
      area_id: input.area_id ?? null,
      status: input.status,
      started_at: input.started_at ?? new Date().toISOString(),
      finished_at: input.finished_at ?? null,
      sources: input.sources ?? [],
      images_processed: input.images_processed ?? 0,
      alerts_created: input.alerts_created ?? 0,
      model_version: input.model_version ?? null,
      error: input.error ?? null,
    })
    .select("id")
    .single<{ id: string }>();

  if (error || !data) {
    return { ok: false, status: 500, message: error?.message ?? "Scan could not be recorded." };
  }

  return { ok: true, id: data.id, orgId };
}
