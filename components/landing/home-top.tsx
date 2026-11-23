import Link from "next/link";
import { HOW_IT_WORKS, THREATS, USE_CASES } from "@/lib/content";

export function HomeHero() {
  return (
    <section className="hero section">
      <div className="hero-media">
        <img
          src="/media/hero-delta.webp"
          alt="Niger Delta creeks and mangrove forest seen from orbit at dusk"
          fetchPriority="high"
        />
      </div>

      <div className="hero-topcopy">
        <div className="line-mask">
          <span>
            AI that reads satellite images to stop oil theft and spot threats before they strike.
          </span>
        </div>
        <a className="hero-link" href="#how-it-works">
          See how it works
        </a>
      </div>

      <div className="hero-markers">
        <span>Niger Delta, NG</span>
        <span>4.8156° N</span>
        <span className="cross" aria-hidden="true" />
      </div>

      <div className="hero-word display line-mask">
        <span>
          OLINE
          <span className="slash">/</span>
          INDUSTRIES
        </span>
      </div>
      <div className="hero-spacer" />
    </section>
  );
}

export function HomeIntro() {
  return (
    <section className="intro paper" id="studio">
      <div className="container grid12">
        <div className="intro-meta eyebrow">
          <span>01 / Mission</span>
          <span>© 2026</span>
        </div>
        <h1 className="intro-title display">
          <div className="line-mask">
            <span>We watch the Delta</span>
          </div>
          <div className="line-mask">
            <span>from orbit, where theft</span>
          </div>
          <div className="line-mask">
            <span>and spills show up</span>
          </div>
          <div className="line-mask">
            <span>before they spread.</span>
          </div>
        </h1>
      </div>

      <div className="container grid12 intro-lower">
        <div className="intro-portrait">
          <img src="/media/corridor.webp" alt="A pipeline corridor cut through Delta mangrove forest" loading="lazy" />
        </div>
        <div className="keywords">
          Satellites
          <br />
          Models
          <br />
          Alerts
          <br />
          Field crews
        </div>
        <div className="intro-copy">
          <p>
            Oline pairs commercial and public satellite imagery with models trained on the Niger
            Delta, then puts an analyst in front of every flag.
          </p>
          <p>
            You get earlier warning on a map your field team can act on — not another dashboard of
            unverified dots.
          </p>
        </div>
        <div className="stats-mini">
          <div>
            <strong>$6.85B</strong>
            <span>Lost to crude theft, Jan–Aug 2025</span>
            <em>Niger Delta Roundtable via AllAfrica, Mar 2026</em>
          </div>
          <div>
            <strong>580+</strong>
            <span>Navy anti-theft operations, Q1 2026</span>
            <em>ThisDay, Jul 2026</em>
          </div>
          <div>
            <strong>$450M</strong>
            <span>Lost to illegal fishing each year</span>
            <em>Industry estimates, 2025</em>
          </div>
        </div>
      </div>
    </section>
  );
}

export function HomeTicker() {
  const items = [...THREATS, ...THREATS];
  return (
    <div className="ticker" aria-hidden="true">
      <div className="ticker-track">
        {items.map((item, index) => (
          <span key={`${item}-${index}`}>{item}</span>
        ))}
      </div>
    </div>
  );
}

export function HomeUseCases() {
  return (
    <section className="projects paper" id="use-cases">
      <div className="container">
        <div className="projects-head">
          <h2 className="display">What we watch</h2>
          <div className="eyebrow">2024—2026</div>
        </div>

        {USE_CASES.map((item) => (
          <article className="project" key={item.title}>
            <div className="project-copy">
              {/* No reveal mask here: the title is long-form copy on desktop and
                  phones, so it must wrap instead of being clipped. */}
              <h3 className="display">{item.title}</h3>
              <p>
                {item.discipline}
                <br />
                {item.detail}
              </p>
            </div>
            <Link
              href={item.href}
              className="project-media hover-media"
              data-label={item.label}
              aria-label={`${item.title} — ${item.discipline}`}
            >
              <img src={item.image} alt={item.alt} loading="lazy" />
            </Link>
            <div className="project-side">{item.index}</div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function HomeHowItWorks() {
  return (
    <section className="capabilities dark" id="how-it-works">
      <div className="container">
        <p className="eyebrow">02 / How it works</p>
        <div className="cap-intro">
          <div className="cap-statement display">
            <span>Collect. Compare.</span>
            <span>Detect and alert.</span>
            <span>Humans verify.</span>
          </div>
        </div>

        {HOW_IT_WORKS.map((step) => (
          <div className="cap-row" key={step.step}>
            <div className="num">{step.step}</div>
            <div className="image">
              <img src={step.image} alt={step.alt} loading="lazy" />
            </div>
            <h3 className="display">{step.title}</h3>
            <p>{step.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
