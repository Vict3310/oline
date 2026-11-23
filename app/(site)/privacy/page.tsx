import type { Metadata } from "next";
import { SITE } from "@/lib/content";

export const metadata: Metadata = {
  title: "Privacy",
  description:
    "How Oline Industries handles personal data submitted through this website, with reference to the Nigeria Data Protection Act 2023.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <div className="page">
      <section className="page-hero paper">
        <div className="container">
          <p className="eyebrow">Legal / Privacy</p>
          <h1 className="display">Privacy notice.</h1>
          <p className="lede">
            How we handle the information you give us through this website, and the imagery we hold
            for customers.
          </p>
        </div>
      </section>

      <section className="page-section paper" style={{ paddingTop: 0 }}>
        <div className="container">
          <p className="legal-note">
            <strong>Placeholder.</strong> This notice is a working draft for the pilot stage and is
            marked for review by Nigerian counsel before commercial launch, with reference to the
            Nigeria Data Protection Act 2023 and NDPC guidance.
          </p>

          <div className="prose">
            <h2>Who we are</h2>
            <p>
              Oline Industries (&ldquo;Oline&rdquo;, &ldquo;we&rdquo;) operates this website and the
              customer application. For questions about this notice, contact{" "}
              <a href={`mailto:${SITE.email}`}>{SITE.email}</a>.
            </p>

            <h2>What we collect on this website</h2>
            <ul>
              <li>Demo requests: name, organisation, role, work email, phone number, area of interest, approximate kilometres and your message.</li>
              <li>Waitlist signups: email, name, organisation and stated interest.</li>
              <li>Technical data needed to serve and secure the site, including IP address used for rate limiting and abuse prevention.</li>
            </ul>

            <h2>Why we process it</h2>
            <p>
              To respond to your request, to scope a pilot or demonstration, to keep the service
              secure, and to meet our legal and contractual obligations. We do not sell personal
              data and we do not run advertising trackers on this site.
            </p>

            <h2>Customer data in the application</h2>
            <p>
              Watch areas, alert records, field notes and uploaded photographs belong to the
              customer organisation. Access is scoped per organisation, reviewed by role and logged.
              Imagery and reports are served through short-lived signed links rather than public URLs.
            </p>

            <h2>Retention</h2>
            <p>
              Lead records are kept for as long as needed to handle the request and any resulting
              commercial relationship. Customer records are retained for the term of the agreement and
              for any period required by law, then deleted or anonymised.
            </p>

            <h2>Your rights</h2>
            <p>
              Under the Nigeria Data Protection Act 2023 you may request access to, correction of, or
              deletion of your personal data, and you may object to certain processing. Write to{" "}
              <a href={`mailto:${SITE.email}`}>{SITE.email}</a> and we will respond within the period
              required by law.
            </p>

            <h2>Sharing</h2>
            <p>
              We use service providers for hosting, database, email delivery and payment processing.
              They process data on our instructions. We disclose data to authorities only where
              legally required, and we will tell customers unless prohibited from doing so.
            </p>

            <h2>Changes</h2>
            <p>
              We will update this notice as the product leaves pilot, and post the revised version on
              this page with a new effective date.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
