import { createHash, createHmac, randomBytes } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local", quiet: true });

export const password =
  process.env.E2E_PASSWORD?.trim() || process.env.SEED_PASSWORD?.trim() || "";
if (!password) console.warn("Sign-in tests need SEED_PASSWORD or E2E_PASSWORD in .env.local.");

export const accounts = {
  staff: process.env.E2E_STAFF_EMAIL ?? "staff@olineindustries.ng",
  orgAdmin: process.env.E2E_ORG_ADMIN_EMAIL ?? "admin@deltapipeline.example",
  analyst: process.env.E2E_ANALYST_EMAIL ?? "analyst@deltapipeline.example",
};

type ServiceClient = SupabaseClient;

export function serviceClient(): ServiceClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Playwright needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function deltaOrgId(): Promise<string> {
  const service = serviceClient();
  const { data, error } = await service
    .from("organisations")
    .select("id")
    .eq("slug", "delta-pipeline-security")
    .maybeSingle<{ id: string }>();
  if (error || !data) throw new Error(error?.message ?? "Delta organisation not found; run npm run seed.");
  return data.id;
}

export async function deltaAreaId(): Promise<string> {
  const service = serviceClient();
  const orgId = await deltaOrgId();
  const { data, error } = await service
    .from("watch_areas")
    .select("id")
    .eq("org_id", orgId)
    .order("created_at")
    .limit(1)
    .maybeSingle<{ id: string }>();
  if (error || !data) throw new Error(error?.message ?? "Delta watch area not found; run npm run seed.");
  return data.id;
}

export async function createAlertFixture(input: {
  released: boolean;
  status?: "new" | "under_review" | "confirmed" | "false_alarm" | "resolved";
  detectedAt?: string;
  summary: string;
}): Promise<string> {
  const service = serviceClient();
  const [orgId, areaId] = await Promise.all([deltaOrgId(), deltaAreaId()]);
  const now = new Date().toISOString();

  const { data, error } = await service
    .from("alerts")
    .insert({
      org_id: orgId,
      area_id: areaId,
      type: "pipeline_tap",
      severity: "high",
      confidence: 0.87,
      location: "SRID=4326;POINT(6.72335 4.78307)",
      distance_to_asset_m: 240,
      detected_at: input.detectedAt ?? now,
      summary: input.summary,
      status: input.status ?? "new",
      released: input.released,
      released_at: input.released ? now : null,
      model_version: "e2e-hardening",
      raw: { demo: false, e2e: true },
    })
    .select("id")
    .single<{ id: string }>();

  if (error || !data) throw new Error(error?.message ?? "Could not create alert fixture.");
  return data.id;
}

export async function cleanupAlert(alertId: string): Promise<void> {
  const service = serviceClient();
  await service.from("audit_log").delete().eq("entity_id", alertId);
  await service.from("alerts").delete().eq("id", alertId);
}

export async function createIngestKey(): Promise<{ id: string; key: string }> {
  const service = serviceClient();
  const orgId = await deltaOrgId();
  const prefixHex = randomBytes(4).toString("hex");
  const key = `oln_${prefixHex}_${randomBytes(24).toString("base64url")}`;

  const { data, error } = await service
    .from("api_keys")
    .insert({
      org_id: orgId,
      name: `E2E ingest ${Date.now()}`,
      prefix: `oln_${prefixHex}`,
      key_hash: createHash("sha256").update(key).digest("hex"),
      scope: "ingest",
    })
    .select("id")
    .single<{ id: string }>();

  if (error || !data) throw new Error(error?.message ?? "Could not create ingest key.");
  return { id: data.id, key };
}

export async function cleanupIngestKey(keyId: string): Promise<void> {
  await serviceClient().from("api_keys").delete().eq("id", keyId);
}

export function sign(body: string, key: string): string {
  return createHmac("sha256", key).update(body, "utf8").digest("hex");
}

export async function cleanupSignup(email: string): Promise<void> {
  const service = serviceClient();
  const { data } = await service.auth.admin.listUsers({ page: 1, perPage: 200 });
  const user = data.users.find((candidate) => candidate.email?.toLowerCase() === email.toLowerCase());
  if (!user) return;

  const { data: profile } = await service
    .from("profiles")
    .select("org_id")
    .eq("id", user.id)
    .maybeSingle<{ org_id: string | null }>();

  await service.auth.admin.deleteUser(user.id);
  if (profile?.org_id) {
    await service.from("organisations").delete().eq("id", profile.org_id);
  }
}

export async function alertStatus(alertId: string): Promise<string | null> {
  const { data } = await serviceClient()
    .from("alerts")
    .select("status")
    .eq("id", alertId)
    .maybeSingle<{ status: string }>();
  return data?.status ?? null;
}

export async function alertReleased(alertId: string): Promise<boolean | null> {
  const { data } = await serviceClient()
    .from("alerts")
    .select("released")
    .eq("id", alertId)
    .maybeSingle<{ released: boolean }>();
  return data?.released ?? null;
}
