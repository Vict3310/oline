import Link from "next/link";
import { DemoForm } from "@/components/forms/demo-form";
import { LocalClock } from "@/components/local-clock";
import { FOOTER_LINKS, SITE } from "@/lib/content";

export function SiteFooter() {
  return (
    <footer className="footer dark" id="contact">
      <div className="container footer-main">
        <div>
          <p className="eyebrow" style={{ margin: 0 }}>
            05 / Contact
          </p>
          <h2 className="display">See your corridor from space.</h2>
          <a className="footer-email" href={`mailto:${SITE.email}`}>
            {SITE.email}
          </a>
          <p className="form-note" style={{ textTransform: "none", letterSpacing: "0.02em", fontSize: 12 }}>
            {SITE.locations} · Working across the Niger Delta
          </p>
        </div>
        <DemoForm variant="footer" />
      </div>

      <div className="container footer-meta">
        <div className="socials">
          {FOOTER_LINKS.map((link) => (
            <Link key={link.href} href={link.href}>
              {link.label}
            </Link>
          ))}
        </div>
        <div>
          Lagos / <LocalClock />
        </div>
      </div>

      <div className="container">
        <div className="footer-word display">
          OLINE
          <span className="slash">/</span>
          INDUSTRIES
        </div>
        <p className="form-note" style={{ paddingBottom: 40 }}>
          © {new Date().getFullYear()} Oline Industries. Unverified alerts are AI flags, not confirmed incidents.
        </p>
      </div>
    </footer>
  );
}
