import { apiKeyPrefix, keysMatch } from "@/lib/api-keys";
import { getServiceClient } from "@/lib/supabase/service";

export type CustomerKey = { id: string; orgId: string; name: string; prefix: string };

export type CustomerAuth =
  | { ok: true; key: CustomerKey }
  | { ok: false; status: number; message: string };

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
 * Read-only customer API auth (§7.11): a `customer_read` key bound to one
 * organisation. No HMAC is needed for GETs, but the key is hashed at rest,
 * revocable and rate-limited.
 */
export async function authenticateCustomer(request: Request): Promise<CustomerAuth> {
  const header = request.headers.get("authorization")?.trim() ?? "";
  const token = /^Bearer\s+(.+)$/i.exec(header)?.[1]?.trim() ?? "";
  if (!token) return { ok: false, status: 401, message: "Missing bearer API key." };

  const prefix = apiKeyPrefix(token);
  if (!prefix) return { ok: false, status: 401, message: "Malformed API key." };

  const service = getServiceClient();
  if (!service) return { ok: false, status: 503, message: "The customer API is not configured." };

  const { data: row, error } = await service
    .from("api_keys")
    .select("id, org_id, name, prefix, scope, key_hash")
    .eq("prefix", prefix)
    .is("revoked_at", null)
    .maybeSingle<{
      id: string;
      org_id: string | null;
      name: string;
      prefix: string;
      scope: string;
      key_hash: string;
    }>();

  if (error || !row) return { ok: false, status: 401, message: "Unknown or revoked API key." };
  if (row.scope !== "customer_read") {
    return { ok: false, status: 403, message: "This key is not a customer read key." };
  }
  if (!row.org_id) return { ok: false, status: 403, message: "This key is not bound to an organisation." };
  if (!keysMatch(token, row.key_hash)) {
    return { ok: false, status: 401, message: "Unknown or revoked API key." };
  }
  if (rateLimited(row.id)) {
    return { ok: false, status: 429, message: "Rate limit exceeded; retry in a minute." };
  }

  void service.from("api_keys").update({ last_used_at: new Date().toISOString() }).eq("id", row.id);

  return {
    ok: true,
    key: { id: row.id, orgId: row.org_id, name: row.name, prefix: row.prefix },
  };
}
