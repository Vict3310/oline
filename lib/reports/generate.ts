import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SEVERITY_LABELS, STATUS_LABELS, TYPE_LABELS } from "@/lib/map/constants";
import type { AlertStatus, AlertType, Severity } from "@/lib/map/types";
import { deliverEmail } from "@/lib/notify";
import { getServiceClient } from "@/lib/supabase/service";
import { coverageKm } from "@/lib/watch-areas/load";

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 48;

const NAVY = rgb(14 / 255, 22 / 255, 38 / 255);
const PAPER = rgb(243 / 255, 240 / 255, 233 / 255);
const AMBER = rgb(242 / 255, 169 / 255, 59 / 255);
const RED = rgb(229 / 255, 72 / 255, 77 / 255);
const TEAL = rgb(63 / 255, 184 / 255, 175 / 255);
const GREY = rgb(110 / 255, 116 / 255, 124 / 255);
const LINE = rgb(222 / 255, 216 / 255, 202 / 255);

type AlertRow = {
  id: string;
  type: AlertType;
  severity: Severity;
  status: AlertStatus;
  detected_at: string;
  area_id: string | null;
  summary: string;
};

type AreaRow = {
  id: string;
  name: string;
  kind: string;
  length_km: number | string | null;
  area_km2: number | string | null;
  active: boolean;
};

export type ReportData = {
  orgName: string;
  periodStart: string;
  periodEnd: string;
  generatedAt: string;
  totals: {
    total: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
    confirmed: number;
    falseAlarms: number;
    unresolved: number;
    confirmationRate: number | null;
  };
  coverageKm: number;
  areaCount: number;
  hotspots: { name: string; count: number }[];
  alerts: { detectedAt: string; type: string; severity: string; status: string; area: string; summary: string }[];
};

export type GeneratedReport = {
  id: string;
  orgId: string;
  path: string;
  sizeBytes: number;
  periodStart: string;
  periodEnd: string;
  pdfBytes: Uint8Array;
};

/** PDF standard fonts are WinAnsi; strip anything outside that range. */
function clean(value: string): string {
  return value.replace(/[^\x20-\x7E]/g, "?").trim();
}

