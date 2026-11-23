import type { Metadata } from "next";
import Link from "next/link";
import { AlertVolumeChart, DemoPipelineChart } from "@/components/admin/overview-charts";
import { loadAdminOrganisations, loadAdminOverview } from "@/lib/admin/load";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Operations overview",
  robots: { index: false, follow: false },
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
}

export default async function AdminOverviewPage() {
  const { profile } = await requireStaff("/admin");
  const [overview, organisations] = await Promise.all([loadAdminOverview(), loadAdminOrganisations()]);

  if (!overview) {
    return (
      <div className="workspace-main">
        <div className="container">
          <p className="auth-notice">Supabase is not connected, so the overview cannot load.</p>
        </div>
      </div>
    );
  }

  const pending = organisations.filter((org) => org.status === "pending").slice(0, 6);
  const weekTotal = overview.alertsWeek.released + overview.alertsWeek.pending;

  return (
    <div className="workspace-main">
      <div className="container">
        <div className="workspace-head">
          <div>
            <span className="eyebrow">Oline staff / Overview</span>
            <h1 className="display">Operations overview.</h1>
          </div>
          <span className="status-pill staff">{ROLE_LABELS[profile.role]}</span>
        </div>

        <div className="stat-row admin-stat-row">
          <div className="stat-cell">
            <strong>{overview.orgs.active}</strong>
            <span>Active organisations</span>
          </div>
          <div className="stat-cell">
            <strong>{overview.orgs.pending}</strong>
            <span>Awaiting approval</span>
          </div>
          <div className="stat-cell">
            <strong>{overview.coverageKm.toFixed(0)} km</strong>
            <span>Coverage monitored</span>
          </div>
          <div className="stat-cell">
            <strong>{weekTotal}</strong>
            <span>Alerts · 7 days</span>
          </div>
          <div className="stat-cell">
            <strong>{overview.confirmationRate === null ? "—" : `${Math.round(overview.confirmationRate * 100)}%`}</strong>
            <span>Confirmation rate</span>
          </div>
          <div className="stat-cell">
            <strong>{overview.pendingReview}</strong>
            <span>Awaiting review</span>
          </div>
        </div>

        <div className="workspace-grid">
          <div className="panel">
            <h2>Alert volume · last 14 days</h2>
            <p className="panel-sub">
              Released to organisations in teal; still in QA in amber. {overview.alertsWeek.released} released
              and {overview.alertsWeek.pending} pending in the last 7 days.
            </p>
            <AlertVolumeChart data={overview.series} />
          </div>

          <div style={{ display: "grid", gap: 26 }}>
            <div className="panel">
              <h2>Demo pipeline</h2>
              <p className="panel-sub">
                {overview.demos.new} new · {overview.demos.meeting + overview.demos.pilot} in progress ·{" "}
                {overview.demos.won} won
              </p>
              <DemoPipelineChart data={overview.demos} />
              <Link href="/admin/demo-requests" className="link">
                Open the board
              </Link>
            </div>

            <div className="panel">
              <h2>Last scan</h2>
              {overview.lastScan ? (
                <>
                  <p className="panel-sub">
                    {overview.lastScan.organisation ?? "Unknown organisation"} ·{" "}
                    {formatDate(overview.lastScan.startedAt)}
                  </p>
                  <span
                    className={`status-pill ${
                      overview.lastScan.status === "failed"
                        ? "suspended"
                        : overview.lastScan.status === "succeeded"
                          ? "active"
                          : "pending"
                    }`}
                  >
                    {overview.lastScan.status}
                  </span>
                  {overview.lastScan.error ? (
                    <p className="admin-control-message error">{overview.lastScan.error}</p>
                  ) : null}
                </>
              ) : (
                <p className="empty-note">No scans recorded yet.</p>
              )}
              <Link href="/admin/system" className="link">
                System health
              </Link>
            </div>
          </div>
        </div>

        <div className="workspace-grid" style={{ marginTop: 26 }}>
          <div className="panel">
            <h2>Pending approvals</h2>
            <p className="panel-sub">
              Approving activates the organisation and its km quota; suspending cuts access without
              deleting data.
            </p>
            {pending.length === 0 ? (
              <p className="empty-note">No organisations are waiting for approval.</p>
            ) : (
              pending.map((org) => (
                <div className="invite-row" key={org.id}>
                  <span>{org.name}</span>
                  <span className="role">
                    {org.members} {org.members === 1 ? "member" : "members"} · {org.plan}
                  </span>
                  <Link href="/admin/organisations" className="link">
                    Review
                  </Link>
                </div>
              ))
            )}
          </div>

          <div className="panel">
            <h2>Review queue</h2>
            <p className="panel-sub">
              Nothing reaches a customer until staff release it. The queue is oldest-first with keyboard
              shortcuts.
            </p>
            <div className="stat-row" style={{ marginBottom: 18 }}>
              <div className="stat-cell">
                <strong>{overview.pendingReview}</strong>
                <span>Pending QA</span>
              </div>
              <div className="stat-cell">
                <strong>{overview.alertsWeek.released}</strong>
                <span>Released · 7 days</span>
              </div>
            </div>
            <Link href="/admin/review" className="btn btn-primary">
              Review detections
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
