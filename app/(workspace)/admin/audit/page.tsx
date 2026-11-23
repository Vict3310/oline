import type { Metadata } from "next";
import { AUDIT_LOG_LIMIT } from "@/lib/admin/constants";
import { loadAuditLog } from "@/lib/admin/load";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Audit log",
  robots: { index: false, follow: false },
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("en-NG", { dateStyle: "short", timeStyle: "medium", timeZone: "UTC" });
}

function metadataPreview(metadata: unknown): string {
  if (!metadata) return "—";
  try {
    const text = JSON.stringify(metadata);
    return text.length > 120 ? `${text.slice(0, 117)}…` : text;
  } catch {
    return "—";
  }
}

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string; entity?: string }>;
}) {
  await requireStaff("/admin/audit");
  const params = await searchParams;
  const rows = await loadAuditLog({ action: params.action, entity: params.entity }, AUDIT_LOG_LIMIT);

  return (
    <div className="workspace-main">
      <div className="container">
        <div className="workspace-head">
          <div>
            <span className="eyebrow">Staff / Audit</span>
            <h1 className="display">Audit log</h1>
          </div>
          <span className="status-pill staff">{rows.length} entries</span>
        </div>

        <form className="audit-filters" method="get">
          <label>
            <span>Action contains</span>
            <input name="action" defaultValue={params.action ?? ""} placeholder="alert.released" />
          </label>
          <label>
            <span>Entity contains</span>
            <input name="entity" defaultValue={params.entity ?? ""} placeholder="alert" />
          </label>
          <button type="submit" className="btn btn-ghost">
            Filter
          </button>
          <a href="/admin/audit" className="link">
            Reset
          </a>
        </form>

        <div className="alert-table-wrap">
          <table className="alert-table admin-table">
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Actor</th>
                <th scope="col">Action</th>
                <th scope="col">Entity</th>
                <th scope="col">Organisation</th>
                <th scope="col">Details</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="nowrap">{formatDate(row.createdAt)}</td>
                  <td>{row.actor ?? "System"}</td>
                  <td className="nowrap">{row.action}</td>
                  <td className="nowrap">{row.entityId ? `${row.entity} · ${row.entityId.slice(0, 8)}` : row.entity}</td>
                  <td>{row.organisation ?? "—"}</td>
                  <td className="admin-metadata">{metadataPreview(row.metadata)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {rows.length === 0 ? (
          <p className="empty-note">No audit entries match those filters.</p>
        ) : (
          <p className="empty-note" style={{ marginTop: 18 }}>
            Showing the newest {rows.length} entries. The log is append-only; entries are never edited.
          </p>
        )}
      </div>
    </div>
  );
}
