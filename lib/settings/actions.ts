"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { mintApiKey } from "@/lib/api-keys";
import { canManageOrganisation } from "@/lib/auth/roles";
import { getSessionContext } from "@/lib/auth/session";
import type { OrganisationRow, ProfileRow } from "@/lib/auth/types";
import { sendRuleTest } from "@/lib/notifications/test";
import { parseQuietHours, parseRecipients } from "@/lib/notifications/rules";
import type { NotificationRule } from "@/lib/notifications/types";
import { createServerSupabase } from "@/lib/supabase/server";
import { getServiceClient } from "@/lib/supabase/service";
import { postWebhookJson, resolvePublicWebhookUrl, WebhookUrlError } from "@/lib/webhooks/guard";

export type SettingsState = {
  status: "success" | "error";
  message: string;
  secret?: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function failure(message: string): SettingsState {
  return { status: "error", message };
}

type AdminOutcome =
  | { ok: true; profile: ProfileRow; organisation: OrganisationRow }
  | { ok: false; state: SettingsState };

async function adminOnly(): Promise<AdminOutcome> {
  const context = await getSessionContext();
  if (!context?.profile || !context.organisation) {
    return { ok: false, state: failure("Your session ended. Sign in again.") };
  }
  if (!canManageOrganisation(context.profile.role)) {
    return { ok: false, state: failure("Only an organisation admin can change settings.") };
  }
  return { ok: true, profile: context.profile, organisation: context.organisation };
}

async function audit(
  action: string,
  entity: string,
  entityId: string | null,
  metadata: Record<string, unknown>,
  orgId: string,
  actorId: string,
) {
  const supabase = await createServerSupabase();
  if (!supabase) return;
  await supabase.from("audit_log").insert({
    actor_id: actorId,
    org_id: orgId,
    action,
    entity,
    entity_id: entityId,
    metadata,
  });
}

/* ------------------------------------------------------------------ */
/* Organisation profile                                                */
/* ------------------------------------------------------------------ */

const profileSchema = z.object({
  name: z.string().trim().min(2, "Organisation name is too short.").max(80),
  country: z.string().trim().min(2, "Use a two-letter country code.").max(60),
});

export async function updateOrgProfileAction(formData: FormData): Promise<SettingsState> {
  const parsed = profileSchema.safeParse({
    name: formData.get("name"),
    country: formData.get("country"),
  });
  if (!parsed.success) return failure(parsed.error.issues[0]?.message ?? "Check the profile.");

  const auth = await adminOnly();
  if (!auth.ok) return auth.state;

  const supabase = await createServerSupabase();
  if (!supabase) return failure("Supabase is not connected.");

  const { error } = await supabase
    .from("organisations")
    .update({ name: parsed.data.name, country: parsed.data.country })
    .eq("id", auth.organisation.id);

  if (error) return failure(error.message);

  await audit(
    "organisation.profile_updated",
    "organisation",
    auth.organisation.id,
    { name: parsed.data.name, country: parsed.data.country },
    auth.organisation.id,
    auth.profile.id,
  );

  revalidatePath("/app/settings");
  revalidatePath("/app");
  return { status: "success", message: "Organisation profile updated." };
}

/* ------------------------------------------------------------------ */
/* Notification rules                                                  */
/* ------------------------------------------------------------------ */

const ALERT_TYPES = [
  "illegal_refinery",
  "pipeline_tap",
  "oil_spill",
  "vessel_cluster",
  "clearing",
  "heat_anomaly",
  "other",
] as const;

const ruleSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "Give the rule a name.").max(60),
  minSeverity: z.enum(["critical", "high", "medium", "low"]),
  alertTypes: z.array(z.enum(ALERT_TYPES)).max(7),
  channels: z
    .array(z.enum(["email", "sms", "whatsapp", "webhook"]))
    .min(1, "Choose at least one channel."),
  notifyAdmins: z.boolean(),
  users: z.array(z.string().regex(UUID)).max(20),
  emails: z.string().max(2000),
  phones: z.string().max(1000),
  quietStart: z.string().max(5).optional(),
  quietEnd: z.string().max(5).optional(),
  timezone: z.string().trim().max(60),
  active: z.boolean(),
});

