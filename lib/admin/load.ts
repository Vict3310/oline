import { resolveAlertImage, signAlertImage } from "@/lib/alert-images";
import type { UserRole } from "@/lib/auth/types";
import type { AlertStatus, AlertType, AreaKind, Severity } from "@/lib/map/types";
import type { DemoStatus } from "@/lib/admin/constants";
import { DEMO_STATUSES } from "@/lib/admin/constants";
import { createServerSupabase } from "@/lib/supabase/server";
import { getServiceClient } from "@/lib/supabase/service";
import { coverageKm } from "@/lib/watch-areas/load";

type OrganisationStatus = "pending" | "active" | "suspended";

type OrgRow = {
  id: string;
  name: string;
  type: string;
  status: OrganisationStatus;
  plan: string;
  km_quota: number | string;
  created_at: string;
};

type AreaRow = {
  org_id: string;
  name: string;
  kind: AreaKind;
  length_km: number | string | null;
  area_km2: number | string | null;
  active: boolean;
};

type AlertRow = {
  id: string;
  org_id: string;
  area_id: string | null;
  type: AlertType;
  severity: Severity;
  confidence: number | string | null;
  summary: string;
  status: AlertStatus;
  detected_at: string;
  released: boolean;
  distance_to_asset_m: number | null;
  image_before_date: string | null;
  image_after_date: string | null;
};

