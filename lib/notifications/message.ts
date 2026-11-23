import { SITE } from "@/lib/content";
import { SEVERITY_LABELS, TYPE_LABELS } from "@/lib/map/constants";
import type { NotificationAlert } from "@/lib/notifications/types";

const SMS_LIMIT = 300;

export function alertLink(alertId: string): string {
  return `${SITE.url}/a/${alertId}`;
}

function confidenceLabel(confidence: number | null): string {
  return confidence === null ? "" : ` Confidence ${Math.round(confidence * 100)}%.`;
}

/**
 * SMS/WhatsApp body, kept under 300 characters (§8): severity, type, area,
 * distance, confidence, the mandatory unverified-AI caveat and a short link.
 */
export function buildSmsBody(alert: NotificationAlert, areaName: string): string {
  const severity = SEVERITY_LABELS[alert.severity].toUpperCase();
  const type = TYPE_LABELS[alert.type].toLowerCase();
  const distance =
    alert.distanceToAssetM === null ? "" : `, ${Math.round(alert.distanceToAssetM)} m from pipeline`;
  const confidence = confidenceLabel(alert.confidence);
  const link = alertLink(alert.id);

  const compose = (area: string) =>
    `OLINE ALERT [${severity}] Possible ${type}, Area: ${area}${distance}.${confidence} Unverified AI flag. View: ${link}`;

  let area = areaName.trim();
  let body = compose(area);
  while (body.length > SMS_LIMIT && area.length > 8) {
    area = area.slice(0, -3);
    body = compose(`${area}…`);
  }
  return body.length > SMS_LIMIT ? body.slice(0, SMS_LIMIT) : body;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export type AlertEmail = { subject: string; text: string; html: string };

/** Branded release email with an optional thumbnail and a button to the alert. */
export function buildAlertEmail(
  alert: NotificationAlert,
  input: { areaName: string; orgName: string; thumbnailUrl: string | null },
): AlertEmail {
  const severity = SEVERITY_LABELS[alert.severity].toUpperCase();
  const type = TYPE_LABELS[alert.type];
  const link = alertLink(alert.id);
  const detected = new Date(alert.detectedAt).toLocaleString("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  });
  const distance = alert.distanceToAssetM === null ? null : `${Math.round(alert.distanceToAssetM)} m from the asset`;
  const confidence = alert.confidence === null ? null : `${Math.round(alert.confidence * 100)}%`;

  const subject = `[${severity}] Possible ${type.toLowerCase()} — ${input.areaName}`.slice(0, 140);

  const text = [
    `Oline alert for ${input.orgName}`,
    "",
    `${severity} · Possible ${type.toLowerCase()}`,
    `Area: ${input.areaName}`,
    distance ? `Distance: ${distance}` : null,
    confidence ? `Confidence: ${confidence}` : null,
    `Detected: ${detected} UTC`,
    "",
    alert.summary,
    "",
    "AI flag — requires human verification.",
    `View and verify: ${link}`,
  ]
    .filter((line): line is string => line !== null)
    .join("\n");

  const html = `<!doctype html>
<html><body style="margin:0;padding:0;background:#f3f0e9;font-family:Arial,Helvetica,sans-serif;color:#0e1626;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f0e9;padding:24px 0;">
    <tr><td align="center">
      <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid #d9d4c8;">
        <tr><td style="background:#0e1626;color:#f3f0e9;padding:18px 24px;font-size:13px;letter-spacing:3px;">OLINE / INDUSTRIES</td></tr>
        <tr><td style="padding:24px;">
          <p style="margin:0 0 6px;font-size:11px;letter-spacing:2px;color:#8a6a2f;text-transform:uppercase;">${escapeHtml(severity)} · ${escapeHtml(input.orgName)}</p>
          <h1 style="margin:0 0 8px;font-size:24px;line-height:1.2;">Possible ${escapeHtml(type.toLowerCase())}</h1>
          <p style="margin:0 0 16px;font-size:13px;color:#5b6169;">${escapeHtml(input.areaName)}${distance ? ` · ${escapeHtml(distance)}` : ""}${confidence ? ` · ${escapeHtml(confidence)} confidence` : ""}<br />Detected ${escapeHtml(detected)} UTC</p>
          ${
            input.thumbnailUrl
              ? `<img src="${escapeHtml(input.thumbnailUrl)}" alt="Detection imagery" width="512" style="width:100%;max-width:512px;height:auto;border:1px solid #e4dfd3;margin:0 0 16px;" />`
              : ""
          }
          <p style="margin:0 0 18px;font-size:14px;line-height:1.55;">${escapeHtml(alert.summary)}</p>
          <p style="margin:0 0 18px;font-size:12px;color:#a4431f;background:#fdf3e4;padding:10px 12px;border-left:3px solid #f2a93b;">AI flag — requires human verification. Do not treat this as a confirmed incident.</p>
          <a href="${escapeHtml(link)}" style="display:inline-block;background:#0e1626;color:#f3f0e9;text-decoration:none;padding:12px 18px;font-size:12px;letter-spacing:1.5px;text-transform:uppercase;">View and verify</a>
        </td></tr>
        <tr><td style="padding:14px 24px;border-top:1px solid #e4dfd3;font-size:11px;color:#7b8087;">You receive this because your organisation watches this area. Oline Industries, Port Harcourt.</td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;

  return { subject, text, html };
}