function truncate(value: string, max: number): string {
  const text = clean(value);
  return text.length > max ? `${text.slice(0, Math.max(0, max - 3))}...` : text;
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function serviceOrThrow(): SupabaseClient {
  const service = getServiceClient();
  if (!service) throw new Error("Supabase service role is not configured.");
  return service;
}

function drawFooter(page: PDFPage, font: PDFFont, pageNumber: number, total: number, generatedAt: string) {
  page.drawLine({
    start: { x: MARGIN, y: 54 },
    end: { x: PAGE_WIDTH - MARGIN, y: 54 },
    thickness: 0.5,
    color: LINE,
  });
  page.drawText("Oline Industries - AI flags require human verification", {
    x: MARGIN,
    y: 40,
    size: 7,
    font,
    color: GREY,
  });
  page.drawText(`Generated ${generatedAt.slice(0, 16).replace("T", " ")} UTC`, {
    x: MARGIN,
    y: 29,
    size: 7,
    font,
    color: GREY,
  });
  const label = `Page ${pageNumber} of ${total}`;
  page.drawText(label, {
    x: PAGE_WIDTH - MARGIN - font.widthOfTextAtSize(label, 7),
    y: 34,
    size: 7,
    font,
    color: GREY,
  });
}

async function buildReportPdf(data: ReportData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  page.drawRectangle({ x: 0, y: PAGE_HEIGHT - 118, width: PAGE_WIDTH, height: 118, color: NAVY });
  page.drawText("OLINE / INDUSTRIES", {
    x: MARGIN,
    y: PAGE_HEIGHT - 44,
    size: 9,
    font: bold,
    color: PAPER,
  });
  page.drawText("Weekly watch report", {
    x: MARGIN,
    y: PAGE_HEIGHT - 78,
    size: 24,
    font: bold,
    color: PAPER,
  });
  page.drawText(truncate(data.orgName, 60), {
    x: MARGIN,
    y: PAGE_HEIGHT - 98,
    size: 10,
    font: regular,
    color: rgb(201 / 255, 198 / 255, 189 / 255),
  });
  const period = `${data.periodStart} to ${data.periodEnd}`;
  page.drawText(period, {
    x: PAGE_WIDTH - MARGIN - regular.widthOfTextAtSize(period, 9),
    y: PAGE_HEIGHT - 98,
    size: 9,
    font: regular,
    color: rgb(201 / 255, 198 / 255, 189 / 255),
  });

  const boxes = [
    { label: "Released alerts", value: String(data.totals.total) },
    { label: "Critical", value: String(data.totals.critical) },
    { label: "Confirmed", value: String(data.totals.confirmed) },
    { label: "False alarms", value: String(data.totals.falseAlarms) },
    {
      label: "Confirmation rate",
      value: data.totals.confirmationRate === null ? "-" : `${Math.round(data.totals.confirmationRate * 100)}%`,
    },
  ];
  const boxGap = 8;
  const boxWidth = (PAGE_WIDTH - MARGIN * 2 - boxGap * (boxes.length - 1)) / boxes.length;
  boxes.forEach((box, index) => {
    const x = MARGIN + index * (boxWidth + boxGap);
    const y = PAGE_HEIGHT - 200;
    page.drawRectangle({ x, y, width: boxWidth, height: 58, borderColor: LINE, borderWidth: 0.7, color: rgb(1, 1, 1) });
    page.drawText(box.label.toUpperCase(), { x: x + 8, y: y + 42, size: 6.5, font: bold, color: GREY });
    page.drawText(box.value, { x: x + 8, y: y + 16, size: 19, font: bold, color: NAVY });
  });

  const coverageLine = `${data.areaCount} active watch areas - ${data.coverageKm.toFixed(1)} km/km2 under monitoring - ${data.totals.unresolved} awaiting field verification`;
  page.drawText(truncate(coverageLine, 118), { x: MARGIN, y: PAGE_HEIGHT - 228, size: 8.5, font: regular, color: GREY });

  page.drawText("Top hotspots", { x: MARGIN, y: PAGE_HEIGHT - 262, size: 11, font: bold, color: NAVY });
  if (data.hotspots.length === 0) {
    page.drawText("No released alerts in this period.", { x: MARGIN, y: PAGE_HEIGHT - 280, size: 9, font: regular, color: GREY });
  } else {
    data.hotspots.forEach((hotspot, index) => {
      const y = PAGE_HEIGHT - 282 - index * 15;
      page.drawText(truncate(hotspot.name, 70), { x: MARGIN, y, size: 9, font: regular, color: NAVY });
      const count = `${hotspot.count} alerts`;
      page.drawText(count, {
        x: MARGIN + 330 - regular.widthOfTextAtSize(count, 9),
        y,
        size: 9,
        font: regular,
        color: GREY,
      });
    });
  }

  const mapY = 300;
  page.drawRectangle({
    x: MARGIN,
    y: mapY,
    width: PAGE_WIDTH - MARGIN * 2,
    height: 190,
    color: rgb(246 / 255, 244 / 255, 238 / 255),
    borderColor: LINE,
    borderWidth: 0.8,
  });
  page.drawText("MAP SNAPSHOT PLACEHOLDER", {
    x: PAGE_WIDTH / 2 - bold.widthOfTextAtSize("MAP SNAPSHOT PLACEHOLDER", 8) / 2,
    y: mapY + 102,
    size: 8,
    font: bold,
    color: GREY,
  });
  page.drawText("Open the live map in the workspace for the current view.", {
    x: PAGE_WIDTH / 2 - regular.widthOfTextAtSize("Open the live map in the workspace for the current view.", 8) / 2,
    y: mapY + 86,
    size: 8,
    font: regular,
    color: GREY,
  });

  // Alert register, paginated.
  let tablePage = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - 70;

  const drawTableHeader = (target: PDFPage) => {
    target.drawRectangle({ x: MARGIN, y: y - 4, width: PAGE_WIDTH - MARGIN * 2, height: 18, color: NAVY });
    const headers = [
      { text: "DATE", x: MARGIN + 6 },
      { text: "TYPE", x: MARGIN + 72 },
      { text: "SEVERITY", x: MARGIN + 178 },
      { text: "STATUS", x: MARGIN + 238 },
      { text: "AREA", x: MARGIN + 308 },
      { text: "SUMMARY", x: MARGIN + 390 },
    ];
    headers.forEach((header) => {
      target.drawText(header.text, { x: header.x, y, size: 6.5, font: bold, color: PAPER });
    });
    y -= 22;
  };

  tablePage.drawText("Alert register", { x: MARGIN, y: PAGE_HEIGHT - 44, size: 16, font: bold, color: NAVY });
  y = PAGE_HEIGHT - 70;
  drawTableHeader(tablePage);

  if (data.alerts.length === 0) {
    tablePage.drawText("No released alerts in this period.", { x: MARGIN, y, size: 9, font: regular, color: GREY });
  }

  data.alerts.forEach((alert, index) => {
    if (y < 80) {
      tablePage = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      y = PAGE_HEIGHT - 70;
      tablePage.drawText(`Alert register (continued) - ${data.orgName}`, {
        x: MARGIN,
        y: PAGE_HEIGHT - 44,
        size: 12,
        font: bold,
        color: NAVY,
      });
      y = PAGE_HEIGHT - 70;
      drawTableHeader(tablePage);
    }

    if (index % 2 === 0) {
      tablePage.drawRectangle({
        x: MARGIN,
        y: y - 4,
        width: PAGE_WIDTH - MARGIN * 2,
        height: 16,
        color: rgb(249 / 255, 247 / 255, 242 / 255),
      });
    }

    const severityColor =
      alert.severity === "Critical" ? RED : alert.severity === "High" ? AMBER : alert.severity === "Low" ? TEAL : NAVY;

    tablePage.drawText(alert.detectedAt, { x: MARGIN + 6, y, size: 7, font: regular, color: NAVY });
    tablePage.drawText(truncate(alert.type, 16), { x: MARGIN + 72, y, size: 7, font: regular, color: NAVY });
    tablePage.drawText(alert.severity, { x: MARGIN + 178, y, size: 7, font: bold, color: severityColor });
    tablePage.drawText(truncate(alert.status, 12), { x: MARGIN + 238, y, size: 7, font: regular, color: GREY });
    tablePage.drawText(truncate(alert.area, 14), { x: MARGIN + 308, y, size: 7, font: regular, color: NAVY });
    tablePage.drawText(truncate(alert.summary, 34), { x: MARGIN + 390, y, size: 7, font: regular, color: GREY });
    y -= 16;
  });

  const pages = doc.getPages();
  pages.forEach((item, index) => drawFooter(item, regular, index + 1, pages.length, data.generatedAt));

  return doc.save();
}

export async function generateReport(input: {
  orgId: string;
  from: string;
  to: string;
  generatedBy?: string | null;
}): Promise<GeneratedReport> {
  if (!isIsoDate(input.from) || !isIsoDate(input.to)) throw new Error("Dates must use YYYY-MM-DD.");
  if (input.from > input.to) throw new Error("The start date must be before the end date.");
  const span = (Date.parse(`${input.to}T00:00:00Z`) - Date.parse(`${input.from}T00:00:00Z`)) / 86_400_000;
  if (span > 92) throw new Error("Report periods are limited to 92 days.");

  const service = serviceOrThrow();
  const fromIso = `${input.from}T00:00:00.000Z`;
  const toExclusive = new Date(Date.parse(`${input.to}T00:00:00Z`) + 86_400_000).toISOString();

  const [{ data: org }, { data: alertData, error: alertError }, { data: areaData, error: areaError }] =
    await Promise.all([
      service.from("organisations").select("name").eq("id", input.orgId).maybeSingle<{ name: string }>(),
      service
        .from("alerts")
        .select("id, type, severity, status, detected_at, area_id, summary")
        .eq("org_id", input.orgId)
        .eq("released", true)
        .eq("rejected", false)
        .gte("detected_at", fromIso)
        .lt("detected_at", toExclusive)
        .order("detected_at", { ascending: false }),
      service
        .from("watch_area_shapes")
        .select("id, name, kind, length_km, area_km2, active")
        .eq("org_id", input.orgId),
    ]);

  if (!org) throw new Error("Unknown organisation.");
  if (alertError) throw new Error(alertError.message);
  if (areaError) throw new Error(areaError.message);

  const alerts = (alertData as AlertRow[] | null) ?? [];
  const areas = (areaData as AreaRow[] | null) ?? [];
  const areaNames = new Map(areas.map((area) => [area.id, area.name]));

  const totals = {
    total: alerts.length,
    critical: alerts.filter((alert) => alert.severity === "critical").length,
    high: alerts.filter((alert) => alert.severity === "high").length,
    medium: alerts.filter((alert) => alert.severity === "medium").length,
    low: alerts.filter((alert) => alert.severity === "low").length,
    confirmed: alerts.filter((alert) => alert.status === "confirmed").length,
    falseAlarms: alerts.filter((alert) => alert.status === "false_alarm").length,
    unresolved: alerts.filter((alert) => alert.status === "new" || alert.status === "under_review").length,
    confirmationRate: null as number | null,
  };
  const verified = totals.confirmed + totals.falseAlarms;
  totals.confirmationRate = verified === 0 ? null : totals.confirmed / verified;

  const hotspotCounts = new Map<string, number>();
  for (const alert of alerts) {
    const name = alert.area_id ? areaNames.get(alert.area_id) ?? "Unknown area" : "Unassigned";
    hotspotCounts.set(name, (hotspotCounts.get(name) ?? 0) + 1);
  }
  const hotspots = [...hotspotCounts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const activeAreas = areas.filter((area) => area.active);
  const coverage = activeAreas.reduce(
    (total, area) =>
      total +
      coverageKm({
        kind: area.kind as "pipeline_corridor" | "zone" | "facility",
        lengthKm: area.length_km === null ? null : Number(area.length_km),
        areaKm2: area.area_km2 === null ? null : Number(area.area_km2),
      }),
    0,
  );

  const data: ReportData = {
    orgName: org.name,
    periodStart: input.from,
    periodEnd: input.to,
    generatedAt: new Date().toISOString(),
    totals,
    coverageKm: coverage,
    areaCount: activeAreas.length,
    hotspots,
    alerts: alerts.map((alert) => ({
      detectedAt: alert.detected_at.slice(0, 10),
      type: TYPE_LABELS[alert.type],
      severity: SEVERITY_LABELS[alert.severity],
      status: STATUS_LABELS[alert.status],
      area: alert.area_id ? areaNames.get(alert.area_id) ?? "-" : "-",
      summary: alert.summary,
    })),
  };

  const pdfBytes = await buildReportPdf(data);
  // A stable path plus the unique organisation/period key makes re-runs replace
  // the same PDF and row instead of accumulating copies.
  const path = `${input.orgId}/${input.from}_${input.to}.pdf`;
  const { error: uploadError } = await service.storage.from("reports").upload(path, Buffer.from(pdfBytes), {
    contentType: "application/pdf",
    upsert: true,
  });
  if (uploadError) throw new Error(uploadError.message);

  const { data: existing } = await service
    .from("reports")
    .select("id, generated_by")
    .eq("org_id", input.orgId)
    .eq("period_start", input.from)
    .eq("period_end", input.to)
    .maybeSingle<{ id: string; generated_by: string | null }>();

  const { data: report, error: upsertError } = await service
    .from("reports")
    .upsert(
      {
        org_id: input.orgId,
        period_start: input.from,
        period_end: input.to,
        storage_path: path,
        size_bytes: pdfBytes.byteLength,
        generated_by: input.generatedBy ?? existing?.generated_by ?? null,
        generated_at: data.generatedAt,
      },
      { onConflict: "org_id,period_start,period_end" },
    )
    .select("id")
    .single<{ id: string }>();

  if (upsertError || !report) {
    throw new Error(upsertError?.message ?? "Report could not be recorded.");
  }

  return {
    id: report.id,
    orgId: input.orgId,
    path,
    sizeBytes: pdfBytes.byteLength,
    periodStart: input.from,
    periodEnd: input.to,
    pdfBytes,
  };
}

export async function emailReportToAdmins(input: {
  orgId: string;
  orgName: string;
  report: GeneratedReport;
}): Promise<{ sent: number; skipped: number; failed: number }> {
  const service = serviceOrThrow();
  const { data: admins } = await service
    .from("profiles")
    .select("id")
    .eq("org_id", input.orgId)
    .eq("role", "org_admin");

  const adminIds = new Set(((admins as { id: string }[] | null) ?? []).map((row) => row.id));
  const emailByUser = new Map<string, string | null>();
  const { data: users } = await service.auth.admin.listUsers({ page: 1, perPage: 200 });
  for (const user of users?.users ?? []) emailByUser.set(user.id, user.email ?? null);

  const recipients = [...adminIds]
    .map((id) => emailByUser.get(id))
    .filter((email): email is string => Boolean(email));

  if (recipients.length === 0) return { sent: 0, skipped: 1, failed: 0 };

  const { data: signed } = await service.storage
    .from("reports")
    .createSignedUrl(input.report.path, 60 * 60 * 24 * 7);
  const link = signed?.signedUrl ?? null;

  const subject = `Oline weekly report - ${input.orgName} - ${input.report.periodStart} to ${input.report.periodEnd}`;
  const text = [
    `Weekly watch report for ${input.orgName}`,
    `Period: ${input.report.periodStart} to ${input.report.periodEnd}`,
    "",
    "The PDF is attached. It summarises released alerts, confirmation rate, top hotspots and the alert register for the period.",
    link ? `\nDownload: ${link}` : "",
    "",
    "AI flags require human verification.",
  ]
    .filter(Boolean)
    .join("\n");

  const html = `<p>Weekly watch report for <strong>${input.orgName}</strong>.</p>
<p>Period: ${input.report.periodStart} to ${input.report.periodEnd}</p>
<p>The PDF is attached. It summarises released alerts, confirmation rate, top hotspots and the alert register.</p>
${link ? `<p><a href="${link}">Download the report</a></p>` : ""}
<p style="color:#a4431f">AI flags require human verification.</p>`;

  let sent = 0;
  let failed = 0;

  for (const recipient of recipients) {
    const result = await deliverEmail({
      to: recipient,
      subject,
      text,
      html,
      attachments: [
        {
          filename: `oline-report-${input.report.periodStart}-${input.report.periodEnd}.pdf`,
          contentBase64: Buffer.from(input.report.pdfBytes).toString("base64"),
        },
      ],
    });
    if (result.ok) sent += 1;
    else failed += 1;
  }

  return { sent, skipped: 0, failed };
}

export type WeeklyReportResult = {
  orgId: string;
  orgName: string;
  reportId: string | null;
  emailed: number;
  failed: number;
  skipped: boolean;
  error: string | null;
};

/** Cron entry point: previous full week, every active organisation. */
export async function generateWeeklyReports(): Promise<WeeklyReportResult[]> {
  const service = serviceOrThrow();
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const to = isoDate(new Date(today.getTime() - 86_400_000));
  const from = isoDate(new Date(today.getTime() - 7 * 86_400_000));

  const { data: orgs, error } = await service
    .from("organisations")
    .select("id, name")
    .eq("status", "active");

  if (error) throw new Error(error.message);

  const results: WeeklyReportResult[] = [];
  for (const org of (orgs as { id: string; name: string }[] | null) ?? []) {
    try {
      const { data: existing } = await service
        .from("reports")
        .select("id, emailed_at")
        .eq("org_id", org.id)
        .eq("period_start", from)
        .eq("period_end", to)
        .maybeSingle<{ id: string; emailed_at: string | null }>();

      if (existing?.emailed_at) {
        results.push({
          orgId: org.id,
          orgName: org.name,
          reportId: existing.id,
          emailed: 0,
          failed: 0,
          skipped: true,
          error: null,
        });
        continue;
      }

      const report = await generateReport({ orgId: org.id, from, to, generatedBy: null });
      const delivery = await emailReportToAdmins({ orgId: org.id, orgName: org.name, report });

      if (delivery.failed === 0) {
        const { error: markError } = await service
          .from("reports")
          .update({ emailed_at: new Date().toISOString() })
          .eq("id", report.id);
        if (markError) console.error("[oline] could not mark report as emailed", markError);
      }

      results.push({
        orgId: org.id,
        orgName: org.name,
        reportId: report.id,
        emailed: delivery.sent,
        failed: delivery.failed,
        skipped: false,
        error: null,
      });
    } catch (reportError) {
      results.push({
        orgId: org.id,
        orgName: org.name,
        reportId: null,
        emailed: 0,
        failed: 0,
        skipped: false,
        error: reportError instanceof Error ? reportError.message : "Report generation failed.",
      });
    }
  }

  return results;
}