function num(value: number | string | null): number | null {
  if (value === null) return null;
  const parsed = typeof value === "number" ? value : Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function dayKey(iso: string): string {
  return iso.slice(0, 10);
}

function sinceDays(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

function emptyDemoCounts(): Record<DemoStatus, number> {
  return { new: 0, contacted: 0, meeting: 0, pilot: 0, won: 0, lost: 0 };
}

/* ------------------------------------------------------------------ */
/* Overview                                                            */
/* ------------------------------------------------------------------ */

export type OverviewDay = { day: string; released: number; pending: number };

export type AdminOverview = {
  orgs: { total: number; active: number; pending: number; suspended: number };
  coverageKm: number;
  alertsWeek: { released: number; pending: number };
  pendingReview: number;
  confirmationRate: number | null;
  series: OverviewDay[];
  demos: Record<DemoStatus, number>;
  lastScan: {
    status: string;
    startedAt: string;
    organisation: string | null;
    error: string | null;
  } | null;
};

export async function loadAdminOverview(): Promise<AdminOverview | null> {
  const supabase = await createServerSupabase();
  if (!supabase) return null;

  const windowStart = sinceDays(90).toISOString();

  const [orgResult, areaResult, alertResult, scanResult, pendingResult] = await Promise.all([
    supabase.from("organisations").select("id, name, status"),
    supabase
      .from("watch_area_shapes")
      .select("org_id, kind, length_km, area_km2, active"),
    supabase
      .from("alerts")
      .select("detected_at, released, status")
      .gte("detected_at", windowStart),
    supabase
      .from("scans")
      .select("status, started_at, error, org_id")
      .order("started_at", { ascending: false })
      .limit(1),
    supabase
      .from("alerts")
      .select("id", { count: "exact", head: true })
      .eq("released", false)
      .eq("rejected", false),
  ]);

  if (orgResult.error) console.error("[oline] overview organisations", orgResult.error);
  if (areaResult.error) console.error("[oline] overview areas", areaResult.error);
  if (alertResult.error) console.error("[oline] overview alerts", alertResult.error);

  const organisations = (orgResult.data as { id: string; name: string; status: OrganisationStatus }[] | null) ?? [];
  const areas = (areaResult.data as AreaRow[] | null) ?? [];
  const alerts = (alertResult.data as { detected_at: string; released: boolean; status: AlertStatus }[] | null) ?? [];

  const orgStatus = { total: organisations.length, active: 0, pending: 0, suspended: 0 };
  for (const org of organisations) orgStatus[org.status] += 1;

  const coverage = areas
    .filter((area) => area.active)
    .reduce(
      (total, area) =>
        total +
        coverageKm({
          kind: area.kind,
          lengthKm: num(area.length_km),
          areaKm2: num(area.area_km2),
        }),
      0,
    );

  const weekCutoff = sinceDays(7).getTime();
  const alertsWeek = { released: 0, pending: 0 };
  let confirmed = 0;
  let falseAlarms = 0;

  for (const alert of alerts) {
    if (new Date(alert.detected_at).getTime() >= weekCutoff) {
      if (alert.released) alertsWeek.released += 1;
      else alertsWeek.pending += 1;
    }
    if (alert.status === "confirmed") confirmed += 1;
    if (alert.status === "false_alarm") falseAlarms += 1;
  }

  const days: OverviewDay[] = [];
  const bucketByDay = new Map<string, OverviewDay>();
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  for (let index = 13; index >= 0; index -= 1) {
    const date = new Date(today.getTime() - index * 24 * 60 * 60 * 1000);
    const key = date.toISOString().slice(0, 10);
    const bucket: OverviewDay = {
      day: date.toLocaleDateString("en-NG", { day: "2-digit", month: "short", timeZone: "UTC" }),
      released: 0,
      pending: 0,
    };
    days.push(bucket);
    bucketByDay.set(key, bucket);
  }

  for (const alert of alerts) {
    const bucket = bucketByDay.get(dayKey(alert.detected_at));
    if (!bucket) continue;
    if (alert.released) bucket.released += 1;
    else bucket.pending += 1;
  }

  const demoCounts = emptyDemoCounts();
  const service = getServiceClient();
  if (service) {
    const { data: demos, error } = await service.from("demo_requests").select("status");
    if (error) console.error("[oline] overview demo requests", error);
    for (const demo of (demos as { status: DemoStatus }[] | null) ?? []) {
      if (DEMO_STATUSES.includes(demo.status)) demoCounts[demo.status] += 1;
    }
  }

  const scan = (scanResult.data as { status: string; started_at: string; error: string | null; org_id: string }[] | null)?.[0];
  const lastScan = scan
    ? {
        status: scan.status,
        startedAt: scan.started_at,
        organisation: organisations.find((org) => org.id === scan.org_id)?.name ?? null,
        error: scan.error,
      }
    : null;

  const verified = confirmed + falseAlarms;

  return {
    orgs: orgStatus,
    coverageKm: coverage,
    alertsWeek,
    pendingReview: pendingResult.count ?? 0,
    confirmationRate: verified === 0 ? null : confirmed / verified,
    series: days,
    demos: demoCounts,
    lastScan,
  };
}

/* ------------------------------------------------------------------ */
/* Organisations                                                       */
/* ------------------------------------------------------------------ */

export type AdminOrganisation = {
  id: string;
  name: string;
  type: string;
  status: OrganisationStatus;
  plan: string;
  quotaKm: number;
  createdAt: string;
  members: number;
  activeAreas: number;
  coveredKm: number;
  alerts7d: number;
};

export async function loadAdminOrganisations(): Promise<AdminOrganisation[]> {
  const supabase = await createServerSupabase();
  if (!supabase) return [];

  const weekStart = sinceDays(7).toISOString();

  const [orgResult, memberResult, areaResult, alertResult] = await Promise.all([
    supabase
      .from("organisations")
      .select("id, name, type, status, plan, km_quota, created_at")
      .order("created_at", { ascending: false }),
    supabase.from("profiles").select("org_id"),
    supabase.from("watch_area_shapes").select("org_id, kind, length_km, area_km2, active"),
    supabase.from("alerts").select("org_id").gte("detected_at", weekStart),
  ]);

  if (orgResult.error) console.error("[oline] admin organisations", orgResult.error);

  const members = new Map<string, number>();
  for (const row of (memberResult.data as { org_id: string | null }[] | null) ?? []) {
    if (!row.org_id) continue;
    members.set(row.org_id, (members.get(row.org_id) ?? 0) + 1);
  }

  const areaStats = new Map<string, { active: number; km: number }>();
  for (const area of (areaResult.data as AreaRow[] | null) ?? []) {
    const stat = areaStats.get(area.org_id) ?? { active: 0, km: 0 };
    if (area.active) {
      stat.active += 1;
      stat.km += coverageKm({
        kind: area.kind,
        lengthKm: num(area.length_km),
        areaKm2: num(area.area_km2),
      });
    }
    areaStats.set(area.org_id, stat);
  }

  const alertCounts = new Map<string, number>();
  for (const row of (alertResult.data as { org_id: string }[] | null) ?? []) {
    alertCounts.set(row.org_id, (alertCounts.get(row.org_id) ?? 0) + 1);
  }

  return ((orgResult.data as OrgRow[] | null) ?? []).map((org) => {
    const stat = areaStats.get(org.id) ?? { active: 0, km: 0 };
    return {
      id: org.id,
      name: org.name,
      type: org.type,
      status: org.status,
      plan: org.plan,
      quotaKm: num(org.km_quota) ?? 0,
      createdAt: org.created_at,
      members: members.get(org.id) ?? 0,
      activeAreas: stat.active,
      coveredKm: stat.km,
      alerts7d: alertCounts.get(org.id) ?? 0,
    };
  });
}

/* ------------------------------------------------------------------ */
/* Review queue                                                        */
/* ------------------------------------------------------------------ */

export type ReviewAlert = {
  id: string;
  organisation: string;
  areaName: string | null;
  type: AlertType;
  severity: Severity;
  status: AlertStatus;
  confidence: number | null;
  summary: string;
  detectedAt: string;
  distanceToAssetM: number | null;
  beforeUrl: string | null;
  afterUrl: string | null;
};

export async function loadReviewQueue(limit: number): Promise<ReviewAlert[]> {
  const sessionClient = await createServerSupabase();
  if (!sessionClient) return [];
  const supabase = sessionClient;

  const { data, error } = await supabase
    .from("alerts")
    .select(
      "id, org_id, area_id, type, severity, confidence, summary, status, detected_at, released, distance_to_asset_m, image_before_date, image_after_date",
    )
    .eq("released", false)
    .eq("rejected", false)
    .order("detected_at", { ascending: true })
    .limit(limit);

  if (error) {
    console.error("[oline] review queue", error);
    return [];
  }

  const alerts = (data as AlertRow[] | null) ?? [];
  if (alerts.length === 0) return [];

  const ids = alerts.map((alert) => alert.id);
  const orgIds = [...new Set(alerts.map((alert) => alert.org_id))];
  const areaIds = [...new Set(alerts.map((alert) => alert.area_id).filter((id): id is string => Boolean(id)))];

  const [imageResult, orgResult, areaResult] = await Promise.all([
    supabase
      .from("alert_images")
      .select("alert_id, kind, storage_path, captured_at")
      .in("alert_id", ids)
      .order("captured_at", { ascending: true }),
    supabase.from("organisations").select("id, name").in("id", orgIds),
    areaIds.length > 0
      ? supabase.from("watch_area_shapes").select("id, name").in("id", areaIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[], error: null }),
  ]);

  const images = (imageResult.data as
    | { alert_id: string; kind: string; storage_path: string; captured_at: string }[]
    | null) ?? [];

  async function url(path: string | null): Promise<string | null> {
    if (!path) return null;
    const quick = resolveAlertImage(path);
    if (quick && quick !== path) return quick;
    return (await signAlertImage(supabase, path)) ?? null;
  }

  const beforeByAlert = new Map<string, string | null>();
  const afterByAlert = new Map<string, string | null>();
  for (const image of images) {
    if (image.kind === "before" && !beforeByAlert.has(image.alert_id)) {
      beforeByAlert.set(image.alert_id, await url(image.storage_path));
    }
    if (image.kind === "after" && !afterByAlert.has(image.alert_id)) {
      afterByAlert.set(image.alert_id, await url(image.storage_path));
    }
  }

  const orgNames = new Map(
    ((orgResult.data as { id: string; name: string }[] | null) ?? []).map((org) => [org.id, org.name]),
  );
  const areaNames = new Map(
    ((areaResult.data as { id: string; name: string }[] | null) ?? []).map((area) => [area.id, area.name]),
  );

  return alerts.map((alert) => ({
    id: alert.id,
    organisation: orgNames.get(alert.org_id) ?? "Unknown organisation",
    areaName: alert.area_id ? areaNames.get(alert.area_id) ?? null : null,
    type: alert.type,
    severity: alert.severity,
    status: alert.status,
    confidence: num(alert.confidence),
    summary: alert.summary,
    detectedAt: alert.detected_at,
    distanceToAssetM: alert.distance_to_asset_m,
    beforeUrl: beforeByAlert.get(alert.id) ?? null,
    afterUrl: afterByAlert.get(alert.id) ?? null,
  }));
}

/* ------------------------------------------------------------------ */
/* Demo requests                                                       */
/* ------------------------------------------------------------------ */

export type DemoRequestRow = {
  id: string;
  name: string;
  company: string;
  role: string | null;
  email: string;
  phone: string | null;
  organisationType: string;
  areaOfInterest: string | null;
  approxKm: string | null;
  message: string | null;
  status: DemoStatus;
  notes: string | null;
  source: string;
  createdAt: string;
};

export async function loadDemoRequests(): Promise<DemoRequestRow[]> {
  const service = getServiceClient();
  if (!service) return [];

  const { data, error } = await service
    .from("demo_requests")
    .select(
      "id, name, company, role, email, phone, organisation_type, area_of_interest, approx_km, message, status, notes, source, created_at",
    )
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) {
    console.error("[oline] demo requests", error);
    return [];
  }

  return ((data as
    | {
        id: string;
        name: string;
        company: string;
        role: string | null;
        email: string;
        phone: string | null;
        organisation_type: string;
        area_of_interest: string | null;
        approx_km: string | null;
        message: string | null;
        status: DemoStatus;
        notes: string | null;
        source: string;
        created_at: string;
      }[]
    | null) ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    company: row.company,
    role: row.role,
    email: row.email,
    phone: row.phone,
    organisationType: row.organisation_type,
    areaOfInterest: row.area_of_interest,
    approxKm: row.approx_km,
    message: row.message,
    status: row.status,
    notes: row.notes,
    source: row.source,
    createdAt: row.created_at,
  }));
}

