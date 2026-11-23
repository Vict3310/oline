import { createHmac } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveAlertImage } from "@/lib/alert-images";
import { SITE } from "@/lib/content";
import { SEVERITY_LABELS } from "@/lib/map/constants";
import type { AlertType, Severity } from "@/lib/map/types";
import { deliverEmail } from "@/lib/notify";
import { getServiceClient } from "@/lib/supabase/service";
import { alertLink, buildAlertEmail, buildSmsBody } from "@/lib/notifications/message";
import { isWithinQuietHours, loadNotificationRules } from "@/lib/notifications/rules";
import {
  DEFAULT_RECIPIENTS,
  loadDirectory,
  resolveTargets,
  type Target,
  type Webhook,
} from "@/lib/notifications/recipients";
import type {
  DispatchSummary,
  NotificationAlert,
  NotificationChannel,
  NotificationRule,
} from "@/lib/notifications/types";
import { postWebhookJson } from "@/lib/webhooks/guard";

const SEVERITY_RANK: Record<Severity, number> = { low: 0, medium: 1, high: 2, critical: 3 };
const EMAIL_RETRY_DELAYS_MS = [300, 900];

type AlertContext = {
  alert: NotificationAlert;
  areaName: string;
  orgName: string;
  thumbnailUrl: string | null;
};

