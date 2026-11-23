import type { Metadata } from "next";
import { ReportGenerator } from "@/components/reports/report-generator";
import { canManageOrganisation } from "@/lib/auth/roles";
import { requireWorkspace } from "@/lib/auth/session";
import { loadReports } from "@/lib/reports/load";
import { createServerSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Reports",
  robots: { index: false, follow: false },
};

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function formatDate(value: string): string {
  return new Date(`${value}T00:00:00Z`).toLocaleDateString("en-NG", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatSize(bytes: number | null): string {
  if (bytes === null) return "—";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default async function ReportsPage() {
  const { profile, organisation } = await requireWorkspace("/app/reports");
  const supabase = await createServerSupabase();
  const reports = supabase ? await loadReports(supabase, organisation.id) : [];
  const canManage = canManageOrganisation(profile.role);

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const defaultTo = isoDate(new Date(today.getTime() - 86_400_000));
  const defaultFrom = isoDate(new Date(today.getTime() - 7 * 86_400_000));

  return (
    <div className="workspace-main">
      <div className="container">
        <div className="workspace-head">
          <div>
            <span className="eyebrow">Workspace / Reports</span>
            <h1 className="display">Weekly reports</h1>
          </div>
          <span className="status-pill staff">{reports.length} saved</span>
        </div>

        {canManage ? (
          <div className="panel" style={{ marginBottom: 26 }}>
            <h2>Generate a report</h2>
            <p className="panel-sub">
              A PDF with the period's released alerts, confirmation rate, top hotspots, a map
              placeholder and the alert register. Reports are stored privately and downloaded through
              a signed link.
            </p>
            <ReportGenerator defaultFrom={defaultFrom} defaultTo={defaultTo} />
          </div>
        ) : (
          <p className="panel-sub" style={{ marginBottom: 26 }}>
            An organisation admin can generate a report for any period. Weekly reports are generated
            automatically.
          </p>
        )}

        {reports.length === 0 ? (
          <div className="panel">
            <h2>No reports yet</h2>
            <p className="panel-sub">
              Every Monday at 06:00 UTC a report covering the previous seven days is generated for each
              active organisation and emailed to its admins.
            </p>
            {!canManage ? <p className="empty-note">Ask your organisation admin to generate one now.</p> : null}
          </div>
        ) : (
          <div className="alert-table-wrap">
            <table className="alert-table">
              <thead>
                <tr>
                  <th scope="col">Period</th>
                  <th scope="col">Generated</th>
                  <th scope="col">Size</th>
                  <th scope="col">PDF</th>
                </tr>
              </thead>
              <tbody>
                {reports.map((report) => (
                  <tr key={report.id}>
                    <td className="nowrap">
                      {formatDate(report.periodStart)} – {formatDate(report.periodEnd)}
                    </td>
                    <td className="nowrap">
                      {new Date(report.generatedAt).toLocaleString("en-NG", {
                        dateStyle: "medium",
                        timeStyle: "short",
                        timeZone: "UTC",
                      })}
                    </td>
                    <td className="nowrap">{formatSize(report.sizeBytes)}</td>
                    <td>
                      {report.downloadUrl ? (
                        <a
                          className="link"
                          href={report.downloadUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Download
                        </a>
                      ) : (
                        <span className="empty-note">Sign-in required</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="empty-note" style={{ marginTop: 22 }}>
          Reports contain unverified AI flags alongside verified outcomes; each alert in the register is
          labelled with its status.
        </p>
      </div>
    </div>
  );
}
