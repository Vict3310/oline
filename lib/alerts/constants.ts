/** Private Storage bucket that holds alert imagery, including field photos. */
export const ALERT_IMAGE_BUCKET = "alert-images";

/** Client compresses before upload; this is the server-side ceiling. */
export const MAX_FIELD_PHOTO_BYTES = 5 * 1024 * 1024;

export const FIELD_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** Signed image links are deliberately short-lived (§10). */
export const ALERT_IMAGE_URL_TTL_SECONDS = 60 * 60;
