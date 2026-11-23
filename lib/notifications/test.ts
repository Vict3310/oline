import { createHmac } from "node:crypto";
import { SITE } from "@/lib/content";
import { SEVERITY_LABELS, TYPE_LABELS } from "@/lib/map/constants";
import { deliverEmail } from "@/lib/notify";
import { loadDirectory, resolveTargets } from "@/lib/notifications/recipients";
import type { NotificationRule } from "@/lib/notifications/types";
import { getServiceClient } from "@/lib/supabase/service";
import { postWebhookJson } from "@/lib/webhooks/guard";

export type RuleTestResult = {
  ok: boolean;
  email: number;
  sms: number;
  webhook: number;
  failed: number;
  message: string;
};

type SampleAlert = {
  id: string;
  type: keyof typeof TYPE_LABELS;
  severity: keyof typeof SEVERITY_LABELS;
  summary: string;
  distance_to_asset_m: number | null;
};

/** Sends a clearly-labelled test through a rule's own channels and recipients. */
export async function sendRuleTest(orgId: string, rule: NotificationRule): Promise<RuleTestResult> {
  const service = getServiceClient();
  if (!service) {
    return { ok: false, email: 0, sms: 0, webhook: 0, failed: 0, message: "Service role is not configured." };
  }

  const [{ data: org }, { data: sample }, directory, { data: webhookRows }] = await Promise.all([
    service.from("organisations").select("name").eq("id", orgId).maybeSingle<{ name: string }>(),
    service
      .from("alerts")
      .select("id, type, severity, summary, distance_to_asset_m")
      .eq("org_id", orgId)
      .eq("released", true)
      .order("detected_at", { ascending: false })
      .limit(1)
      .maybeSingle<SampleAlert>(),
    loadDirectory(service, orgId),
    service.from("webhooks").select("id, url, secret").eq("org_id", orgId).eq("active", true),
  ]);

  const targets = resolveTargets(rule, directory, (webhookRows as { id: string; url: string; secret: string }[] | null) ?? []);
  if (targets.length === 0) {
    return {
      ok: false,
      email: 0,
      sms: 0,
      webhook: 0,
      failed: 0,
      message: "No recipients resolve for this rule. Add a user, email or phone number.",
    };
  }

  const orgName = org?.name ?? "Your organisation";
  const sampleLine = sample
    ? `Sample alert: ${SEVERITY_LABELS[sample.severity].toUpperCase()} ${TYPE_LABELS[sample.type]} - ${sample.summary}`
    : "No released alerts yet - this is a template test.";
  const link = sample ? `${SITE.url}/a/${sample.id}` : `${SITE.url}/app/alerts`;
  const smsBody = sample
    ? `TEST - OLINE ALERT [${SEVERITY_LABELS[sample.severity].toUpperCase()}] Possible ${TYPE_LABELS[
        sample.type
      ].toLowerCase()}${sample.distance_to_asset_m === null ? "" : `, ${sample.distance_to_asset_m} m from pipeline`}. Unverified AI flag. View: ${link}`
    : `TEST - Oline alert notifications are working for ${orgName}.`;

  const payload = JSON.stringify({
    event: "test",
    organisation: { name: orgName },
    message: "This is a test delivery from the Oline notification rule builder.",
    sample_alert_id: sample?.id ?? null,
    sent_at: new Date().toISOString(),
  });

  let email = 0;
  let sms = 0;
  let webhook = 0;
  let failed = 0;

  for (const target of targets) {
    if (target.channel === "email") {
      const result = await deliverEmail({
        to: target.recipient,
        subject: `[TEST] Oline notification rule - ${orgName}`,
        text: [
          `This is a test of your Oline notification rule "${rule.name}".`,
          "",
          sampleLine,
          link,
          "",
          "AI flags require human verification.",
        ].join("\n"),
        html: `<p>This is a test of your Oline notification rule <strong>${rule.name}</strong>.</p>
<p>${sampleLine}</p>
<p><a href="${link}">Open in Oline</a></p>
<p style="color:#a4431f">AI flags require human verification.</p>`,
      });
      if (result.ok) email += 1;
      else failed += 1;
      continue;
    }

    if (target.channel === "sms" || target.channel === "whatsapp") {
      console.info(`[oline] ${target.channel} test (log driver) to ${target.recipient}\n${smsBody}\n`);
      sms += 1;
      continue;
    }

    if (target.webhook) {
      const signature = createHmac("sha256", target.webhook.secret).update(payload, "utf8").digest("hex");
      try {
        const response = await postWebhookJson(
          target.webhook.url,
          payload,
          {
            "X-Oline-Event": "test",
            "X-Oline-Signature": `sha256=${signature}`,
          },
          8_000,
        );
        await service
          .from("webhooks")
          .update({ last_status: response.status, last_attempt_at: new Date().toISOString() })
          .eq("id", target.webhook.id);
        if (response.ok) webhook += 1;
        else failed += 1;
      } catch (error) {
        console.error("[oline] webhook test failed", error);
        await service
          .from("webhooks")
          .update({ last_status: 0, last_attempt_at: new Date().toISOString() })
          .eq("id", target.webhook.id);
        failed += 1;
      }
    }
  }

  return {
    ok: failed === 0,
    email,
    sms,
    webhook,
    failed,
    message: `Test sent: ${email} email, ${sms} SMS/WhatsApp${webhook ? `, ${webhook} webhook` : ""}${
      failed ? `, ${failed} failed` : ""
    }.`,
  };
}