/* ------------------------------------------------------------------ */
/* Users                                                               */
/* ------------------------------------------------------------------ */

export type AdminUserRow = {
  id: string;
  name: string;
  email: string | null;
  role: UserRole;
  organisation: string | null;
  createdAt: string;
  lastSignInAt: string | null;
};

export async function loadAdminUsers(): Promise<AdminUserRow[]> {
  const supabase = await createServerSupabase();
  if (!supabase) return [];

  const [profileResult, orgResult] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, org_id, full_name, role, created_at")
      .order("created_at", { ascending: false }),
    supabase.from("organisations").select("id, name"),
  ]);

  if (profileResult.error) console.error("[oline] admin users", profileResult.error);

  const profiles = (profileResult.data as
    | { id: string; org_id: string | null; full_name: string | null; role: UserRole; created_at: string }[]
    | null) ?? [];

  const emails = new Map<string, { email: string | null; lastSignInAt: string | null }>();
  const service = getServiceClient();
  if (service) {
    const { data, error } = await service.auth.admin.listUsers({ page: 1, perPage: 200 });
    if (error) console.error("[oline] admin users auth", error);
    for (const user of data?.users ?? []) {
      emails.set(user.id, { email: user.email ?? null, lastSignInAt: user.last_sign_in_at ?? null });
    }
  }

  const orgNames = new Map(
    ((orgResult.data as { id: string; name: string }[] | null) ?? []).map((org) => [org.id, org.name]),
  );

  return profiles.map((profile) => ({
    id: profile.id,
    name: profile.full_name ?? "Unnamed",
    email: emails.get(profile.id)?.email ?? null,
    role: profile.role,
    organisation: profile.org_id ? orgNames.get(profile.org_id) ?? null : null,
    createdAt: profile.created_at,
    lastSignInAt: emails.get(profile.id)?.lastSignInAt ?? null,
  }));
}

