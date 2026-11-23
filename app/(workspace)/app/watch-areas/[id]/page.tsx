import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AreaActiveToggle } from "@/components/watch-areas/area-active-toggle";
import { AreaSeverityChart } from "@/components/watch-areas/area-severity-chart";
import { WatchAreaCanvas } from "@/components/map/watch-area-canvas";
import { parseAreaGeometry } from "@/lib/geo/geometry";
import { canManageOrganisation } from "@/lib/auth/roles";
import { requireWorkspace } from "@/lib/auth/session";
import { AREA_KIND_LABELS, SCAN_FREQUENCIES } from "@/lib/watch-areas/constants";
import { loadAreaWeeklySeverity, loadWatchArea } from "@/lib/watch-areas/load";

export const metadata: Metadata = {
  title: "Watch area",
  robots: { index: false, follow: false },
};

export default async function WatchAreaDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { profile, organisation } = await requireWorkspace(`/app/watch-areas/${id}`);

  const area = await loadWatchArea(organisation.id, id);
  if (!area) notFound();

  const weekly = await loadAreaWeeklySeverity(area.id);
  const geometry = parseAreaGeometry(area.geometry);
  const canManage = canManageOrganisation(profile.role);
  const scans = SCAN_FREQUENCIES.find((option) => option.value === area.scanFrequencyDays);

  return (
    <div className="workspace-main">
      <div className="container">
        <p className="eyebrow alert-breadcrumb">
          <Link href="/app/watch-areas">← Watch areas</Link>
          <span aria-hidden="true">/</span>
          <Link href={`/app/alerts?area=${area.id}`}>Alerts in this area</Link>
        </p>

        <div className="workspace-head">
          <div>
            <span className="eyebrow">
              {AREA_KIND_LABELS[area.kind]} · {scans?.label ?? `Every ${area.scanFrequencyDays} days`}
            </span>
            <h1 className="display">{area.name}</h1>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <span className={`status-pill ${area.active ? "active" : "pending"}`}>
              {area.active ? "Active" : "Paused"}
            </span>
            {canManage ? (
              <>
                <Link href={`/app/watch-areas/${area.id}/edit`} className="btn">
                  Edit area
                </Link>
                <AreaActiveToggle id={area.id} active={area.active} />
              </>
            ) : null}
          </div>
        </div>

        <div className="workspace-grid">
          <div style={{ display: "grid", gap: 26 }}>
            <div className="panel">
              <h2>Geometry</h2>
              <p className="panel-sub">
                Stored as PostGIS geometry in WGS 84. Length and area below are computed by the
                database, not the browser.
              </p>
              {geometry ? (
                <WatchAreaCanvas geometry={geometry} kind={area.kind} height={360} readOnly />
              ) : (
                <p className="empty-note">No geometry is attached to this area.</p>
              )}
            </div>

            <div className="panel">
              <h2>Alerts per week</h2>
              <p className="panel-sub">
                Released alerts in this area over the last 12 weeks, stacked by severity. Pending-QA
                detections are excluded.
              </p>
              <AreaSeverityChart data={weekly} />
            </div>
          </div>

          <div style={{ display: "grid", gap: 26 }}>
            <div className="panel">
              <h2>Area record</h2>
              <ul className="app-list">
                <li>
                  <span>Status</span>
                  <span>{area.active ? "Active" : "Paused"}</span>
                </li>
                <li>
                  <span>Kind</span>
                  <span>{AREA_KIND_LABELS[area.kind]}</span>
                </li>
                <li>
                  <span>Length</span>
                  <span>{area.lengthKm === null ? "—" : `${area.lengthKm.toFixed(2)} km`}</span>
                </li>
                <li>
                  <span>Area</span>
                  <span>{area.areaKm2 === null ? "—" : `${area.areaKm2.toFixed(2)} km²`}</span>
                </li>
                {area.kind === "pipeline_corridor" ? (
                  <li>
                    <span>Buffer</span>
                    <span>{area.bufferM === null ? "—" : `${area.bufferM} m each side`}</span>
                  </li>
                ) : null}
                <li>
                  <span>Scan frequency</span>
                  <span>{scans?.label ?? `Every ${area.scanFrequencyDays} days`}</span>
                </li>
                <li>
                  <span>Alerts · 30 days</span>
                  <span>{area.alerts30d}</span>
                </li>
                <li>
                  <span>Created</span>
                  <span>
                    {new Date(area.createdAt).toLocaleDateString("en-NG", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  </span>
                </li>
                <li>
                  <span>Area ID</span>
                  <span style={{ wordBreak: "break-all" }}>{area.id}</span>
                </li>
              </ul>
              <p className="empty-note" style={{ marginTop: 16 }}>
                {area.active
                  ? "This area counts towards the organisation's km quota while active."
                  : "Paused areas keep their history but are not scanned and do not use quota."}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
