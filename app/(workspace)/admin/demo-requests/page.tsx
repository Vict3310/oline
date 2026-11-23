import type { Metadata } from "next";
import { DemoKanban } from "@/components/admin/demo-kanban";
import { loadDemoRequests } from "@/lib/admin/load";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Demo requests",
  robots: { index: false, follow: false },
};

export default async function AdminDemoRequestsPage() {
  await requireStaff("/admin/demo-requests");
  const requests = await loadDemoRequests();

  return (
    <div className="workspace-main">
      <div className="container">
        <div className="workspace-head">
          <div>
            <span className="eyebrow">Staff / Pipeline</span>
            <h1 className="display">Demo requests</h1>
          </div>
          <span className="status-pill staff">{requests.length} in the board</span>
        </div>

        <p className="panel-sub" style={{ maxWidth: 700, marginBottom: 22 }}>
          Move a request through the pipeline and keep a note of what was discussed. Notes save with the
          stage change and are only visible to staff.
        </p>

        {requests.length === 0 ? (
          <p className="empty-note">No demo requests yet. Public submissions land here automatically.</p>
        ) : (
          <DemoKanban rows={requests} />
        )}
      </div>
    </div>
  );
}
