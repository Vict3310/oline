import type { SupabaseClient } from "@supabase/supabase-js";
import { ALERT_IMAGE_BUCKET, ALERT_IMAGE_URL_TTL_SECONDS } from "@/lib/alerts/constants";

const DEMO_PREFIX = "demo/";
const ABSOLUTE_URL = /^https?:\/\//i;

/**
 * Demo alerts store `demo/<file>` paths that map to the illustrative media in
 * `public/media`. Live imagery is stored in the private `alert-images` bucket
 * and served through signed URLs (see `signAlertImage`).
 */
export function resolveAlertImage(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith(DEMO_PREFIX)) return `/media/${path.slice(DEMO_PREFIX.length)}`;
  return path;
}

/** True when the alert is using the illustrative public-domain placeholder set. */
export function isIllustrativeImage(path: string | null): boolean {
  if (!path) return false;
  return path.startsWith(DEMO_PREFIX) || path.startsWith("/media/");
}

/** Resolve a stored path to something the browser can load. */
export async function signAlertImage(
  supabase: SupabaseClient,
  path: string | null | undefined,
): Promise<string | null> {
  if (!path) return null;

  const resolved = resolveAlertImage(path);
  if (!resolved) return null;
  if (resolved !== path || ABSOLUTE_URL.test(resolved)) return resolved;

  const { data, error } = await supabase.storage
    .from(ALERT_IMAGE_BUCKET)
    .createSignedUrl(path, ALERT_IMAGE_URL_TTL_SECONDS);

  if (error) {
    console.error("[oline] could not sign alert image", error);
    return null;
  }

  return data.signedUrl;
}
