import { promises as fs } from "node:fs";
import path from "node:path";
import { getServiceClient } from "@/lib/supabase/service";
import type { DemoRequestInput, WaitlistInput } from "@/lib/validation";

const DEV_STORE = path.join(process.cwd(), ".data", "public-leads.jsonl");

type LeadRecord = Record<string, unknown> & { created_at: string };

async function appendLocally(record: LeadRecord) {
  await fs.mkdir(path.dirname(DEV_STORE), { recursive: true });
  await fs.appendFile(DEV_STORE, `${JSON.stringify(record)}\n`, "utf8");
}

/**
 * Persists a lead. Supabase is used when configured; otherwise development
 * writes to .data/public-leads.jsonl and production logs the record so no lead
 * is silently dropped before the database is connected.
 */
async function persist(table: "demo_requests" | "waitlist", record: LeadRecord) {
  const supabase = getServiceClient();

  if (supabase) {
    const { error } = await supabase.from(table).insert(record);
    if (error) throw new Error(`Could not save ${table}: ${error.message}`);
    return;
  }

  if (process.env.NODE_ENV === "production") {
    console.info(`[oline] ${table} (no database configured)`, JSON.stringify(record));
    return;
  }

  await appendLocally({ table, ...record });
}

export async function saveDemoRequest(input: DemoRequestInput) {
  await persist("demo_requests", {
    name: input.fullName,
    company: input.company,
    role: input.role || null,
    email: input.email.toLowerCase(),
    phone: input.phone || null,
    organisation_type: input.organisationType ?? "other",
    area_of_interest: input.areaOfInterest || null,
    approx_km: input.approxKm || null,
    message: input.message || null,
    status: "new",
    source: input.variant === "footer" ? "homepage_footer" : "demo_page",
    created_at: new Date().toISOString(),
  });
}

export async function saveWaitlist(input: WaitlistInput) {
  await persist("waitlist", {
    email: input.email.toLowerCase(),
    name: input.name || null,
    organisation: input.organisation || null,
    interest: input.interest || null,
    created_at: new Date().toISOString(),
  });
}
