import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const configured = Boolean(url && anonKey && serviceKey);

const adminEmail = process.env.E2E_ORG_ADMIN_EMAIL ?? "admin@deltapipeline.example";
const password =
  process.env.E2E_PASSWORD?.trim() || process.env.SEED_PASSWORD?.trim() || "Oline-demo-2026!";

describe.skipIf(!configured)("RLS isolation against the live project", () => {
  let anon: SupabaseClient;
  let service: SupabaseClient;
  let deltaId = "";
  let bonnyId = "";
  let pendingId: string | null = null;

  beforeAll(async () => {
    service = createClient(url!, serviceKey!, { auth: { persistSession: false } });
    anon = createClient(url!, anonKey!, { auth: { persistSession: false } });

    const { data: orgs, error: orgError } = await service
      .from("organisations")
      .select("id, slug")
      .in("slug", ["delta-pipeline-security", "bonny-energy"]);
    if (orgError) throw orgError;
    deltaId = (orgs ?? []).find((org) => org.slug === "delta-pipeline-security")?.id ?? "";
    bonnyId = (orgs ?? []).find((org) => org.slug === "bonny-energy")?.id ?? "";
    expect(deltaId).not.toBe("");
    expect(bonnyId).not.toBe("");

    const { data: pending } = await service
      .from("alerts")
      .select("id")
      .eq("org_id", deltaId)
      .eq("released", false)
      .limit(1)
      .maybeSingle<{ id: string }>();
    pendingId = pending?.id ?? null;

    const { error } = await anon.auth.signInWithPassword({ email: adminEmail, password });
    if (error) throw error;
  });

  afterAll(async () => {
    await anon.auth.signOut();
  });

  it("sees only its own organisation", async () => {
    const { data: orgs, error } = await anon.from("organisations").select("id, name");
    expect(error).toBeNull();
    expect(orgs?.length).toBe(1);
    expect(orgs?.[0]?.id).toBe(deltaId);

    const { data: foreign } = await anon
      .from("organisations")
      .select("id, name")
      .eq("id", bonnyId)
      .maybeSingle();
    expect(foreign).toBeNull();
  });

  it("sees only released alerts for its organisation", async () => {
    const { data: alerts, error } = await anon
      .from("alerts")
      .select("id, org_id, released")
      .limit(250);
    expect(error).toBeNull();
    expect(alerts && alerts.length > 0).toBe(true);
    for (const alert of alerts ?? []) {
      expect(alert.org_id).toBe(deltaId);
      expect(alert.released).toBe(true);
    }

    if (pendingId) {
      const { data: hidden } = await anon
        .from("alerts")
        .select("id")
        .eq("id", pendingId)
        .maybeSingle();
      expect(hidden).toBeNull();
    }
  });

  it("cannot read another organisation's watch areas", async () => {
    const { data: foreignAreas, error } = await anon
      .from("watch_areas")
      .select("id, org_id")
      .eq("org_id", bonnyId);
    expect(error).toBeNull();
    expect(foreignAreas).toEqual([]);
  });
});
