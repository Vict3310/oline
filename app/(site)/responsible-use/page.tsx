import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Responsible use",
  description:
    "How Oline Industries governs satellite intelligence: human verification, limits on use, data minimisation and auditability.",
  alternates: { canonical: "/responsible-use" },
};

export default function ResponsibleUsePage() {
  return (
    <div className="page">
      <section className="page-hero paper">
        <div className="container">
          <p className="eyebrow">Policy / Responsible use</p>
          <h1 className="display">Earlier warning, with limits.</h1>
          <p className="lede">
            Satellite imagery is powerful and easy to misuse. These are the rules we build into the
            product, not a statement we keep beside it.
          </p>
        </div>
      </section>

      <section className="page-section paper" style={{ paddingTop: 0 }}>
        <div className="container col-2">
          <div className="prose">
            <h2>1. A flag is not an incident</h2>
            <p>
              Every alert is labelled an AI flag until a person verifies it. No screen, email, SMS or
              report may present an unverified detection as a confirmed incident, and confidence is
              always shown next to the claim.
            </p>

            <h2>2. A person releases every alert</h2>
            <p>
              Models surface change; an Oline analyst reviews the imagery, adjusts type and severity,
              writes the summary, and releases the alert. Rejected detections stay rejected, and the
              decision is recorded.
            </p>

            <h2>3. We do not watch people</h2>
            <p>
              Oline monitors defined assets and environments: corridors, facilities, zones, forest
              and water. We do not track individuals, identify faces, monitor gatherings or provide
              targeting support. Customers may not ask for it, and no feature supports it.
            </p>

            <h2>4. Minimum data, controlled access</h2>
            <p>
              Your watch areas and alerts are isolated per organisation with row-level rules in the
              database. Imagery and reports are served through short-lived signed links. Staff access
              is role-gated and logged, including when an Oline staff member views an organisation
              read-only.
            </p>

            <h2>5. Traceable decisions</h2>
            <p>
              Every status change, note, assignment, export, invite and key creation is written to an
              audit log with the actor, time and previous state. A confirmed alert can be traced back
              to the image pair that produced it.
            </p>

            <h2>6. Lawful imagery and lawful use</h2>
            <p>
              We source imagery through licensed providers and public programmes, and we expect
              customers to use alerts within the law and within their own mandate. We will decline
              work that requires surveillance of people or that is intended to conceal an incident
              rather than respond to one.
            </p>

            <h2>7. Reporting a concern</h2>
            <p>
              If you believe an alert, delivery or use of the platform is unsafe, write to{" "}
              <a href="mailto:hello@olineindustries.ng">hello@olineindustries.ng</a>. Concerns about
              a specific alert are reviewed by the analyst team and, where needed, by the Oline staff
              who own the review queue.
            </p>

            <p style={{ marginTop: 40 }}>
              <Link href="/demo" className="btn btn-primary">
                Talk to us about a deployment ↗
              </Link>
            </p>
          </div>

          <div>
            <div className="page-media">
              <img src="/media/slick.jpg" alt="Oil slick spreading across dark water, seen from orbit" />
            </div>
            <p className="media-caption">Illustrative imagery. No customer asset is shown on this site.</p>
            <div className="notice" style={{ marginTop: 32 }}>
              This page is product policy, not legal advice. It will be reviewed with counsel before
              commercial launch, alongside the privacy notice.
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
