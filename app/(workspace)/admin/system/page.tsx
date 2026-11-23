import type { Metadata } from "next";
import { loadSystemHealth } from "@/lib/admin/load";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "System health",
  robots: { index: false, follow: false },
};

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-NG", { dateStyle: "short", timeStyle: "short", timeZone: "UTC" });
}

export default async function AdminSystemPage() {
  await requireStaff("/admin/system");
  const health = await loadSystemHealth();

  if (!health) {
    return (
      <div className="workspace-main">
        <div className="container">
          <p className="auth-notice">Supabase is not connected, so health checks cannot run.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="workspace-main">
      <div className="container">
        <div className="workspace-head">
          <div>
            <span className="eyebrow">Staff / System</span>
            <h1 className="display">System health</h1>
          </div>
          <span className="status-pill staff">{health.counts.alerts} alerts stored</span>
        </div>

        <div className="health-grid">
          {health.checks.map((check) => (
            <div className={`health-card ${check.state}`} key={check.label}>
              <span className="health-dot" aria-hidden="true" />
              <div>
                <h2>{check.label}</h2>
                <p>{check.detail}</p>
              </div>
              <span className="health-state">{check.state}</span>
            </div>
          ))}
        </div>

        <div className="workspace-grid" style={{ marginTop: 28 }}>
          <div className="panel">
            <h2>Scan log</h2>
            <p className="panel-sub">The last six ingest runs across every organisation.</p>
            {health.scans.length === 0 ? (
              <p className="empty-note">No scans recorded yet.</p>
            ) : (
              <div className="health-scans">
                {health.scans.map((scan) => (
                  <div className="health-scan-row" key={scan.id}>
                    <span className={`status-pill ${scan.status === "failed" ? "suspended" : scan.status === "succeeded" ? "active" : "pending"}`}>
                      {scan.status}
                    </span>
                    <span>{scan.organisation ?? "Unknown org"}</span>
                    <span className="nowrap">{formatDate(scan.startedAt)}</span>
                    <span className="nowrap">
                      {scan.imagesProcessed} images · {scan.alertsCreated} alerts
                    </span>
                    {scan.error ? <span className="admin-control-message error">{scan.error}</span> : null}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ display: "grid", gap: 26 }}>
            <div className="panel">
              <h2>Notifications · 7 days</h2>
              <p className="panel-sub">
                {health.notifications.sent} sent · {health.notifications.failed} failed ·{" "}
                {health.notifications.suppressed} held by quiet hours
              </p>
              {health.notifications.failures.length === 0 ? (
                <p className="empty-note">No failed deliveries.</p>
              ) : (
                <div className="health-scans">
                  {health.notifications.failures.map((failure) => (
                    <div className="health-scan-row" key={failure.id}>
                      <span className="status-pill suspended">failed</span>
                      <span>{failure.channel}</span>
                      <span>{failure.recipient}</span>
                      <span className="nowrap">{formatDate(failure.createdAt)}</span>
                      <span className="admin-control-message error">{failure.error ?? "Delivery failed"}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="panel">
              <h2>Environment</h2>
              <ul className="app-list">
                <li>
                  <span>Demo mode</span>
                  <span>{health.environment.demoMode ? "on" : "off"}</span>
                </li>
                <li>
                  <span>Custom map style</span>
                  <span>{health.environment.mapStyle ? "configured" : "default tiles"}</span>
                </li>
                <li>
                  <span>Email sender</span>
                  <span>{health.environment.emailFrom ?? "Resend default"}</span>
                </li>
                <li>
                  <span>Watch areas</span>
                  <span>{health.counts.areas}</span>
                </li>
                <li>
                  <span>Organisations</span>
                  <span>{health.counts.organisations}</span>
                </li>
              </ul>
            </div>

            <div className="panel">
              <h2>Not wired yet</h2>
              <p className="panel-sub">
                SMS and WhatsApp currently use the log driver and record every attempt; email goes through
                Resend when a key is set. Webhook endpoints and the notification-rules builder arrive with
                the settings phase. {health.counts.ingestKeys} active ingest key(s).
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
