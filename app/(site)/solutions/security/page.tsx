import type { Metadata } from "next";
import Link from "next/link";
import { WaitlistForm } from "@/components/forms/waitlist-form";

export const metadata: Metadata = {
  title: "National security",
  description:
    "Oline's security monitoring programme: forest clearing, night fires, illegal mining and movement indicators. In pilot — join the waitlist.",
  alternates: { canonical: "/solutions/security" },
};

const CAPABILITIES = [
  {
    title: "Forest clearing",
    body: "New roads, camps and canopy loss inside protected or monitored forest, tracked pass by pass.",
    status: "In pilot",
  },
  {
    title: "Night fires",
    body: "Combustion signatures after dark, clustered by location and persistence rather than a single hot pixel.",
    status: "In pilot",
  },
  {
    title: "Illegal mining",
    body: "Pit expansion, tailings and access roads near known mineral belts and waterways.",
    status: "Planned",
  },
  {
    title: "Movement indicators",
    body: "Repeated activity at crossings, airstrips and creeks, always tied to a defined area of interest.",
    status: "Planned",
  },
];

export default function SecurityPage() {
  return (
    <div className="page">
      <section className="page-hero paper">
        <div className="container">
          <p className="eyebrow">Solutions / Security</p>
          <h1 className="display">Eyes on the places the map forgets.</h1>
          <p className="lede">
            The same pipeline that finds an illegal refinery can find a new clearing, a night fire or
            an access road that should not exist. The security programme is in pilot with a small
            group of partners.
          </p>
          <div className="page-hero-ctas">
            <a href="#waitlist" className="btn btn-primary">
              Join the waitlist ↗
            </a>
            <Link href="/responsible-use" className="btn">
              Read responsible use
            </Link>
          </div>
          <p className="notice" style={{ marginTop: 40 }}>
            <strong>Coming soon.</strong> Security monitoring is not generally available. We are
            taking a limited number of partners for a supervised pilot, with the same human-review
            gate as the oil programme.
          </p>
        </div>
      </section>

      <section className="page-section paper">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="eyebrow" style={{ marginBottom: 24 }}>
                01 / Programme
              </p>
              <h2 className="display">What the pilot covers.</h2>
            </div>
          </div>
          <div className="card-grid">
            {CAPABILITIES.map((item) => (
              <div className="card" key={item.title}>
                <span className={`pill ${item.status === "Planned" ? "soon" : "now"}`}>{item.status}</span>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section paper" id="waitlist" style={{ paddingTop: 0 }}>
        <div className="container col-2">
          <div>
            <p className="eyebrow" style={{ marginBottom: 24 }}>
              02 / Waitlist
            </p>
            <h2 className="display" style={{ fontSize: "clamp(36px,4.6vw,72px)", marginBottom: 28 }}>
              Tell us the area, not the operation.
            </h2>
            <div className="lede">
              <p>
                We ask for the kind of environment you are responsible for and what change you need
                to see earlier. We do not ask for operational detail at this stage.
              </p>
              <p>
                Pilot partners get a defined area of interest, a shared review rhythm and a written
                record of every alert and every decision about it.
              </p>
            </div>
            <p className="notice" style={{ marginTop: 30 }}>
              Oline does not provide targeting, tracking of individuals, or surveillance of people.
              Read the <Link href="/responsible-use" style={{ borderBottom: "1px solid currentColor" }}>responsible use policy</Link>.
            </p>
          </div>
          <div className="form-card">
            <h2>Join the security waitlist.</h2>
            <p className="form-intro">
              We will write when the next pilot intake opens. No marketing sequences, no resale.
            </p>
            <WaitlistForm />
          </div>
        </div>
      </section>

      <section className="cta-band paper">
        <div className="container">
          <h2 className="display">Start with the corridor you already watch.</h2>
          <Link href="/solutions/oil" className="btn btn-primary">
            See oil monitoring ↗
          </Link>
        </div>
      </section>
    </div>
  );
}
