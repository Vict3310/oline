import Link from "next/link";
import { BeforeAfter } from "@/components/landing/before-after";
import { COVERAGE, JOURNAL, PLANS, PROBLEM_STATS } from "@/lib/content";

export function HomePlans() {
  return (
    <section className="engagement paper">
      <div className="container">
        <p className="eyebrow">03 / Coverage</p>
        <h2 className="section-title display">Ways to work together</h2>
        <div className="plans">
          {PLANS.map((plan) => (
            <div className={`plan${plan.dark ? " dark-card" : ""}`} key={plan.name}>
              <small>{plan.index}</small>
              <h3>{plan.name}</h3>
              <div className="price">{plan.price}</div>
              <ul>
                {plan.features.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
              <Link href="/demo">
                <span>Request a scope</span>
                <span>↗</span>
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function HomeStatement() {
  return (
    <section className="testimonial paper">
      <div className="container grid12 quote-grid">
        <div className="quote-photo">
          <img src="/media/coast.jpg" alt="Sediment plumes where a Delta river meets the Atlantic" loading="lazy" />
        </div>
        <blockquote className="quote display">
          “Nigerian-built, naira-priced, and verified by people who know this terrain.”
        </blockquote>
        <div className="quote-author">
          <strong>Oline Industries</strong>
          <br />
          Lagos · Abuja
        </div>
        <div className="quote-metrics">
          <div className="metric">
            <strong data-count="90">90</strong>
            <span>Days of imagery compared for every alert</span>
          </div>
          <div className="metric">
            <strong data-count="100" data-suffix="%">
              100%
            </strong>
            <span>Alerts reviewed by an analyst before release</span>
          </div>
          <div className="metric">
            <strong data-count="1">1</strong>
            <span>Business day to activate a pilot corridor</span>
          </div>
        </div>
      </div>
    </section>
  );
}

export function HomeCoverage() {
  return (
    <section className="archive paper">
      <div className="container">
        <h2 className="display">Coverage / watch areas</h2>
        <div className="archive-list">
          {COVERAGE.map((area) => (
            <div className="archive-row" key={area.name} data-preview={area.image}>
              <span>{area.year}</span>
              <span>{area.name}</span>
              <span>{area.meta}</span>
              <div className="archive-thumb">
                <img src={area.image} alt={area.alt} loading="lazy" />
              </div>
            </div>
          ))}
        </div>
        <p className="form-note" style={{ color: "#8b8b8b" }}>
          Illustrative coverage from the demonstration environment. Live corridors are private to
          each organisation.
        </p>
      </div>
    </section>
  );
}

export function HomeComparison() {
  return (
    <section className="cinematic section" id="proof">
      <div className="cinematic-bg">
        <img src="/media/delta-after.jpg" alt="Wetland clearing and staining seen from orbit" loading="lazy" />
      </div>
      <div className="cinematic-inner">
        <h2 className="display">See what the pass reveals.</h2>
        <BeforeAfter
          before={{ src: "/media/delta-before.jpg", alt: "The same creek before the clearing appeared" }}
          after={{ src: "/media/delta-after.jpg", alt: "The same creek after a stained clearing appeared" }}
        />
        <p className="ba-caption">
          Drag to compare. Illustrative example built from synthetic imagery — not a real field
          location, and never presented as a confirmed incident.
        </p>
        <Link href="/demo" className="cinematic-cta">
          Request a demo ↗
        </Link>
      </div>
    </section>
  );
}

export function HomeProblemStats() {
  return (
    <section className="big-stats paper">
      <div className="container stats-grid">
        {PROBLEM_STATS.map((stat) => (
          <div className="stat" key={stat.headline}>
            <strong data-count={stat.count} data-prefix={stat.prefix} data-suffix={stat.suffix}>
              {`${stat.prefix}${stat.count}${stat.suffix}`}
            </strong>
            <p>{stat.headline}</p>
            <p className="source-note">{stat.source}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function HomeJournal() {
  return (
    <section className="journal paper">
      <div className="container">
        <p className="eyebrow" style={{ marginBottom: 60 }}>
          04 / Briefings
        </p>
        <div className="journal-grid">
          {JOURNAL.map((item) => (
            <Link
              href={item.href}
              className="journal-item"
              key={item.title}
              data-label={item.label}
              data-title={item.title}
              aria-label={`${item.category}, ${item.year} — ${item.title}`}
            >
              <div className="journal-img">
                <img src={item.image} alt={item.alt} loading="lazy" />
              </div>
              <div className="journal-meta">
                <span>{item.category}</span>
                <span>{item.year}</span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
