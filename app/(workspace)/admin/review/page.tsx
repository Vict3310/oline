import type { Metadata } from "next";
import { ReviewQueue } from "@/components/admin/review-queue";
import { REVIEW_QUEUE_LIMIT } from "@/lib/admin/constants";
import { loadReviewQueue } from "@/lib/admin/load";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Review queue",
  robots: { index: false, follow: false },
};

export default async function AdminReviewPage() {
  await requireStaff("/admin/review");
  const alerts = await loadReviewQueue(REVIEW_QUEUE_LIMIT);

  return (
    <div className="workspace-main">
      <div className="container">
        <div className="workspace-head">
          <div>
            <span className="eyebrow">Staff / Review</span>
            <h1 className="display">Review queue</h1>
          </div>
          <span className="status-pill staff">{alerts.length} waiting</span>
        </div>

        <p className="panel-sub" style={{ maxWidth: 760, marginBottom: 22 }}>
          Detections are held here until staff release them. Check the imagery, correct the severity, type
          and summary, then release. Rejecting keeps a detection out of the customer app and records the
          reason. Shortcuts: <kbd>J</kbd>/<kbd>K</kbd> move, <kbd>R</kbd> release, <kbd>X</kbd> reject,{" "}
          <kbd>S</kbd> save, <kbd>E</kbd> edit the summary.
        </p>

        <ReviewQueue alerts={alerts} />

        <p className="empty-note" style={{ marginTop: 24 }}>
          Releasing makes the alert visible to its organisation and immediately matches its notification
          rules — email, SMS/WhatsApp (log driver) and webhooks. Every attempt is recorded and failures are
          listed under System health.
        </p>
      </div>
    </div>
  );
}