type AlertRow = {
  id: string;
  org_id: string;
  area_id: string | null;
  type: AlertType;
  severity: Severity;
  confidence: number | string | null;
  summary: string;
  detected_at: string;
  distance_to_asset_m: number | null;
  released: boolean;
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function serviceOrThrow(): SupabaseClient {
  const service = getServiceClient();
  if (!service) throw new Error("Supabase service role is not configured.");
  return service;
}

async function loadContext(service: SupabaseClient, alertId: string): Promise<AlertContext | null> {
  const { data: row } = await service
    .from("alerts")
    .select(
      "id, org_id, area_id, type, severity, confidence, summary, detected_at, distance_to_asset_m, released",
    )
    .eq("id", alertId)
    .maybeSingle<AlertRow>();

  if (!row || !row.released) return null;

  const [{ data: org }, { data: area }, { data: image }] = await Promise.all([
    service.from("organisations").select("name").eq("id", row.org_id).maybeSingle<{ name: string }>(),
    row.area_id
      ? service.from("watch_areas").select("name").eq("id", row.area_id).maybeSingle<{ name: string }>()
      : Promise.resolve({ data: null as { name: string } | null }),
    service
      .from("alert_images")
      .select("storage_path")
      .eq("alert_id", alertId)
      .in("kind", ["before", "after"])
      .order("captured_at", { ascending: true })
      .limit(1)
      .maybeSingle<{ storage_path: string }>(),
  ]);

  let thumbnailUrl: string | null = null;
  if (image?.storage_path) {
    const quick = resolveAlertImage(image.storage_path);
    if (quick && quick !== image.storage_path) {
      thumbnailUrl = quick.startsWith("http") ? quick : `${SITE.url}${quick}`;
    } else {
      const { data: signed } = await service.storage
        .from("alert-images")
        .createSignedUrl(image.storage_path, 60 * 60);
      thumbnailUrl = signed?.signedUrl ?? null;
    }
  }

  return {
    alert: {
      id: row.id,
      orgId: row.org_id,
      areaId: row.area_id,
      type: row.type,
      severity: row.severity,
      confidence: row.confidence === null ? null : Number.parseFloat(String(row.confidence)),
      summary: row.summary,
      detectedAt: row.detected_at,
      distanceToAssetM: row.distance_to_asset_m,
      released: row.released,
    },
    areaName: area?.name ?? "Unnamed area",
    orgName: org?.name ?? "Your organisation",
    thumbnailUrl,
  };
}

type Delivery = { ok: boolean; providerId?: string; error?: string; attempts: number; status?: number };

async function deliver(
  target: Target,
  context: AlertContext,
  webhookPayload: string,
): Promise<Delivery> {
  if (target.channel === "email") {
    const email = buildAlertEmail(context.alert, {
      areaName: context.areaName,
      orgName: context.orgName,
      thumbnailUrl: context.thumbnailUrl,
    });
    let attempts = 0;
    let lastError = "Email delivery failed.";

    for (let index = 0; index <= EMAIL_RETRY_DELAYS_MS.length; index += 1) {
      attempts += 1;
      const result = await deliverEmail({
        to: target.recipient,
        subject: email.subject,
        text: email.text,
        html: email.html,
      });
      if (result.ok) return { ok: true, providerId: result.providerId, attempts };
      lastError = result.error ?? lastError;
      const delay = EMAIL_RETRY_DELAYS_MS[index];
      if (delay) await sleep(delay);
    }

    return { ok: false, error: lastError, attempts };
  }

  if (target.channel === "sms" || target.channel === "whatsapp") {
    // No SMS/WhatsApp provider is configured; the log driver is the pilot
    // channel and each attempt is still recorded in `notifications`.
    const body = buildSmsBody(context.alert, context.areaName);
    console.info(
      `[oline] ${target.channel} (log driver) to ${target.recipient}\n${body}\n`,
    );
    return { ok: true, providerId: "log", attempts: 1 };
  }

  const webhook = target.webhook;
  if (!webhook) return { ok: false, error: "Webhook endpoint missing.", attempts: 0 };

  const signature = createHmac("sha256", webhook.secret).update(webhookPayload, "utf8").digest("hex");
  let attempts = 0;
  let lastError = "Webhook delivery failed.";
  let lastStatus: number | undefined;

  for (let index = 0; index <= EMAIL_RETRY_DELAYS_MS.length; index += 1) {
    attempts += 1;
    try {
      const response = await postWebhookJson(
        webhook.url,
        webhookPayload,
        {
          "X-Oline-Event": "alert.released",
          "X-Oline-Signature": `sha256=${signature}`,
        },
        8_000,
      );
      lastStatus = response.status;
      if (response.ok) return { ok: true, attempts, status: response.status, providerId: `http_${response.status}` };
      lastError = `Endpoint returned ${response.status}.`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : lastError;
    }
    const delay = EMAIL_RETRY_DELAYS_MS[index];
    if (delay) await sleep(delay);
  }

  return { ok: false, error: lastError, attempts, status: lastStatus };
}

/**
 * Release-time fan-out: matches active rules, resolves recipients, applies
 * quiet hours (critical always sends), delivers with small retries and records
 * every attempt in `notifications` so failures are visible in the console.
 */
export async function dispatchAlertNotifications(alertId: string): Promise<DispatchSummary> {
  const summary: DispatchSummary = { matchedRules: 0, sent: 0, failed: 0, suppressed: 0, recipients: 0 };
  const service = serviceOrThrow();
  const context = await loadContext(service, alertId);
  if (!context) return summary;

  let rules = await loadNotificationRules(service, context.alert.orgId);
  if (rules.length === 0) {
    rules = [
      {
        id: "fallback",
        name: "Organisation admins",
        minSeverity: "low",
        alertTypes: [],
        channels: ["email"],
        recipients: DEFAULT_RECIPIENTS,
        quietHours: {},
        active: true,
      },
    ];
  }

  const matching = rules.filter(
    (rule) =>
      SEVERITY_RANK[context.alert.severity] >= SEVERITY_RANK[rule.minSeverity] &&
      (rule.alertTypes.length === 0 || rule.alertTypes.includes(context.alert.type)),
  );
  summary.matchedRules = matching.length;
  if (matching.length === 0) return summary;

  const directory = await loadDirectory(service, context.alert.orgId);

  const { data: webhooks } = await service
    .from("webhooks")
    .select("id, url, secret")
    .eq("org_id", context.alert.orgId)
    .eq("active", true);

  const webhookRows = (webhooks as Webhook[] | null) ?? [];

  const webhookPayload = JSON.stringify({
    event: "alert.released",
    sent_at: new Date().toISOString(),
    organisation: { name: context.orgName },
    alert: {
      id: context.alert.id,
      url: alertLink(context.alert.id),
      type: context.alert.type,
      severity: context.alert.severity,
      confidence: context.alert.confidence,
      summary: context.alert.summary,
      area: context.areaName,
      distance_to_asset_m: context.alert.distanceToAssetM,
      detected_at: context.alert.detectedAt,
      unverified: true,
    },
  });

  const now = new Date();
  const suppressedByRule = matching.some(
    (rule) => context.alert.severity !== "critical" && isWithinQuietHours(rule.quietHours, now),
  );

  const rows: {
    alert_id: string;
    org_id: string;
    channel: NotificationChannel;
    recipient: string;
    status: "sent" | "failed" | "suppressed";
    provider_id: string | null;
    error: string | null;
    attempts: number;
    sent_at: string | null;
  }[] = [];

  for (const rule of matching) {
    const targets = resolveTargets(rule, directory, webhookRows);
    summary.recipients += targets.length;

    if (context.alert.severity !== "critical" && isWithinQuietHours(rule.quietHours, now)) {
      summary.suppressed += targets.length;
      for (const target of targets) {
        rows.push({
          alert_id: context.alert.id,
          org_id: context.alert.orgId,
          channel: target.channel,
          recipient: target.recipient,
          status: "suppressed",
          provider_id: null,
          error: "Quiet hours — release held until the window ends.",
          attempts: 0,
          sent_at: null,
        });
      }
      continue;
    }

    for (const target of targets) {
      const result = await deliver(target, context, webhookPayload);
      if (result.ok) summary.sent += 1;
      else summary.failed += 1;

      if (target.webhook) {
        await service
          .from("webhooks")
          .update({
            last_status: result.status ?? null,
            last_attempt_at: new Date().toISOString(),
          })
          .eq("id", target.webhook.id);
      }

      rows.push({
        alert_id: context.alert.id,
        org_id: context.alert.orgId,
        channel: target.channel,
        recipient: target.recipient,
        status: result.ok ? "sent" : "failed",
        provider_id: result.providerId ?? null,
        error: result.ok ? null : result.error ?? "Delivery failed.",
        attempts: result.attempts,
        sent_at: result.ok ? new Date().toISOString() : null,
      });
    }
  }

  if (suppressedByRule) {
    console.info(
      `[oline] ${summary.suppressed} notification(s) held by quiet hours for ${SEVERITY_LABELS[context.alert.severity]} alert ${context.alert.id}`,
    );
  }

  if (rows.length > 0) {
    const { error } = await service.from("notifications").insert(rows);
    if (error) console.error("[oline] could not record notifications", error);
  }

  return summary;
}
