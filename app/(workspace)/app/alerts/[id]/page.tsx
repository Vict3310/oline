import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Geometry } from "geojson";
import { AlertImageCompare, type AlertImagePair } from "@/components/app/alert-image-compare";
import { AlertVerifyPanel } from "@/components/app/alert-verify-panel";
import { CopyButton } from "@/components/app/copy-button";
import { AlertMiniMap } from "@/components/map/alert-mini-map";
import { isIllustrativeImage, signAlertImage } from "@/lib/alert-images";
import { canVerifyAlerts } from "@/lib/auth/roles";
import { requireWorkspace } from "@/lib/auth/session";
import { SEVERITY_COLORS, SEVERITY_LABELS, STATUS_LABELS, TYPE_LABELS } from "@/lib/map/constants";
import type { AlertStatus, AlertType, Severity } from "@/lib/map/types";
import { createServerSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Alert",
  robots: { index: false, follow: false },
};

type AlertDetailPoint = {
  id: string;
  type: AlertType;
  severity: Severity;
  status: AlertStatus;
  confidence: number | string | null;
  summary: string | null;
  detected_at: string;
  distance_to_asset_m: number | null;
  area_id: string | null;
  is_demo: boolean;
  lat: number;
  lng: number;
};

type ImageKind = "before" | "after" | "heat" | "radar" | "field_photo";

type AlertImageRow = {
  kind: ImageKind;
  storage_path: string;
  captured_at: string | null;
  lat: number | null;
  lng: number | null;
};

type AlertEventRow = {
  id: string;
  actor_id: string | null;
  action: "viewed" | "status_changed" | "note_added" | "assigned" | "photo_added";
  from_status: AlertStatus | null;
  to_status: AlertStatus | null;
  note: string | null;
  created_at: string;
};

type LocatedImage = AlertImageRow & { url: string | null };

