import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { getServiceClient } from "@/lib/supabase/service";

export type IngestKey = {
  id: string;
  orgId: string | null;
  prefix: string;
  name: string;
  scope: string;
};

export type IngestAuth =
  | { ok: true; key: IngestKey }
  | { ok: false; status: number; message: string };

const KEY_PATTERN = /^oln_([a-f0-9]{8})_([A-Za-z0-9_-]{24,})$/;

/** Stored form of a key: SHA-256 hex. The plaintext never touches the database. */
export function hashIngestKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/** Simple in-process window limiter. Per instance only — enough to blunt abuse. */
const RATE_LIMIT = 120;
const WINDOW_MS = 60_000;
const hits = new Map<string, { count: number; resetAt: number }>();

function rateLimited(id: string): boolean {
  const now = Date.now();
  const entry = hits.get(id);
  if (!entry || entry.resetAt <= now) {
    hits.set(id, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT;
}

/**
 * Bearer key plus an HMAC-SHA256 signature over the raw body, using the key
 * itself as the signing secret. Both are required (§7.13).
 */
export async function authenticateIngest(request: Request, rawBody: string): Promise<IngestAuth> {
  const header = request.headers.get("authorization")?.trim() ?? "";
  const token = /^Bearer\s+(.+)$/i.exec(header)?.[1]?.trim() ?? "";
  if (!token) return { ok: false, status: 401, message: "Missing bearer ingest key." };

  const prefix = KEY_PATTERN.exec(token)?.[1];
  if (!prefix) return { ok: false, status: 401, message: "Malformed ingest key." };

  const service = getServiceClient();
  if (!service) return { ok: false, status: 503, message: "Ingest is not configured on this deployment." };

  const { data: row, error } = await service
    .from("api_keys")
    .select("id, org_id, prefix, name, scope, key_hash")
    .eq("prefix", `oln_${prefix}`)
    .is("revoked_at", null)
    .maybeSingle<{
      id: string;
      org_id: string | null;
      prefix: string;
      name: string;
      scope: string;
      key_hash: string;
    }>();

  if (error || !row) return { ok: false, status: 401, message: "Unknown or revoked ingest key." };
  if (row.scope !== "ingest") return { ok: false, status: 403, message: "This key cannot ingest." };
  if (!safeEqual(hashIngestKey(token), row.key_hash)) {
    return { ok: false, status: 401, message: "Unknown or revoked ingest key." };
  }

  const signature = request.headers.get("x-oline-signature")?.trim().toLowerCase() ?? "";
  const hex = signature.startsWith("sha256=") ? signature.slice(7) : signature;
  const expected = createHmac("sha256", token).update(rawBody, "utf8").digest("hex");
  if (!hex || !safeEqual(hex, expected)) {
    return { ok: false, status: 401, message: "Missing or invalid X-Oline-Signature." };
  }

  if (rateLimited(row.id)) {
    return { ok: false, status: 429, message: "Rate limit exceeded; retry in a minute." };
  }

  void service.from("api_keys").update({ last_used_at: new Date().toISOString() }).eq("id", row.id);

  return {
    ok: true,
    key: { id: row.id, orgId: row.org_id, prefix: row.prefix, name: row.name, scope: row.scope },
  };
}