function splitLines(value: string): string[] {
  return value
    .split(/[\s,;]+/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function buildRecipients(input: z.infer<typeof ruleSchema>): { recipients: NotificationRule["recipients"]; error?: string } {
  const recipients: NotificationRule["recipients"] = [];
  if (input.notifyAdmins) recipients.push({ kind: "role", value: "org_admin" });
  for (const userId of input.users) recipients.push({ kind: "user", value: userId });

  for (const email of splitLines(input.emails)) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { recipients: [], error: `Not an email address: ${email}` };
    recipients.push({ kind: "email", value: email });
  }
  for (const phone of splitLines(input.phones)) {
    if (!/^\+?[0-9 ()-]{7,20}$/.test(phone)) return { recipients: [], error: `Not a phone number: ${phone}` };
    recipients.push({ kind: "phone", value: phone });
  }

  return { recipients };
}

export async function saveNotificationRuleAction(formData: FormData): Promise<SettingsState> {
  const parsed = ruleSchema.safeParse({
    id: formData.get("id")?.toString() || undefined,
    name: formData.get("name"),
    minSeverity: formData.get("minSeverity"),
    alertTypes: formData.getAll("alertTypes").map(String),
    channels: formData.getAll("channels").map(String),
    notifyAdmins: formData.get("notifyAdmins") === "on",
    users: formData.getAll("users").map(String).filter(Boolean),
    emails: formData.get("emails")?.toString() ?? "",
    phones: formData.get("phones")?.toString() ?? "",
    quietStart: formData.get("quietStart")?.toString() || undefined,
    quietEnd: formData.get("quietEnd")?.toString() || undefined,
    timezone: formData.get("timezone")?.toString() || "Africa/Lagos",
    active: formData.get("active") === "on",
  });

  if (!parsed.success) return failure(parsed.error.issues[0]?.message ?? "Check the rule.");
  if (parsed.data.id && !UUID.test(parsed.data.id)) return failure("That rule could not be identified.");

  const { recipients, error: recipientError } = buildRecipients(parsed.data);
  if (recipientError) return failure(recipientError);
  if (recipients.length === 0) {
    return failure("Add at least one recipient: admins, a user, an email or a phone number.");
  }

  const quiet = { start: parsed.data.quietStart, end: parsed.data.quietEnd };
  if ((quiet.start && !quiet.end) || (!quiet.start && quiet.end)) {
    return failure("Set both quiet-hour times or neither.");
  }
  for (const value of [quiet.start, quiet.end]) {
    if (value && !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
      return failure("Quiet hours must use HH:MM.");
    }
  }

  const auth = await adminOnly();
  if (!auth.ok) return auth.state;

  const service = getServiceClient();
  if (!service) return failure("The service role key is not configured.");

  const payload = {
    org_id: auth.organisation.id,
    name: parsed.data.name,
    min_severity: parsed.data.minSeverity,
    alert_types: parsed.data.alertTypes,
    channels: parsed.data.channels,
    recipients,
    quiet_hours: quiet.start && quiet.end ? { ...quiet, timezone: parsed.data.timezone } : {},
    active: parsed.data.active,
  };

  if (parsed.data.id) {
    const { error } = await service
      .from("notification_rules")
      .update(payload)
      .eq("id", parsed.data.id)
      .eq("org_id", auth.organisation.id);
    if (error) return failure(error.message);
  } else {
    const { error } = await service.from("notification_rules").insert(payload);
    if (error) return failure(error.message);
  }

  await audit(
    "notification_rule.saved",
    "notification_rule",
    parsed.data.id ?? null,
    { name: payload.name, channels: payload.channels, minSeverity: payload.min_severity },
    auth.organisation.id,
    auth.profile.id,
  );

  revalidatePath("/app/settings");
  return { status: "success", message: "Notification rule saved." };
}

export async function sendRuleTestAction(formData: FormData): Promise<SettingsState> {
  const id = formData.get("id")?.toString() ?? "";
  if (!UUID.test(id)) return failure("That rule could not be identified.");

  const auth = await adminOnly();
  if (!auth.ok) return auth.state;

  const service = getServiceClient();
  if (!service) return failure("The service role key is not configured.");

  const { data: row } = await service
    .from("notification_rules")
    .select("id, name, min_severity, alert_types, channels, recipients, quiet_hours, active")
    .eq("id", id)
    .eq("org_id", auth.organisation.id)
    .maybeSingle<{
      id: string;
      name: string;
      min_severity: NotificationRule["minSeverity"];
      alert_types: NotificationRule["alertTypes"] | null;
      channels: NotificationRule["channels"] | null;
      recipients: unknown;
      quiet_hours: unknown;
      active: boolean;
    }>();

  if (!row) return failure("That rule no longer exists.");

  const rule: NotificationRule = {
    id: row.id,
    name: row.name,
    minSeverity: row.min_severity,
    alertTypes: row.alert_types ?? [],
    channels: row.channels ?? ["email"],
    recipients: parseRecipients(row.recipients),
    quietHours: parseQuietHours(row.quiet_hours),
    active: row.active,
  };

  const result = await sendRuleTest(auth.organisation.id, rule);

  await audit(
    "notification_rule.tested",
    "notification_rule",
    rule.id,
    { email: result.email, sms: result.sms, webhook: result.webhook, failed: result.failed },
    auth.organisation.id,
    auth.profile.id,
  );

  return { status: result.ok ? "success" : "error", message: result.message };
}

/* ------------------------------------------------------------------ */
/* API keys                                                            */
/* ------------------------------------------------------------------ */

const keySchema = z.object({
  name: z.string().trim().min(2, "Name the key so you can recognise it.").max(60),
});

export async function createApiKeyAction(formData: FormData): Promise<SettingsState> {
  const parsed = keySchema.safeParse({ name: formData.get("name") });
  if (!parsed.success) return failure(parsed.error.issues[0]?.message ?? "Check the key name.");

  const auth = await adminOnly();
  if (!auth.ok) return auth.state;

  const service = getServiceClient();
  if (!service) return failure("The service role key is not configured.");

  const { count } = await service
    .from("api_keys")
    .select("id", { count: "exact", head: true })
    .eq("org_id", auth.organisation.id)
    .is("revoked_at", null);

  if ((count ?? 0) >= 20) return failure("Revoke an old key before creating another (limit 20).");

  const minted = mintApiKey();
  const { data, error } = await service
    .from("api_keys")
    .insert({
      org_id: auth.organisation.id,
      name: parsed.data.name,
      prefix: minted.prefix,
      key_hash: minted.hash,
      scope: "customer_read",
      created_by: auth.profile.id,
    })
    .select("id")
    .single<{ id: string }>();

  if (error || !data) return failure(error?.message ?? "The key could not be created.");

  await audit(
    "api_key.created",
    "api_key",
    data.id,
    { name: parsed.data.name, prefix: minted.prefix, scope: "customer_read" },
    auth.organisation.id,
    auth.profile.id,
  );

  revalidatePath("/app/settings");
  return {
    status: "success",
    message: "API key created. Copy it now; it will not be shown again.",
    secret: minted.key,
  };
}

export async function revokeApiKeyAction(formData: FormData): Promise<SettingsState> {
  const id = formData.get("id")?.toString() ?? "";
  if (!UUID.test(id)) return failure("That key could not be identified.");

  const auth = await adminOnly();
  if (!auth.ok) return auth.state;

  const service = getServiceClient();
  if (!service) return failure("The service role key is not configured.");

  const { data, error } = await service
    .from("api_keys")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", id)
    .eq("org_id", auth.organisation.id)
    .is("revoked_at", null)
    .select("id")
    .maybeSingle<{ id: string }>();

  if (error) return failure(error.message);
  if (!data) return failure("That key is already revoked or does not exist.");

  await audit("api_key.revoked", "api_key", id, {}, auth.organisation.id, auth.profile.id);
  revalidatePath("/app/settings");
  return { status: "success", message: "Key revoked." };
}

/* ------------------------------------------------------------------ */
/* Webhooks                                                            */
/* ------------------------------------------------------------------ */

const webhookSchema = z.object({
  url: z
    .string()
    .trim()
    .url("Enter a valid URL.")
    .max(500)
    .refine((value) => value.startsWith("https://"), "Webhook URLs must use https."),
});

export async function createWebhookAction(formData: FormData): Promise<SettingsState> {
  const parsed = webhookSchema.safeParse({ url: formData.get("url") });
  if (!parsed.success) return failure(parsed.error.issues[0]?.message ?? "Check the URL.");

  const auth = await adminOnly();
  if (!auth.ok) return auth.state;

  try {
    await resolvePublicWebhookUrl(parsed.data.url);
  } catch (error) {
    return failure(error instanceof WebhookUrlError ? error.message : "The webhook URL could not be validated.");
  }

  const service = getServiceClient();
  if (!service) return failure("The service role key is not configured.");

  const secret = randomBytes(24).toString("hex");
  const { data, error } = await service
    .from("webhooks")
    .insert({
      org_id: auth.organisation.id,
      url: parsed.data.url,
      secret,
      description: "Created from settings",
    })
    .select("id")
    .single<{ id: string }>();

  if (error || !data) return failure(error?.message ?? "The endpoint could not be saved.");

  await audit(
    "webhook.created",
    "webhook",
    data.id,
    { url: parsed.data.url, host: new URL(parsed.data.url).host },
    auth.organisation.id,
    auth.profile.id,
  );

  revalidatePath("/app/settings");
  return {
    status: "success",
    message: "Endpoint saved. Copy the signing secret now; it will not be shown again.",
    secret,
  };
}

export async function testWebhookAction(formData: FormData): Promise<SettingsState> {
  const id = formData.get("id")?.toString() ?? "";
  if (!UUID.test(id)) return failure("That endpoint could not be identified.");

  const auth = await adminOnly();
  if (!auth.ok) return auth.state;

  const service = getServiceClient();
  if (!service) return failure("The service role key is not configured.");

  const { data: webhook } = await service
    .from("webhooks")
    .select("id, url, secret")
    .eq("id", id)
    .eq("org_id", auth.organisation.id)
    .maybeSingle<{ id: string; url: string; secret: string }>();

  if (!webhook) return failure("That endpoint no longer exists.");

  const { createHmac } = await import("node:crypto");
  const payload = JSON.stringify({
    event: "test",
    organisation: auth.organisation.name,
    sent_at: new Date().toISOString(),
    message: "Oline webhook test",
  });
  const signature = createHmac("sha256", webhook.secret).update(payload, "utf8").digest("hex");

  let status = 0;
  let message = "The endpoint could not be reached.";
  try {
    const response = await postWebhookJson(
      webhook.url,
      payload,
      {
        "X-Oline-Event": "test",
        "X-Oline-Signature": `sha256=${signature}`,
      },
      8_000,
    );
    status = response.status;
    message = response.ok ? `Test delivered (HTTP ${status}).` : `Endpoint returned HTTP ${status}.`;
  } catch (error) {
    message = error instanceof Error ? error.message : message;
  }

  await service
    .from("webhooks")
    .update({ last_status: status, last_attempt_at: new Date().toISOString() })
    .eq("id", webhook.id);

  await audit(
    "webhook.tested",
    "webhook",
    webhook.id,
    { status },
    auth.organisation.id,
    auth.profile.id,
  );

  revalidatePath("/app/settings");
  return { status: status >= 200 && status < 300 ? "success" : "error", message };
}

export async function setWebhookActiveAction(formData: FormData): Promise<SettingsState> {
  const id = formData.get("id")?.toString() ?? "";
  const active = formData.get("active")?.toString() === "true";
  if (!UUID.test(id)) return failure("That endpoint could not be identified.");

  const auth = await adminOnly();
  if (!auth.ok) return auth.state;

  const service = getServiceClient();
  if (!service) return failure("The service role key is not configured.");

  const { error } = await service
    .from("webhooks")
    .update({ active })
    .eq("id", id)
    .eq("org_id", auth.organisation.id);

  if (error) return failure(error.message);

  await audit("webhook.status", "webhook", id, { active }, auth.organisation.id, auth.profile.id);
  revalidatePath("/app/settings");
  return { status: "success", message: active ? "Endpoint enabled." : "Endpoint disabled." };
}
