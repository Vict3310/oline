import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Oil & pipeline monitoring",
  description:
    "Satellite monitoring for pipeline corridors, flow stations and refinery clusters in the Niger Delta: illegal refinery detection, pipeline taps, oil spills and vessel clusters.",
  alternates: { canonical: "/solutions/oil" },
};

const DETECTIONS = [
  {
    num: "01",
    title: "Illegal refineries",
    body: "New clearings, tank clusters and persistent heat signatures inside vegetation that should not change.",
  },
  {
    num: "02",
    title: "Pipeline taps",
    body: "Fresh access tracks, disturbed soil and staining within a corridor, measured against the asset line.",
  },
  {
    num: "03",
    title: "Oil spills",
    body: "Iridescent sheen and dark staining on water and sediment, with the spread area estimated per pass.",
  },
  {
    num: "04",
    title: "Vessel clusters",
    body: "Unusual groupings and loitering near creeks, moorings and loading points outside declared activity.",
  },
  {
    num: "05",
    title: "Night fires",
    body: "Combustion signatures that mark flaring or crude boiling, paired with the daytime visual change.",
  },
];

const FLOW = [
  {
    num: "01",
    title: "Ingest",
    body: "Optical and radar scenes are collected for your corridor on every pass and aligned to a baseline.",
  },
  {
    num: "02",
    title: "Review",
    body: "An Oline analyst inspects the imagery, adjusts the type and severity, and writes the summary.",
  },
  {
    num: "03",
    title: "Release",
    body: "Released alerts reach your map, email, SMS, WhatsApp or webhook — never before a human signs off.",
  },
  {
    num: "04",
    title: "Verify",
    body: "Your field team confirms, dismisses or resolves on a phone, with a note, photo and GPS point.",
  },
];

export default function OilPage() {
  return (
    <div className="page">
      <section className="page-hero paper">
        <div className="container">
          <p className="eyebrow">Solutions / Oil &amp; pipeline</p>
          <h1 className="display">See theft before it reaches the terminal.</h1>
          <p className="lede">
            Illegal refineries, pipeline taps and spills appear in satellite imagery days before
            they appear in a loss report. Oline turns that change into a verified alert your team
            can act on.
          </p>
          <div className="page-hero-ctas">
            <Link href="/demo" className="btn btn-primary">
              Request a demo ↗
            </Link>
            <Link href="/responsible-use" className="btn">
              Responsible use
            </Link>
          </div>
        </div>
      </section>

      <section className="page-section paper" data-reveal>
        <div className="container col-2">
          <div>
            <p className="eyebrow" style={{ marginBottom: 28 }}>
              01 / What we detect
            </p>
            <h2 className="display" style={{ fontSize: "clamp(36px,4.6vw,72px)", marginBottom: 30 }}>
              Five signals across one corridor.
            </h2>
            <div className="lede">
              <p>
                Every alert carries its confidence, the distance to the nearest asset, the date
                pair used for comparison and the imagery itself.
              </p>
              <p>
                Corridors are buffered from the pipeline centreline, so a tap is reported in metres
                from your asset — not as a dot on a map somebody else has to interpret.
              </p>
            </div>
          </div>
          <div>
            <div className="page-media">
              <img src="/media/corridor.webp" alt="Pipeline corridor cut through mangrove forest" />
            </div>
            <p className="media-caption">Illustrative corridor view — synthetic imagery, not a field location.</p>
          </div>
        </div>
      </section>

      <section className="page-section paper">
        <div className="container">
          <div className="feature-list">
            {DETECTIONS.map((item) => (
              <div className="feature" key={item.title}>
                <span className="num">{item.num}</span>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section dark">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="eyebrow" style={{ marginBottom: 24 }}>
                02 / The path of a flag
              </p>
              <h2 className="display">A model finds it. A person releases it.</h2>
            </div>
            <Link href="/responsible-use" className="btn btn-on-dark">
              How we govern this
            </Link>
          </div>
          <div className="feature-list">
            {FLOW.map((item) => (
              <div className="feature" key={item.title}>
                <span className="num">{item.num}</span>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section paper">
        <div className="container col-2">
          <div className="page-media tall">
            <img src="/media/refinery-night.jpg" alt="Illegal refinery site at night from orbit" />
          </div>
          <div>
            <p className="eyebrow" style={{ marginBottom: 24 }}>
              03 / Coverage
            </p>
            <h2 className="display" style={{ fontSize: "clamp(34px,4.4vw,68px)", marginBottom: 28 }}>
              Priced by kilometres, not by seats.
            </h2>
            <div className="lede">
              <p>
                Define a corridor, a zone or a facility. We compute its length and area, agree a scan
                frequency, and keep you inside your km quota as the coverage grows.
              </p>
              <p>
                Pilots start at 200 km for 90 days. Larger operators can move to twice-weekly passes,
                weekly PDF reporting and webhook delivery into existing security operations.
              </p>
            </div>
            <Link href="/demo" className="btn btn-primary" style={{ marginTop: 30 }}>
              Scope my corridor ↗
            </Link>
          </div>
        </div>
      </section>

      <section className="cta-band paper">
        <div className="container">
          <h2 className="display">The next pass is already scheduled.</h2>
          <Link href="/demo" className="btn btn-primary">
            Request a demo ↗
          </Link>
        </div>
      </section>
    </div>
  );
}
