import type { Metadata } from "next";
import Link from "next/link";
import { AreaActiveToggle } from "@/components/watch-areas/area-active-toggle";
import { canManageOrganisation } from "@/lib/auth/roles";
import { requireWorkspace } from "@/lib/auth/session";
import { AREA_KIND_LABELS, SCAN_FREQUENCIES } from "@/lib/watch-areas/constants";
import { loadWatchAreas, quotaUsed } from "@/lib/watch-areas/load";

export const metadata: Metadata = {
  title: "Watch areas",
  robots: { index: false, follow: false },
};

function coverageLabel(area: Awaited<ReturnType<typeof loadWatchAreas>>[number]): string {
  if (area.kind === "pipeline_corridor") {
    return area.lengthKm === null ? "—" : `${area.lengthKm.toFixed(1)} km`;
  }
  return area.areaKm2 === null ? "—" : `${area.areaKm2.toFixed(1)} km²`;
}

export default async function WatchAreasPage() {
  const { profile, organisation } = await requireWorkspace("/app/watch-areas");
  const areas = await loadWatchAreas(organisation.id);

  const used = quotaUsed(areas);
  const quota = Number(organisation.km_quota);
  const percent = quota > 0 ? Math.min(100, (used / quota) * 100) : 0;
  const canManage = canManageOrganisation(profile.role);
  const activeAreas = areas.filter((area) => area.active).length;

  return (
    <div className="workspace-main">
      <div className="container">
        <div className="workspace-head">
          <div>
            <span className="eyebrow">Workspace / Watch areas</span>
            <h1 className="display">Watch areas</h1>
          </div>
          {canManage ? (
            <Link href="/app/watch-areas/new" className="btn btn-primary">
              New watch area
            </Link>
          ) : null}
        </div>

        <div className="stat-row" style={{ marginBottom: 26 }}>
          <div className="stat-cell">
            <strong>{activeAreas}</strong>
            <span>Active areas</span>
          </div>
          <div className="stat-cell">
            <strong>{used.toFixed(1)} km</strong>
            <span>Coverage in use</span>
          </div>
          <div className="stat-cell">
            <strong>{quota.toFixed(0)} km</strong>
            <span>Quota</span>
          </div>
        </div>

        <div className="quota">
          <div className="quota-head">
            <span>Quota</span>
            <span>
              {used.toFixed(1)} of {quota.toFixed(0)} km
            </span>
          </div>
          <div className="quota-bar" role="img" aria-label={`${percent.toFixed(0)}% of quota used`}>
            <span style={{ width: `${percent}%` }} />
          </div>
          <p className="empty-note" style={{ marginTop: 8 }}>
            Corridors count by length; zones and facilities count by area. Deactivating an area frees
            its quota immediately.
          </p>
        </div>

        {areas.length === 0 ? (
          <div className="panel">
            <h2>No watch areas yet</h2>
            <p className="panel-sub">
              Watch areas define what Oline scans for your organisation. Draw a corridor or zone, or
              import a KML, GeoJSON or zipped shapefile.
            </p>
            {canManage ? (
              <Link href="/app/watch-areas/new" className="btn btn-primary">
                Create the first area
              </Link>
            ) : (
              <p className="empty-note">An organisation admin can add the first area.</p>
            )}
          </div>
        ) : (
          <div className="alert-table-wrap">
            <table className="alert-table">
              <thead>
                <tr>
                  <th scope="col">Area</th>
                  <th scope="col">Kind</th>
                  <th scope="col">Coverage</th>
                  <th scope="col">Scan</th>
                  <th scope="col">Alerts · 30d</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {areas.map((area) => (
                  <tr key={area.id}>
                    <td>
                      <Link href={`/app/watch-areas/${area.id}`} className="area-name">
                        {area.name}
                      </Link>
                    </td>
                    <td>{AREA_KIND_LABELS[area.kind]}</td>
                    <td className="nowrap">
                      {coverageLabel(area)}
                      {area.bufferM && area.kind === "pipeline_corridor" ? (
                        <span className="area-buffer"> ±{area.bufferM} m</span>
                      ) : null}
                    </td>
                    <td className="nowrap">
                      {SCAN_FREQUENCIES.find((option) => option.value === area.scanFrequencyDays)
                        ?.label ?? `Every ${area.scanFrequencyDays} days`}
                    </td>
                    <td className="nowrap">{area.alerts30d}</td>
                    <td>
                      <span className={`status-pill ${area.active ? "active" : "pending"}`}>
                        {area.active ? "Active" : "Paused"}
                      </span>
                      {canManage ? (
                        <span className="area-toggle-wrap">
                          <AreaActiveToggle id={area.id} active={area.active} />
                        </span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="empty-note" style={{ marginTop: 24 }}>
          Coverage is calculated by PostGIS from the stored geometry and rechecked against the quota
          on every save. Alerts are unverified AI flags until a person confirms them.
        </p>
      </div>
    </div>
  );
}