function formatDateTime(value: string) {
  return new Date(value).toLocaleString("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function describeEvent(event: AlertEventRow, actor: string) {
  switch (event.action) {
    case "status_changed":
      return `${actor} changed the status from ${
        event.from_status ? STATUS_LABELS[event.from_status] : "unknown"
      } to ${event.to_status ? STATUS_LABELS[event.to_status] : "unknown"}.`;
    case "note_added":
      return `${actor} added a verification note.`;
    case "photo_added":
      return `${actor} attached a field photo.`;
    case "assigned":
      return `${actor} reassigned the alert.`;
    case "viewed":
      return `${actor} opened the alert.`;
    default:
      return `${actor} updated the alert.`;
  }
}

export default async function AlertDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { profile, organisation } = await requireWorkspace(`/app/alerts/${id}`);
  const supabase = await createServerSupabase();
  if (!supabase) notFound();

  const { data: point } = await supabase
    .from("alert_map_points")
    .select(
      "id, type, severity, status, confidence, summary, detected_at, distance_to_asset_m, area_id, is_demo, lat, lng",
    )
    .eq("id", id)
    .eq("org_id", organisation.id)
    .maybeSingle<AlertDetailPoint>();

  if (!point) notFound();

  const [{ data: imageData }, { data: eventData }, { data: areaData }] = await Promise.all([
    supabase
      .from("alert_images")
      .select("kind, storage_path, captured_at, lat, lng")
      .eq("alert_id", id)
      .order("created_at", { ascending: true }),
    supabase
      .from("alert_events")
      .select("id, actor_id, action, from_status, to_status, note, created_at")
      .eq("alert_id", id)
      .order("created_at", { ascending: true }),
    point.area_id
      ? supabase
          .from("watch_area_shapes")
          .select("geometry")
          .eq("id", point.area_id)
          .maybeSingle<{ geometry: Geometry }>()
      : Promise.resolve({ data: null }),
  ]);

  const imageRows = (imageData as AlertImageRow[] | null) ?? [];
  const events = (eventData as AlertEventRow[] | null) ?? [];
  const areaName = point.area_id
    ? (
        await supabase
          .from("watch_areas")
          .select("name")
          .eq("id", point.area_id)
          .maybeSingle<{ name: string }>()
      ).data?.name ?? null
    : null;

  const actorIds = [
    ...new Set(events.map((event) => event.actor_id).filter((value): value is string => Boolean(value))),
  ];
  const actorNames = new Map<string, string>();
  if (actorIds.length > 0) {
    const { data: actorData } = await supabase
      .from("profiles")
      .select("id, full_name")
      .in("id", actorIds);
    for (const actor of (actorData as { id: string; full_name: string | null }[] | null) ?? []) {
      actorNames.set(actor.id, actor.full_name?.trim() || "A team member");
    }
  }

  const images: LocatedImage[] = await Promise.all(
    imageRows.map(async (image) => ({ ...image, url: await signAlertImage(supabase, image.storage_path) })),
  );

  const before = images.find((image) => image.kind === "before");
  const after = images.find((image) => image.kind === "after");
  const heat = images.find((image) => image.kind === "heat");
  const radar = images.find((image) => image.kind === "radar");
  const fieldPhotos = images.filter((image) => image.kind === "field_photo");

  const pairs: AlertImagePair[] = [];
  if (before || after) {
    pairs.push({
      id: "visual",
      label: "Before / after",
      before: before?.url ?? null,
      after: after?.url ?? null,
    });
  }
  if (heat || radar) {
    pairs.push({
      id: "analysis",
      label: "Heat / radar",
      before: heat?.url ?? null,
      after: radar?.url ?? null,
    });
  }

  const illustrative = imageRows.some((image) => isIllustrativeImage(image.storage_path));
  const compareCaption = illustrative
    ? "Illustrative example — demo imagery, not a live detection."
    : "Signed imagery links are private and expire one hour after this page loads.";

  const lat = Number(point.lat);
  const lng = Number(point.lng);
  const coordinateText = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  const demoMode = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
  const mayVerify = canVerifyAlerts(profile.role);

  return (
    <div className="workspace-main">
      <div className="container">
        <p className="eyebrow alert-breadcrumb">
          <Link href="/app/alerts">← All alerts</Link>
          <span aria-hidden="true">/</span>
          <Link href="/app/map">Live map</Link>
        </p>

        <div className="workspace-head">
          <div>
            <span className="eyebrow">
              {TYPE_LABELS[point.type]} · Detected {formatDateTime(point.detected_at)}
            </span>
            <h1 className="display">{point.summary ?? TYPE_LABELS[point.type]}</h1>
            <p className="alert-coords">
              <span>{coordinateText}</span>
              <CopyButton value={coordinateText} label="Copy coordinates" />
              <a href={googleMapsUrl} target="_blank" rel="noreferrer noopener">
                Open in Google Maps ↗
              </a>
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <span
              className="status-pill"
              style={{ color: "#0e1626", borderColor: SEVERITY_COLORS[point.severity] }}
            >
              <span
                className="legend-dot"
                style={{ backgroundColor: SEVERITY_COLORS[point.severity] }}
              />
              {SEVERITY_LABELS[point.severity]}
            </span>
            <span className="status-pill staff">{STATUS_LABELS[point.status]}</span>
            {demoMode && point.is_demo ? <span className="status-pill pending">Demo data</span> : null}
          </div>
        </div>

        <div className="workspace-grid">
          <div style={{ display: "grid", gap: 26 }}>
            <div className="panel">
              <h2>Imagery</h2>
              <p className="panel-sub">
                Drag the handle to compare the baseline and the latest pass. Imagery shows what a
                model flagged; it is not verification.
              </p>
              <AlertImageCompare pairs={pairs} caption={compareCaption} />
            </div>

            <div className="panel">
              <h2>Location</h2>
              <p className="panel-sub">
                {areaName ? `Inside ${areaName}.` : "No watch area is attached to this alert."} The
                dashed line is the monitored asset where one exists.
              </p>
              <AlertMiniMap
                lat={lat}
                lng={lng}
                severity={point.severity}
                status={point.status}
                geometry={areaData?.geometry ?? null}
                label={point.summary ?? TYPE_LABELS[point.type]}
              />
            </div>

            <div className="panel">
              <h2>Timeline</h2>
              <p className="panel-sub">
                Every verification action is recorded. Notes and status changes cannot be edited
                away.
              </p>
              <ol className="alert-timeline">
                <li>
                  <time>{formatDateTime(point.detected_at)}</time>
                  <p>Detected by the Oline scan pipeline. AI flag, not verified.</p>
                </li>
                {events.map((event) => (
                  <li key={event.id}>
                    <time>{formatDateTime(event.created_at)}</time>
                    <p>
                      {describeEvent(
                        event,
                        (event.actor_id && actorNames.get(event.actor_id)) || "A team member",
                      )}
                    </p>
                    {event.note ? <p className="note">{event.note}</p> : null}
                  </li>
                ))}
              </ol>
              {events.length === 0 ? (
                <p className="empty-note" style={{ marginTop: 14 }}>
                  No verification activity yet. This alert is still an unverified AI flag.
                </p>
              ) : null}
            </div>
          </div>

          <div style={{ display: "grid", gap: 26 }}>
            <div className="panel">
              <h2>{mayVerify ? "Verify alert" : "Verification"}</h2>
              <p className="map-flag">
                AI flag — requires human verification. A person has not confirmed this detection
                unless the timeline says so.
              </p>
              {mayVerify ? (
                <AlertVerifyPanel alertId={point.id} currentStatus={point.status} />
              ) : (
                <p className="empty-note">
                  Your role is read only. An organisation admin can grant analyst or field access
                  to record verification.
                </p>
              )}
            </div>

            <div className="panel">
              <h2>Alert record</h2>
              <ul className="app-list">
                <li>
                  <span>Status</span>
                  <span>{STATUS_LABELS[point.status]}</span>
                </li>
                <li>
                  <span>Type</span>
                  <span>{TYPE_LABELS[point.type]}</span>
                </li>
                <li>
                  <span>Severity</span>
                  <span>{SEVERITY_LABELS[point.severity]}</span>
                </li>
                <li>
                  <span>Confidence</span>
                  <span>
                    {point.confidence === null ? "—" : `${Math.round(Number(point.confidence) * 100)}%`}
                  </span>
                </li>
                <li>
                  <span>Detected</span>
                  <span>{formatDateTime(point.detected_at)}</span>
                </li>
                <li>
                  <span>Watch area</span>
                  <span>{areaName ?? "—"}</span>
                </li>
                <li>
                  <span>Distance to asset</span>
                  <span>
                    {point.distance_to_asset_m === null ? "—" : `${point.distance_to_asset_m} m`}
                  </span>
                </li>
                <li>
                  <span>Coordinates</span>
                  <span>{coordinateText}</span>
                </li>
                <li>
                  <span>Alert ID</span>
                  <span style={{ wordBreak: "break-all" }}>{point.id}</span>
                </li>
              </ul>
            </div>

            {fieldPhotos.length > 0 ? (
              <div className="panel">
                <h2>Field photos</h2>
                <p className="panel-sub">Uploaded by a person on the ground.</p>
                <div className="alert-photos">
                  {fieldPhotos.map((photo, index) => (
                    <figure key={`${photo.storage_path}-${index}`}>
                      {photo.url ? (
                        <a href={photo.url} target="_blank" rel="noreferrer noopener">
                          <img src={photo.url} alt="Field photo attached during verification" />
                        </a>
                      ) : null}
                      <figcaption>
                        {photo.captured_at ? formatDateTime(photo.captured_at) : "Field photo"}
                        {photo.lat !== null && photo.lng !== null
                          ? ` · ${Number(photo.lat).toFixed(4)}, ${Number(photo.lng).toFixed(4)}`
                          : ""}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
