"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isStaff } from "@/lib/auth/roles";
import { getSessionContext } from "@/lib/auth/session";
import type { ProfileRow } from "@/lib/auth/types";
import { DEMO_STATUSES } from "@/lib/admin/constants";
import { dispatchAlertNotifications } from "@/lib/notifications/dispatch";
import { createServerSupabase } from "@/lib/supabase/server";
import { getServiceClient } from "@/lib/supabase/service";

export type AdminActionState = { status: "success" | "error"; message: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function failure(message: string): AdminActionState {
  return { status: "error", message };
}

type StaffOutcome =
  | { ok: true; profile: ProfileRow }
  | { ok: false; state: AdminActionState };

async function staffOnly(): Promise<StaffOutcome> {
  const context = await getSessionContext();
  if (!context?.profile) {
    return { ok: false, state: failure("Your session ended. Sign in again.") };
  }
  if (!isStaff(context.profile.role)) {
    return { ok: false, state: failure("Only Oline staff can use the admin console.") };
  }
  return { ok: true, profile: context.profile };
}

function databaseMessage(message: string | undefined): string {
  const text = message ?? "";
  if (/permission denied|row-level security/i.test(text)) {
    return "This account is not allowed to make that change.";
  }
  return "The change could not be saved. Please try again.";
}

/* ------------------------------------------------------------------ */
/* Organisations                                                       */
/* ------------------------------------------------------------------ */

const organisationSchema = z.object({
  id: z.string().regex(UUID),
  status: z.enum(["pending", "active", "suspended"]),
  plan: z.enum(["pilot", "standard", "enterprise"]),
  quota: z.coerce.number().min(0, "Quota cannot be negative.").max(1_000_000),
});

export async function updateOrganisationAction(formData: FormData): Promise<AdminActionState> {
  const parsed = organisationSchema.safeParse({
    id: formData.get("id")?.toString() ?? "",
    status: formData.get("status"),
    plan: formData.get("plan"),
    quota: formData.get("quota"),
  });

  if (!parsed.success) {
    return failure(parsed.error.issues[0]?.message ?? "Check the organisation details.");
  }

  const auth = await staffOnly();
  if (!auth.ok) return auth.state;

  const supabase = await createServerSupabase();
  if (!supabase) return failure("Supabase is not connected.");

  const { data: before } = await supabase
    .from("organisations")
    .select("name, status, plan, km_quota")
    .eq("id", parsed.data.id)
    .maybeSingle<{ name: string; status: string; plan: string; km_quota: number | string }>();

  if (!before) return failure("That organisation no longer exists.");

  const { error } = await supabase
    .from("organisations")
    .update({
      status: parsed.data.status,
      plan: parsed.data.plan,
      km_quota: parsed.data.quota,
    })
    .eq("id", parsed.data.id);

  if (error) return failure(databaseMessage(error.message));

  await supabase.from("audit_log").insert({
    actor_id: auth.profile.id,
    org_id: parsed.data.id,
    action: "organisation.updated",
    entity: "organisation",
    entity_id: parsed.data.id,
    metadata: {
      name: before.name,
      status: { from: before.status, to: parsed.data.status },
      plan: { from: before.plan, to: parsed.data.plan },
      quotaKm: { from: Number(before.km_quota), to: parsed.data.quota },
    },
  });

  revalidatePath("/admin");
  revalidatePath("/admin/organisations");

  const label =
    parsed.data.status === "active"
      ? "approved"
      : parsed.data.status === "suspended"
        ? "suspended"
        : "returned to pending";
  return { status: "success", message: `${before.name} ${label}.` };
}

/* ------------------------------------------------------------------ */
/* Review queue                                                        */
/* ------------------------------------------------------------------ */

const reviewSchema = z.object({
  id: z.string().regex(UUID),
  decision: z.enum(["save", "release", "reject"]),
  severity: z.enum(["critical", "high", "medium", "low"]),
  type: z.enum([
    "illegal_refinery",
    "pipeline_tap",
    "oil_spill",
    "vessel_cluster",
    "clearing",
    "heat_anomaly",
    "other",
  ]),
  summary: z.string().trim().min(4, "Write a short summary before saving.").max(600),
  reason: z.string().trim().max(400).optional(),
});

export async function reviewAlertAction(formData: FormData): Promise<AdminActionState> {
  const parsed = reviewSchema.safeParse({
    id: formData.get("id")?.toString() ?? "",
    decision: formData.get("decision"),
    severity: formData.get("severity"),
    type: formData.get("type"),
    summary: formData.get("summary"),
    reason: formData.get("reason")?.toString() || undefined,
  });

  if (!parsed.success) {
    return failure(parsed.error.issues[0]?.message ?? "Check the review fields.");
  }

  if (parsed.data.decision === "reject" && !parsed.data.reason) {
    return failure("Add a reason before rejecting the detection.");
  }

  const auth = await staffOnly();
  if (!auth.ok) return auth.state;

  const supabase = await createServerSupabase();
  if (!supabase) return failure("Supabase is not connected.");

  const { data: alert } = await supabase
    .from("alerts")
    .select("id, org_id, released, rejected")
    .eq("id", parsed.data.id)
    .maybeSingle<{ id: string; org_id: string; released: boolean; rejected: boolean }>();

  if (!alert) return failure("That detection no longer exists.");
  if (alert.released) return failure("This detection has already been released.");

  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {
    severity: parsed.data.severity,
    type: parsed.data.type,
    summary: parsed.data.summary,
    reviewed_at: now,
    reviewed_by: auth.profile.id,
  };

  let note: string;
  if (parsed.data.decision === "release") {
    patch.released = true;
    patch.released_at = now;
    patch.released_by = auth.profile.id;
    patch.rejected = false;
    patch.rejection_reason = null;
    note = "Released to the organisation by Oline review.";
  } else if (parsed.data.decision === "reject") {
    patch.rejected = true;
    patch.rejection_reason = parsed.data.reason;
    patch.released = false;
    note = `Rejected in review: ${parsed.data.reason}`;
  } else {
    note = "Severity, type and summary updated in review.";
  }

  const { error } = await supabase.from("alerts").update(patch).eq("id", alert.id);
  if (error) return failure(databaseMessage(error.message));

  await supabase.from("alert_events").insert({
    alert_id: alert.id,
    actor_id: auth.profile.id,
    action: "note_added",
    note,
  });

  await supabase.from("audit_log").insert({
    actor_id: auth.profile.id,
    org_id: alert.org_id,
    action:
      parsed.data.decision === "release"
        ? "alert.released"
        : parsed.data.decision === "reject"
          ? "alert.rejected"
          : "alert.reviewed",
    entity: "alert",
    entity_id: alert.id,
    metadata: {
      severity: parsed.data.severity,
      type: parsed.data.type,
      reason: parsed.data.reason ?? null,
    },
  });

  revalidatePath("/admin");
  revalidatePath("/admin/review");
  revalidatePath("/app/alerts");
  revalidatePath(`/app/alerts/${alert.id}`);
  revalidatePath("/app/map");

  if (parsed.data.decision !== "release") {
    return {
      status: "success",
      message:
        parsed.data.decision === "reject"
          ? "Detection rejected and kept out of the customer app."
          : "Review saved.",
    };
  }

  let message = "Released to the organisation.";
  try {
    const dispatch = await dispatchAlertNotifications(alert.id);
    const parts: string[] = [];
    if (dispatch.sent > 0) parts.push(`${dispatch.sent} notification${dispatch.sent === 1 ? "" : "s"} sent`);
    if (dispatch.failed > 0) parts.push(`${dispatch.failed} failed`);
    if (dispatch.suppressed > 0) parts.push(`${dispatch.suppressed} held by quiet hours`);
    message += parts.length > 0 ? ` ${parts.join(", ")}.` : " No notification recipients matched.";
  } catch (error) {
    console.error("[oline] notification dispatch failed", error);
    message += " Notifications could not be dispatched — check System health.";
  }

  return { status: "success", message };
}

/* ------------------------------------------------------------------ */
/* Demo requests                                                       */
/* ------------------------------------------------------------------ */

const demoSchema = z.object({
  id: z.string().regex(UUID),
  status: z.enum(DEMO_STATUSES),
  notes: z.string().trim().max(2000).optional(),
});

export async function moveDemoRequestAction(formData: FormData): Promise<AdminActionState> {
  const parsed = demoSchema.safeParse({
    id: formData.get("id")?.toString() ?? "",
    status: formData.get("status"),
    notes: formData.get("notes")?.toString() ?? undefined,
  });

  if (!parsed.success) {
    return failure(parsed.error.issues[0]?.message ?? "Check the demo request.");
  }

  const auth = await staffOnly();
  if (!auth.ok) return auth.state;

  const service = getServiceClient();
  if (!service) return failure("The service role key is not configured, so demo requests cannot be changed.");

  const patch: Record<string, unknown> = { status: parsed.data.status };
  if (parsed.data.notes !== undefined) patch.notes = parsed.data.notes || null;

  const { data, error } = await service
    .from("demo_requests")
    .update(patch)
    .eq("id", parsed.data.id)
    .select("company, status")
    .maybeSingle<{ company: string; status: string }>();

  if (error || !data) return failure(databaseMessage(error?.message));

  const supabase = await createServerSupabase();
  if (supabase) {
    await supabase.from("audit_log").insert({
      actor_id: auth.profile.id,
      action: "demo_request.updated",
      entity: "demo_request",
      entity_id: parsed.data.id,
      metadata: { company: data.company, status: data.status, notesChanged: parsed.data.notes !== undefined },
    });
  }

  revalidatePath("/admin");
  revalidatePath("/admin/demo-requests");
  return { status: "success", message: `${data.company} moved to ${data.status}.` };
}