/* ------------------------------------------------------------------ */
/* Audit log                                                           */
/* ------------------------------------------------------------------ */

export type AuditRow = {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  metadata: unknown;
  ip: string | null;
  createdAt: string;
  actor: string | null;
  organisation: string | null;
};

export type AuditFilter = { action?: string; entity?: string };

export async function loadAuditLog(filter: AuditFilter, limit: number): Promise<AuditRow[]> {
  const supabase = await createServerSupabase();
  if (!supabase) return [];

  let query = supabase
    .from("audit_log")
    .select("id, actor_id, org_id, action, entity, entity_id, metadata, ip, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);

  const clean = (value: string | undefined) => value?.trim().replace(/[%,()]/g, "") ?? "";
  const action = clean(filter.action);
  const entity = clean(filter.entity);
  if (action) query = query.ilike("action", `%${action}%`);
  if (entity) query = query.ilike("entity", `%${entity}%`);

  const { data, error } = await query;
  if (error) {
    console.error("[oline] audit log", error);
    return [];
  }

  const rows = (data as
    | {
        id: string;
        actor_id: string | null;
        org_id: string | null;
        action: string;
        entity: string;
        entity_id: string | null;
        metadata: unknown;
        ip: string | null;
        created_at: string;
      }[]
    | null) ?? [];

  const actorIds = [...new Set(rows.map((row) => row.actor_id).filter((id): id is string => Boolean(id)))];
  const orgIds = [...new Set(rows.map((row) => row.org_id).filter((id): id is string => Boolean(id)))];

  const [actorResult, orgResult] = await Promise.all([
    actorIds.length > 0
      ? supabase.from("profiles").select("id, full_name").in("id", actorIds)
      : Promise.resolve({ data: [] as { id: string; full_name: string | null }[], error: null }),
    orgIds.length > 0
      ? supabase.from("organisations").select("id, name").in("id", orgIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[], error: null }),
  ]);

  const actors = new Map(
    ((actorResult.data as { id: string; full_name: string | null }[] | null) ?? []).map((row) => [
      row.id,
      row.full_name,
    ]),
  );
  const orgs = new Map(
    ((orgResult.data as { id: string; name: string }[] | null) ?? []).map((row) => [row.id, row.name]),
  );

  return rows.map((row) => ({
    id: row.id,
    action: row.action,
    entity: row.entity,
    entityId: row.entity_id,
    metadata: row.metadata,
    ip: row.ip,
    createdAt: row.created_at,
    actor: row.actor_id ? actors.get(row.actor_id) ?? null : null,
    organisation: row.org_id ? orgs.get(row.org_id) ?? null : null,
  }));
}

