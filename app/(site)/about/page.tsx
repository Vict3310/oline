import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/lib/content";

export const metadata: Metadata = {
  title: "About",
  description:
    "Oline Industries is a Nigerian satellite intelligence company building oil theft and threat detection for the Niger Delta. Lagos and Abuja.",
  alternates: { canonical: "/about" },
};

const PRINCIPLES = [
  {
    num: "01",
    title: "Local by default",
    body: "Models, review and field support sit in Nigeria, close to the creeks and the people who work them.",
  },
  {
    num: "02",
    title: "Priced in naira",
    body: "Budgets are planned in naira, by monitored kilometres, without a dollar surprise at renewal.",
  },
  {
    num: "03",
    title: "Verification, not theatre",
    body: "We would rather send fewer, reviewed alerts than a live feed nobody trusts.",
  },
  {
    num: "04",
    title: "Built to be audited",
    body: "Every release, status change and export is recorded, because intelligence without a trail is a liability.",
  },
];

export default function AboutPage() {
  return (
    <div className="page">
      <section className="page-hero paper">
        <div className="container">
          <p className="eyebrow">About / Oline Industries</p>
          <h1 className="display">Built in the Delta, for the Delta.</h1>
          <p className="lede">
            Oline is a Nigerian satellite intelligence company. We read imagery of the Niger Delta,
            find the change that matters, and put it in front of people who can act on it.
          </p>
        </div>
      </section>

      <section className="page-section paper" style={{ paddingTop: 0 }}>
        <div className="container col-2">
          <div className="page-media">
            <img src="/media/coast.jpg" alt="Delta coastline from orbit, sediment meeting the Atlantic" />
          </div>
          <div>
            <p className="eyebrow" style={{ marginBottom: 24 }}>
              01 / Why we exist
            </p>
            <h2 className="display" style={{ fontSize: "clamp(34px,4.4vw,64px)", marginBottom: 28 }}>
              The loss is visible from space. Acting on it is the hard part.
            </h2>
            <div className="lede">
              <p>
                A new clearing in the mangrove, a fresh track to a pipeline, a sheen spreading from a
                creek — each is a small change in a very large landscape. Seen early, it is a
                maintenance ticket. Seen late, it is a spill, a shutdown or a fire.
              </p>
              <p>
                The Delta is mapped by algorithms built somewhere else, trained on landscapes that
                look nothing like it. Oline trains on this terrain: the creeks, the flare light, the
                tide, the way a clearing appears at the edge of a forest.
              </p>
              <p>
                We are deliberately small and deliberately local. Analysts who review alerts know
                what they are looking at, and field teams work in the same time zone as the people
                asking the questions.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="page-section paper">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="eyebrow" style={{ marginBottom: 24 }}>
                02 / Principles
              </p>
              <h2 className="display">How we work.</h2>
            </div>
          </div>
          <div className="feature-list">
            {PRINCIPLES.map((item) => (
              <div className="feature" key={item.title}>
                <span className="num">{item.num}</span>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section paper" style={{ paddingTop: 0 }}>
        <div className="container">
          <p className="eyebrow" style={{ marginBottom: 24 }}>
            03 / Contact
          </p>
          <h2 className="display" style={{ fontSize: "clamp(36px,5vw,80px)", marginBottom: 40 }}>
            Talk to a person.
          </h2>
          <div className="contact-block">
            <div>
              Email
              <br />
              <a href={`mailto:${SITE.email}`} style={{ borderBottom: "1px solid currentColor" }}>
                {SITE.email}
              </a>
            </div>
            <div>
              Offices
              <br />
              Lagos · Abuja
            </div>
            <div>
              New business
              <br />
              <Link href="/demo" style={{ borderBottom: "1px solid currentColor" }}>
                Request a demo
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
