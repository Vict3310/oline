import { z } from "zod";

export const ingestImageSchema = z.object({
  kind: z.enum(["before", "after", "heat", "radar", "field_photo"]),
  /** `data:image/…;base64,…` uploads, or an absolute https URL kept as a link. */
  url_or_base64: z.string().min(12).max(8_000_000),
  captured_at: z.string().datetime({ offset: true }).optional(),
});

export const ingestAlertSchema = z.object({
  area_id: z.string().uuid(),
  type: z.enum([
    "illegal_refinery",
    "pipeline_tap",
    "oil_spill",
    "vessel_cluster",
    "clearing",
    "heat_anomaly",
    "other",
  ]),
  severity: z.enum(["critical", "high", "medium", "low"]),
  confidence: z.number().min(0).max(1).nullish(),
  lon: z.number().min(-180).max(180),
  lat: z.number().min(-90).max(90),
  distance_to_asset_m: z.number().int().min(0).max(100_000).nullish(),
  detected_at: z.string().datetime({ offset: true }),
  image_before_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
    .nullish(),
  image_after_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
    .nullish(),
  summary: z.string().trim().min(4).max(600),
  images: z.array(ingestImageSchema).max(6).optional().default([]),
  raw: z.record(z.string(), z.unknown()).optional(),
});

export const ingestBatchSchema = z.object({
  scan_id: z.string().uuid().nullish(),
  model_version: z.string().trim().max(60).optional(),
  alerts: z.array(ingestAlertSchema).min(1).max(50),
});

export const ingestScanSchema = z.object({
  area_id: z.string().uuid().nullish(),
  status: z.enum(["queued", "running", "succeeded", "failed"]),
  started_at: z.string().datetime({ offset: true }).optional(),
  finished_at: z.string().datetime({ offset: true }).nullish(),
  sources: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
  images_processed: z.number().int().min(0).max(1_000_000).optional(),
  alerts_created: z.number().int().min(0).max(10_000).optional(),
  model_version: z.string().trim().max(60).optional(),
  error: z.string().trim().max(2000).nullish(),
});

export type IngestAlertInput = z.infer<typeof ingestAlertSchema>;
export type IngestBatchInput = z.infer<typeof ingestBatchSchema>;
export type IngestScanInput = z.infer<typeof ingestScanSchema>;
