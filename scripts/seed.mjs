#!/usr/bin/env node
/**
 * Oline Industries demo seed (phase 4).
 *
 * Creates two active demo organisations, a user in every role, three watch
 * areas in Rivers/Bayelsa/Delta, ~120 alerts over 90 days and scan runs.
 * Everything is idempotent: re-running adds nothing new.
 *
 * Usage:
 *   node --env-file-if-exists=.env.local scripts/seed.mjs
 *   SEED_RESET=1 node --env-file-if-exists=.env.local scripts/seed.mjs
 *
 * Requires SUPABASE_SERVICE_ROLE_KEY and NEXT_PUBLIC_SUPABASE_URL.
 */

import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error(
    "Missing Supabase credentials. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or copy .env.example to .env.local).",
  );
  process.exit(1);
}

// No default: a password written in the code is one that anyone can read.
const PASSWORD = process.env.SEED_PASSWORD?.trim();
if (!PASSWORD || PASSWORD.length < 12) {
  console.error("Set SEED_PASSWORD (at least 12 characters) in .env.local before seeding.");
  process.exit(1);
}
const STAFF_EMAIL = process.env.SEED_STAFF_EMAIL ?? "staff@olineindustries.ng";
const RESET = process.env.SEED_RESET === "1";

const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// Deterministic randomness so re-seeds look the same.
function mulberry32(seed) {
  return function random() {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(20261121);
const between = (min, max) => min + rand() * (max - min);
const pick = (items) => items[Math.floor(rand() * items.length)];
const daysAgo = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

const ORGS = [
  {
    slug: "delta-pipeline-security",
    name: "Delta Pipeline Security Ltd",
    type: "pipeline_contractor",
    status: "active",
    plan: "standard",
    km_quota: 1500,
  },
  {
    slug: "bonny-energy",
    name: "Bonny Energy",
    type: "oil_company",
    status: "active",
    plan: "pilot",
    km_quota: 400,
  },
];

const AREAS = [
  {
    orgSlug: "delta-pipeline-security",
    name: "Trans-Niger corridor",
    kind: "pipeline_corridor",
    bufferM: 500,
    scanFrequency: 3,
    geom: "SRID=4326;LINESTRING(6.48 4.92, 6.62 4.84, 6.78 4.76, 6.95 4.66, 7.12 4.55)",
    alerts: 62,
  },
  {
    orgSlug: "delta-pipeline-security",
    name: "Nembe Creek corridor",
    kind: "pipeline_corridor",
    bufferM: 350,
    scanFrequency: 7,
    geom: "SRID=4326;LINESTRING(6.28 4.52, 6.38 4.46, 6.50 4.40)",
    alerts: 34,
  },
  {
    orgSlug: "bonny-energy",
    name: "Escravos facility zone",
    kind: "zone",
    bufferM: null,
    scanFrequency: 7,
    geom: "SRID=4326;POLYGON((5.42 5.58, 5.53 5.58, 5.54 5.51, 5.43 5.50, 5.42 5.58))",
    alerts: 24,
  },
];

const USERS = [
  { orgSlug: null, email: STAFF_EMAIL, name: "Oline Staff", role: "super_admin", label: "super_admin" },
  { orgSlug: null, email: "analyst@olineindustries.ng", name: "Oline Analyst", role: "oline_analyst", label: "oline_analyst" },
  { orgSlug: "delta-pipeline-security", email: "admin@deltapipeline.example", name: "Ada Okonkwo", role: "org_admin", label: "org_admin" },
  { orgSlug: "delta-pipeline-security", email: "analyst@deltapipeline.example", name: "Tunde Bakare", role: "analyst", label: "analyst" },
  { orgSlug: "delta-pipeline-security", email: "field@deltapipeline.example", name: "Ebiere Princewill", role: "field", label: "field" },
  { orgSlug: "delta-pipeline-security", email: "viewer@deltapipeline.example", name: "Ngozi Umeh", role: "viewer", label: "viewer" },
  { orgSlug: "bonny-energy", email: "admin@bonnyenergy.example", name: "Ifeoma Douglas", role: "org_admin", label: "org_admin" },
  { orgSlug: "bonny-energy", email: "field@bonnyenergy.example", name: "Tamuno Briggs", role: "field", label: "field" },
];

const IMAGE_BY_TYPE = {
  illegal_refinery: "demo/refinery-night.jpg",
  pipeline_tap: "demo/corridor.jpg",
  oil_spill: "demo/slick.jpg",
  vessel_cluster: "demo/vessels.jpg",
  clearing: "demo/delta-after.jpg",
  heat_anomaly: "demo/delta-after.jpg",
  other: "demo/corridor.jpg",
};

const SUMMARIES = {
  illegal_refinery: [
    "New tank cluster with persistent heat signature inside a mangrove clearing.",
    "Expanded refinery site: additional tanks and fresh smoke plumes since the last pass.",
  ],
  pipeline_tap: [
    "Fresh access track and disturbed soil inside the corridor right of way.",
    "Valve assembly and hose visible beside the pipeline; product staining nearby.",
  ],
  oil_spill: [
    "Iridescent sheen spreading down the creek from a single point.",
    "Dark staining along the shoreline, consistent with a recent discharge.",
  ],
  vessel_cluster: [
    "Unusual cluster of vessels anchored near the mooring outside declared activity.",
    "Vessels loitering at a creek junction across two consecutive passes.",
  ],
  clearing: [
    "New access road cutting into forest, roughly 700 m long.",
    "Canopy loss around a new camp; structures appear between passes.",
  ],
  heat_anomaly: [
    "Night combustion signature at a known creek crossing.",
    "Persistent heat source after dark, absent from the daytime baseline.",
  ],
  other: ["Unclassified structures beside the creek; analyst review pending."],
};

const TYPE_WEIGHTS = [
  "illegal_refinery",
  "illegal_refinery",
  "pipeline_tap",
  "pipeline_tap",
  "oil_spill",
  "oil_spill",
  "vessel_cluster",
  "clearing",
  "heat_anomaly",
  "other",
];

const SEVERITY_WEIGHTS = ["critical", "high", "high", "medium", "medium", "low"];
const STATUS_WEIGHTS = [
  "new",
  "new",
  "under_review",
  "confirmed",
  "confirmed",
  "confirmed",
  "resolved",
  "false_alarm",
];

function pointAlong(coords) {
  // coords: [lng, lat][] from the seeded line; pick an interpolated point with jitter.
  const index = Math.floor(rand() * (coords.length - 1));
  const [lng1, lat1] = coords[index];
  const [lng2, lat2] = coords[index + 1];
  const t = rand();
  return {
    lng: lng1 + (lng2 - lng1) * t + between(-0.012, 0.012),
    lat: lat1 + (lat2 - lat1) * t + between(-0.012, 0.012),
  };
}

async function allUsers() {
  const users = [];
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    users.push(...data.users);
    if (data.users.length < 200) break;
  }
  return users;
}

async function main() {
  console.log(`Seeding ${url}`);

  if (RESET) {
    for (const org of ORGS) {
      await supabase.from("organisations").delete().eq("slug", org.slug);
    }
    console.log("Removed existing demo organisations (cascade).");
  }

  const existingUsers = await allUsers();
  const usersByEmail = new Map(existingUsers.map((user) => [user.email?.toLowerCase(), user]));

  const orgIds = new Map();
  for (const org of ORGS) {
    const { data: found } = await supabase
      .from("organisations")
      .select("id")
      .eq("slug", org.slug)
      .maybeSingle();

    if (found) {
      orgIds.set(org.slug, found.id);
      console.log(`Organisation exists: ${org.name}`);
      continue;
    }

    const { data: created, error } = await supabase
      .from("organisations")
      .insert({
        name: org.name,
        slug: org.slug,
        type: org.type,
        status: org.status,
        plan: org.plan,
        km_quota: org.km_quota,
        country: "NG",
      })
      .select("id")
      .single();

    if (error) throw new Error(`organisation ${org.name}: ${error.message}`);
    orgIds.set(org.slug, created.id);
    console.log(`Created organisation: ${org.name}`);
  }

  for (const [slug, orgId] of orgIds) {
    const { data: existingRule } = await supabase
      .from("notification_rules")
      .select("id")
      .eq("org_id", orgId)
      .limit(1);

    if (existingRule?.length) {
      console.log(`Notification rule exists: ${slug}`);
      continue;
    }

    const { error } = await supabase.from("notification_rules").insert({
      org_id: orgId,
      name: "Operations alerts",
      min_severity: "low",
      channels: ["email", "sms"],
      recipients: [{ kind: "role", value: "org_admin" }],
      quiet_hours: { start: "21:00", end: "06:00", timezone: "Africa/Lagos" },
    });
    if (error) throw new Error(`notification rule ${slug}: ${error.message}`);
    console.log(`Created notification rule for ${slug}`);
  }

  const profileIds = new Map();
  for (const user of USERS) {
    let authUser = usersByEmail.get(user.email.toLowerCase());

    if (!authUser) {
      const { data, error } = await supabase.auth.admin.createUser({
        email: user.email,
        password: PASSWORD,
        email_confirm: true,
        // `invited` stops the signup trigger creating a second organisation.
        user_metadata: { invited: true, full_name: user.name },
      });
      if (error) throw new Error(`user ${user.email}: ${error.message}`);
      authUser = data.user;
      usersByEmail.set(user.email.toLowerCase(), authUser);
      console.log(`Created user: ${user.email} (${user.role})`);
    } else {
      // Keep re-runs able to repair the demo password after it has changed.
      const { error } = await supabase.auth.admin.updateUserById(authUser.id, {
        password: PASSWORD,
        email_confirm: true,
      });
      if (error) throw new Error(`password ${user.email}: ${error.message}`);
    }

    const orgId = user.orgSlug ? orgIds.get(user.orgSlug) : null;
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .upsert(
        {
          id: authUser.id,
          org_id: orgId,
          full_name: user.name,
          role: user.role,
        },
        { onConflict: "id" },
      )
      .select("id")
      .single();

    if (profileError) throw new Error(`profile ${user.email}: ${profileError.message}`);
    profileIds.set(user.email, profile.id);
  }

  for (const area of AREAS) {
    const orgId = orgIds.get(area.orgSlug);
    const { data: existing } = await supabase
      .from("watch_areas")
      .select("id")
      .eq("org_id", orgId)
      .eq("name", area.name)
      .maybeSingle();

    if (existing) {
      console.log(`Watch area exists: ${area.name}`);
      continue;
    }

    const { error } = await supabase.from("watch_areas").insert({
      org_id: orgId,
      name: area.name,
      kind: area.kind,
      geom: area.geom,
      buffer_m: area.bufferM,
      scan_frequency_days: area.scanFrequency,
      created_by: profileIds.get("admin@deltapipeline.example") ?? null,
    });

    if (error) throw new Error(`watch area ${area.name}: ${error.message}`);
    console.log(`Created watch area: ${area.name}`);
  }

  const { data: areasInDb } = await supabase
    .from("watch_areas")
    .select("id, org_id, name, kind, geom")
    .in("org_id", [...orgIds.values()]);

  const areasByOrg = new Map();
  for (const area of areasInDb ?? []) {
    const list = areasByOrg.get(area.org_id) ?? [];
    list.push(area);
    areasByOrg.set(area.org_id, list);
  }

  const { count: alertCount } = await supabase
    .from("alerts")
    .select("id", { count: "exact", head: true });

  if ((alertCount ?? 0) === 0) {
    const scanRows = [];
    for (const org of ORGS) {
      const orgAreas = areasByOrg.get(orgIds.get(org.slug)) ?? [];
      for (let index = 0; index < 6; index += 1) {
        scanRows.push({
          org_id: orgIds.get(org.slug),
          area_id: orgAreas[index % Math.max(orgAreas.length, 1)]?.id ?? null,
          started_at: daysAgo(index * 5 + 1),
          finished_at: daysAgo(index * 5 + 1),
          status: index === 5 ? "failed" : "succeeded",
          sources: ["sentinel-2", "sentinel-1"],
          images_processed: Math.floor(between(20, 90)),
          alerts_created: Math.floor(between(0, 8)),
          model_version: "rules-v0",
          error: index === 5 ? "Cloud cover above threshold for optical pass" : null,
        });
      }
    }

    const { data: scans, error: scanError } = await supabase.from("scans").insert(scanRows).select("id, org_id");
    if (scanError) throw new Error(`scans: ${scanError.message}`);

    const alerts = [];
    for (const area of AREAS) {
      const orgId = orgIds.get(area.orgSlug);
      const orgAreas = areasByOrg.get(orgId) ?? [];
      const areaRow = orgAreas.find((row) => row.name === area.name);
      if (!areaRow) continue;

      const orgScans = (scans ?? []).filter((scan) => scan.org_id === orgId);
      const coords = area.kind === "pipeline_corridor"
        ? area.geom
            .replace(/^SRID=4326;LINESTRING\(/, "")
            .replace(/\)$/, "")
            .split(",")
            .map((pair) => pair.trim().split(/\s+/).map(Number))
        : [[5.475, 5.545], [5.495, 5.535], [5.46, 5.52]];

      for (let index = 0; index < area.alerts; index += 1) {
        const type = pick(TYPE_WEIGHTS);
        const severity = pick(SEVERITY_WEIGHTS);
        const status = pick(STATUS_WEIGHTS);
        const point = pointAlong(coords);
        const days = between(0, 89);

        alerts.push({
          org_id: orgId,
          area_id: areaRow.id,
          scan_id: orgScans.length ? pick(orgScans).id : null,
          type,
          severity,
          confidence: Number(between(0.38, 0.97).toFixed(2)),
          location: `SRID=4326;POINT(${point.lng.toFixed(5)} ${point.lat.toFixed(5)})`,
          distance_to_asset_m: Math.round(between(20, 900)),
          detected_at: daysAgo(days),
          image_before_date: daysAgo(days + 10).slice(0, 10),
          image_after_date: daysAgo(days).slice(0, 10),
          summary: pick(SUMMARIES[type]),
          status,
          released: index % 12 === 0 ? false : true,
          released_at: index % 12 === 0 ? null : daysAgo(days),
          model_version: "rules-v0",
          raw: { demo: true, source: "seed" },
        });
      }
    }

    const { data: inserted, error: alertError } = await supabase.from("alerts").insert(alerts).select("id, type");
    if (alertError) throw new Error(`alerts: ${alertError.message}`);
    console.log(`Created ${inserted.length} alerts`);

    const images = [];
    for (const alert of inserted) {
      images.push(
        { alert_id: alert.id, kind: "before", storage_path: "demo/delta-before.jpg", source: "seed" },
        { alert_id: alert.id, kind: "after", storage_path: IMAGE_BY_TYPE[alert.type] ?? "demo/corridor.jpg", source: "seed" },
      );
    }
    const { error: imageError } = await supabase.from("alert_images").insert(images);
    if (imageError) throw new Error(`alert_images: ${imageError.message}`);
    console.log(`Created ${images.length} alert images`);
  } else {
    console.log(`Alerts already present (${alertCount}); skipping alert seed`);
  }

  const { count: demoCount } = await supabase
    .from("demo_requests")
    .select("id", { count: "exact", head: true });

  if ((demoCount ?? 0) === 0) {
    await supabase.from("demo_requests").insert([
      {
        name: "Chidi Okafor",
        company: "Rivers Pipeline Watch",
        role: "Head of security",
        email: "chidi@riverswatch.example",
        phone: "+2348030000000",
        organisation_type: "pipeline_contractor",
        area_of_interest: "Trans-Niger corridor, KP 12–90",
        approx_km: "180",
        message: "We are losing product on two segments and need earlier warning.",
        status: "new",
        source: "demo_page",
      },
      {
        name: "Halima Yusuf",
        company: "Bayelsa State Environment",
        role: "Director",
        email: "halima@bayelsa-env.example",
        organisation_type: "government",
        area_of_interest: "Nembe Creek and surrounding communities",
        approx_km: "95",
        message: "Spill response times are the constraint; can you help prioritise?",
        status: "contacted",
        source: "demo_page",
      },
    ]);

    await supabase.from("waitlist").insert([
      { email: "security@forestwatch.example", name: "Forest Watch", organisation: "Forest Watch", interest: "Forest clearing" },
      { email: "ops@borderintel.example", name: "Border Intel", organisation: "Border Intel", interest: "Border monitoring" },
    ]);
    console.log("Created demo requests and waitlist rows");
  }

  console.log("\nDone. Demo sign-in details (password for every seeded user):");
  console.log("  password: the SEED_PASSWORD you set");
  for (const user of USERS) {
    console.log(`  ${user.label.padEnd(13)} ${user.email}`);
  }
  console.log("\nLabel all seeded alerts as DEMO DATA when NEXT_PUBLIC_DEMO_MODE=true.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
