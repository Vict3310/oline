import type { Metadata } from "next";
import { OrganisationControls } from "@/components/admin/organisation-controls";
import { ORG_TYPE_LABELS } from "@/lib/admin/constants";
import { loadAdminOrganisations } from "@/lib/admin/load";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Organisations",
  robots: { index: false, follow: false },
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-NG", { dateStyle: "medium", timeZone: "UTC" });
}

export default async function AdminOrganisationsPage() {
  await requireStaff("/admin/organisations");
  const organisations = await loadAdminOrganisations();

  return (
    <div className="workspace-main">
      <div className="container">
        <div className="workspace-head">
          <div>
            <span className="eyebrow">Staff / Organisations</span>
            <h1 className="display">Organisations</h1>
          </div>
          <span className="status-pill staff">{organisations.length} total</span>
        </div>

        <p className="panel-sub" style={{ maxWidth: 720, marginBottom: 22 }}>
          Approve a pending customer, suspend one that must lose access, or adjust plan and km quota. Every
          change is written to the audit log with the previous values.
        </p>

        <div className="alert-table-wrap">
          <table className="alert-table admin-table">
            <thead>
              <tr>
                <th scope="col">Organisation</th>
                <th scope="col">Status</th>
                <th scope="col">Members</th>
                <th scope="col">Areas</th>
                <th scope="col">Coverage</th>
                <th scope="col">Alerts · 7d</th>
                <th scope="col">Created</th>
                <th scope="col">Plan · quota (km) · status</th>
              </tr>
            </thead>
            <tbody>
              {organisations.map((org) => (
                <tr key={org.id}>
                  <td>
                    <strong>{org.name}</strong>
                    <span className="admin-row-sub">{ORG_TYPE_LABELS[org.type] ?? org.type}</span>
                  </td>
                  <td>
                    <span className={`status-pill ${org.status}`}>{org.status}</span>
                  </td>
                  <td>{org.members}</td>
                  <td>{org.activeAreas}</td>
                  <td className="nowrap">
                    {org.coveredKm.toFixed(1)} / {org.quotaKm.toFixed(0)} km
                  </td>
                  <td>{org.alerts7d}</td>
                  <td className="nowrap">{formatDate(org.createdAt)}</td>
                  <td>
                    <OrganisationControls
                      id={org.id}
                      name={org.name}
                      status={org.status}
                      plan={org.plan}
                      quotaKm={org.quotaKm}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {organisations.length === 0 ? <p className="empty-note">No organisations yet.</p> : null}
      </div>
    </div>
  );
}
