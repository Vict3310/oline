import type { Metadata } from "next";
import { DemoForm } from "@/components/forms/demo-form";
import { SITE } from "@/lib/content";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Request a demo",
  description:
    "Request an Oline Industries demo. Tell us the corridor or zone you need watched and we will reply with imagery options, scope and naira pricing.",
  alternates: { canonical: "/demo" },
};

const NEXT_STEPS = [
  {
    num: "01",
    title: "We reply",
    body: "Within one business day, from a person who will run your demo — not a form robot.",
  },
  {
    num: "02",
    title: "We scope",
    body: "A short call on the corridor, the assets and what earlier warning would change for you.",
  },
  {
    num: "03",
    title: "We show the imagery",
    body: "A walkthrough of a matching area, the review queue and what a released alert looks like.",
  },
  {
    num: "04",
    title: "You pilot",
    body: "A defined corridor, agreed frequency and field users, priced in naira.",
  },
];

export default function DemoPage() {
  return (
    <div className="page">
      <section className="page-hero paper">
        <div className="container">
          <p className="eyebrow">Demo / Request</p>
          <h1 className="display">See your corridor from space.</h1>
          <p className="lede">
            Tell us what you need watched. We will come back with a defined area, a scan cadence, the
            review process and a written scope.
          </p>
        </div>
      </section>

      <section className="page-section paper" style={{ paddingTop: 0 }}>
        <div className="container col-2">
          <div>
            <p className="eyebrow" style={{ marginBottom: 24 }}>
              What happens next
            </p>
            <div className="feature-list">
              {NEXT_STEPS.map((step) => (
                <div className="feature" key={step.title} style={{ gridTemplateColumns: "48px 1fr" }}>
                  <span className="num">{step.num}</span>
                  <div>
                    <h3>{step.title}</h3>
                    <p style={{ marginTop: 10 }}>{step.body}</p>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ marginTop: 44 }}>
              <p className="eyebrow" style={{ marginBottom: 16 }}>
                Prefer email?
              </p>
              <p className="lede" style={{ margin: 0 }}>
                <a href={`mailto:${SITE.email}`} style={{ borderBottom: "1px solid currentColor" }}>
                  {SITE.email}
                </a>
                <br />
                {SITE.locations}
              </p>
            </div>

            <p className="notice" style={{ marginTop: 32 }}>
              No imagery of your assets is collected before a pilot agreement. Demo environments use
              synthetic, illustrative imagery clearly labelled as such.
            </p>
          </div>

          <DemoForm variant="page" />
        </div>
      </section>

      <section className="cta-band paper">
        <div className="container">
          <h2 className="display">Not ready for a demo?</h2>
          <div className="page-hero-ctas" style={{ marginTop: 0 }}>
            <Link href="/solutions/oil" className="btn btn-primary">
              Read the oil brief ↗
            </Link>
            <Link href="/responsible-use" className="btn">
              Responsible use
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
