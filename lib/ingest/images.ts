import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ALERT_IMAGE_BUCKET } from "@/lib/alerts/constants";

const DATA_URI = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i;
const REMOTE_URL = /^https:\/\/[^\s]+$/i;
const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const MAX_BYTES = 5 * 1024 * 1024;

export type StoredImage = { path: string; error?: undefined } | { path?: undefined; error: string };

/**
 * Base64 images are decoded and uploaded to the private bucket. Absolute https
 * URLs are stored as links and resolved directly by the app — the server never
 * fetches a caller-supplied URL, which avoids SSRF.
 */
export async function storeAlertImage(
  supabase: SupabaseClient,
  orgId: string,
  alertId: string,
  kind: string,
  value: string,
): Promise<StoredImage> {
  if (REMOTE_URL.test(value)) return { path: value };

  const match = DATA_URI.exec(value.trim());
  if (!match) return { error: "Image must be a base64 data URI or an https URL." };

  const contentType = (match[1] ?? "image/jpeg").toLowerCase();
  const buffer = Buffer.from((match[2] ?? "").replace(/\s/g, ""), "base64");
  if (buffer.byteLength === 0) return { error: "Image decoded to zero bytes." };
  if (buffer.byteLength > MAX_BYTES) return { error: "Image is larger than 5 MB." };

  const extension = EXTENSIONS[contentType];
  const path = `${orgId}/alerts/${alertId}/${kind}-${randomUUID()}.${extension}`;

  const { error } = await supabase.storage.from(ALERT_IMAGE_BUCKET).upload(path, buffer, {
    contentType,
    upsert: false,
  });

  if (error) return { error: error.message };
  return { path };
}