/* ------------------------------------------------------------------ */
/* System health                                                       */
/* ------------------------------------------------------------------ */

export type HealthCheck = { label: string; state: "ok" | "warn" | "fail"; detail: string };

export type SystemScan = {
  id: string;
  status: string;
  startedAt: string;
  finishedAt: string | null;
  imagesProcessed: number;
  alertsCreated: number;
  error: string | null;
  organisation: string | null;
};

export type NotificationFailure = {
  id: string;
  alertId: string;
  channel: string;
  recipient: string;
  error: string | null;
  createdAt: string;
};

export type SystemHealth = {
  checks: HealthCheck[];
  scans: SystemScan[];
  counts: {
    organisations: number;
    alerts: number;
    areas: number;
    users: number;
    ingestKeys: number;
  };
  notifications: {
    sent: number;
    failed: number;
    suppressed: number;
    failures: NotificationFailure[];
  };
  environment: { demoMode: boolean; mapStyle: boolean; emailFrom: string | null };
};

export async function loadSystemHealth(): Promise<SystemHealth | null> {
  const supabase = await createServerSupabase();
  if (!supabase) return null;

  const [orgCount, alertCount, areaCount, scanResult, keyCount, notificationResult] = await Promise.all([
    supabase.from("organisations").select("id", { count: "exact", head: true }),
    supabase.from("alerts").select("id", { count: "exact", head: true }),
    supabase.from("watch_areas").select("id", { count: "exact", head: true }),
    supabase
      .from("scans")
      .select("id, status, started_at, finished_at, images_processed, alerts_created, error, org_id")
      .order("started_at", { ascending: false })
      .limit(6),
    supabase
      .from("api_keys")
      .select("id", { count: "exact", head: true })
      .eq("scope", "ingest")
      .is("revoked_at", null),
    supabase
      .from("notifications")
      .select("id, alert_id, channel, recipient, status, error, created_at")
      .gte("created_at", sinceDays(7).toISOString())
      .order("created_at", { ascending: false })
      .limit(250),
  ]);

  const notificationRows = (notificationResult.data as
    | {
        id: string;
        alert_id: string;
        channel: string;
        recipient: string;
        status: "sent" | "failed" | "suppressed" | "queued";
        error: string | null;
        created_at: string;
      }[]
    | null) ?? [];

  const notificationCounts = { sent: 0, failed: 0, suppressed: 0, failures: [] as NotificationFailure[] };
  for (const row of notificationRows) {
    if (row.status === "sent") notificationCounts.sent += 1;
    if (row.status === "failed") notificationCounts.failed += 1;
    if (row.status === "suppressed") notificationCounts.suppressed += 1;
  }
  notificationCounts.failures = notificationRows
    .filter((row) => row.status === "failed")
    .slice(0, 6)
    .map((row) => ({
      id: row.id,
      alertId: row.alert_id,
      channel: row.channel,
      recipient: row.recipient,
      error: row.error,
      createdAt: row.created_at,
    }));

  const scans = (scanResult.data as
    | {
        id: string;
        status: string;
        started_at: string;
        finished_at: string | null;
        images_processed: number;
        alerts_created: number;
        error: string | null;
        org_id: string;
      }[]
    | null) ?? [];

  const orgIds = [...new Set(scans.map((scan) => scan.org_id))];
  const orgNames = new Map<string, string>();
  if (orgIds.length > 0) {
    const { data } = await supabase.from("organisations").select("id, name").in("id", orgIds);
    for (const org of (data as { id: string; name: string }[] | null) ?? []) orgNames.set(org.id, org.name);
  }

  const checks: HealthCheck[] = [];

  checks.push(
    orgCount.error
      ? { label: "Database", state: "fail", detail: orgCount.error.message }
      : {
          label: "Database",
          state: "ok",
          detail: `${orgCount.count ?? 0} organisations · ${alertCount.count ?? 0} alerts · ${areaCount.count ?? 0} watch areas`,
        },
  );

  const service = getServiceClient();
  if (!service) {
    checks.push({ label: "Storage", state: "warn", detail: "Service role key not configured" });
  } else {
    const { error } = await service.storage.from("alert-images").list("", { limit: 1 });
    checks.push(
      error
        ? { label: "Storage", state: "fail", detail: error.message }
        : { label: "Storage", state: "ok", detail: "alert-images bucket reachable" },
    );
  }

  checks.push(
    process.env.RESEND_API_KEY
      ? { label: "Email", state: "ok", detail: "Resend key configured" }
      : { label: "Email", state: "warn", detail: "RESEND_API_KEY unset — emails log to the server console" },
  );

  checks.push({
    label: "SMS / WhatsApp",
    state: "warn",
    detail: "Log driver — deliveries are recorded, no gateway configured",
  });
  checks.push(
    keyCount.count && keyCount.count > 0
      ? { label: "Ingest API keys", state: "ok", detail: `${keyCount.count} active ingest key(s)` }
      : { label: "Ingest API keys", state: "warn", detail: "No active ingest key — run scripts/ingest-key.mjs" },
  );

  const lastScan = scans[0];
  checks.push(
    lastScan
      ? {
          label: "Last scan",
          state: lastScan.status === "failed" ? "fail" : lastScan.status === "succeeded" ? "ok" : "warn",
          detail: `${lastScan.status} · ${new Date(lastScan.started_at).toLocaleString("en-NG", {
            timeZone: "UTC",
          })}${lastScan.error ? ` · ${lastScan.error}` : ""}`,
        }
      : { label: "Last scan", state: "warn", detail: "No scans recorded" },
  );

  return {
    checks,
    scans: scans.map((scan) => ({
      id: scan.id,
      status: scan.status,
      startedAt: scan.started_at,
      finishedAt: scan.finished_at,
      imagesProcessed: scan.images_processed,
      alertsCreated: scan.alerts_created,
      error: scan.error,
      organisation: orgNames.get(scan.org_id) ?? null,
    })),
    counts: {
      organisations: orgCount.count ?? 0,
      alerts: alertCount.count ?? 0,
      areas: areaCount.count ?? 0,
      users: 0,
      ingestKeys: keyCount.count ?? 0,
    },
    notifications: notificationCounts,
    environment: {
      demoMode: process.env.NEXT_PUBLIC_DEMO_MODE === "true",
      mapStyle: Boolean(process.env.NEXT_PUBLIC_MAP_STYLE_URL),
      emailFrom: process.env.EMAIL_FROM ?? null,
    },
  };
}
