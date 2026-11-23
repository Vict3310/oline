import type { Metadata } from "next";
import { FaqAccordion } from "@/components/landing/faq-accordion";
import { HomeComparison, HomeCoverage, HomeJournal, HomePlans, HomeProblemStats, HomeStatement } from "@/components/landing/home-bottom";
import { HomeHero, HomeHowItWorks, HomeIntro, HomeTicker, HomeUseCases } from "@/components/landing/home-top";

export const metadata: Metadata = {
  title: "Nigeria's eyes in the sky",
  description:
    "Oline Industries reads satellite imagery to detect illegal refineries, pipeline taps and oil spills in the Niger Delta — reviewed by analysts, verified by field teams.",
  alternates: { canonical: "/" },
};

export default function HomePage() {
  return (
    <>
      <HomeHero />
      <HomeIntro />
      <HomeTicker />
      <HomeUseCases />
      <HomeHowItWorks />
      <HomePlans />
      <HomeStatement />
      <HomeCoverage />
      <HomeComparison />
      <HomeProblemStats />
      <HomeJournal />

      <section className="faq paper" id="faq">
        <div className="container">
          <h2 className="display">Common questions</h2>
          <FaqAccordion />
        </div>
      </section>

      <div className="cursor-label" aria-hidden="true">
        View
        <br />
        brief ↗
      </div>
      <div className="archive-preview" aria-hidden="true">
        <img src="/media/corridor.webp" alt="" />
      </div>
    </>
  );
}
