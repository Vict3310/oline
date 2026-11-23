"use client";

import { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

export default function SiteAnimations() {
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // The scroll choreography is a desktop enhancement. Initialising its many
    // ScrollTriggers on a phone costs seconds of layout and main-thread time;
    // the mobile stylesheet already presents the content without it.
    const compact = window.matchMedia("(max-width: 900px), (hover: none)").matches;
    if (reduce || compact) return;

    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia();
    let lenis: Lenis | null = null;
    let tick: ((time: number) => void) | null = null;

    if (!window.matchMedia("(hover: none)").matches) {
      lenis = new Lenis({ duration: 1.15, smoothWheel: true, wheelMultiplier: 0.9 });
      lenis.on("scroll", ScrollTrigger.update);
      tick = (time: number) => lenis?.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
    }

    const ctx = gsap.context(() => {
      const hero = document.querySelector(".hero");
      if (hero) {
        gsap
          .timeline({
            defaults: { ease: "power3.out" },
            onComplete: () => {
              // Never leave copy hidden if the tween was throttled in a background tab.
              gsap.set(".hero-topcopy .line-mask span, .hero-link", { clearProps: "all" });
            },
          })
          .from(".hero-topcopy .line-mask span", { yPercent: 110, duration: 1, ease: "power4.out" })
          .from(".hero-link", { y: 15, opacity: 0, duration: 0.7 }, "-=0.55")
          .from(".hero-word", { yPercent: 110, duration: 1.15, ease: "power4.out" }, "-=0.9");

        gsap.to(".hero-media img", { scale: 1, duration: 1.8, ease: "power3.out" });
        gsap.to(".hero-media", {
          yPercent: 20,
          scale: 0.96,
          ease: "none",
          scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true },
        });
        gsap.to(".hero-word", {
          yPercent: 35,
          ease: "none",
          scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true },
        });
      }

      gsap.utils.toArray<HTMLElement>(".intro-title .line-mask span").forEach((line, index) => {
        gsap.from(line, {
          yPercent: 110,
          duration: 1,
          ease: "power4.out",
          delay: index * 0.06,
          scrollTrigger: { trigger: line, start: "top 88%" },
          onComplete: () => gsap.set(line, { clearProps: "all" }),
        });
      });

      if (document.querySelector(".intro-portrait")) {
        gsap.from(".intro-portrait", {
          clipPath: "inset(100% 0 0 0)",
          duration: 1.25,
          ease: "power4.out",
          scrollTrigger: { trigger: ".intro-portrait", start: "top 82%" },
        });
        gsap.to(".intro-portrait img", {
          yPercent: -9,
          ease: "none",
          scrollTrigger: { trigger: ".intro-portrait", start: "top bottom", end: "bottom top", scrub: true },
        });
        gsap.from(".keywords, .intro-copy, .stats-mini", {
          y: 30,
          opacity: 0,
          stagger: 0.12,
          duration: 0.8,
          scrollTrigger: { trigger: ".intro-lower", start: "top 78%" },
        });
      }

      document.querySelectorAll<HTMLElement>("[data-count]").forEach((el) => {
        const target = Number.parseFloat(el.dataset.count ?? "0");
        const prefix = el.dataset.prefix ?? "";
        const suffix = el.dataset.suffix ?? "";
        const decimals = el.dataset.count?.includes(".") ? 1 : 0;

        ScrollTrigger.create({
          trigger: el,
          start: "top 88%",
          once: true,
          onEnter: () => {
            const value = { current: 0 };
            gsap.to(value, {
              current: target,
              duration: 1.6,
              ease: "power3.out",
              onUpdate: () => {
                el.textContent = `${prefix}${value.current.toFixed(decimals)}${suffix}`;
              },
              onComplete: () => {
                el.textContent = `${prefix}${target.toFixed(decimals)}${suffix}`;
              },
            });
          },
        });
      });

      if (document.querySelector(".ticker-track")) {
        gsap.to(".ticker-track", { xPercent: -50, ease: "none", duration: 26, repeat: -1 });
      }

      document.querySelectorAll<HTMLElement>(".project").forEach((project) => {
        const media = project.querySelector<HTMLElement>(".project-media");
        const image = project.querySelector<HTMLElement>(".project-media img");
        const side = project.querySelector<HTMLElement>(".project-side");

        if (media) {
          gsap.fromTo(
            media,
            { scale: 0.84 },
            {
              scale: 1.04,
              ease: "none",
              scrollTrigger: { trigger: project, start: "top bottom", end: "bottom top", scrub: true },
            },
          );
        }
        if (image) {
          gsap.fromTo(
            image,
            { yPercent: -6, scale: 1.08 },
            {
              yPercent: 6,
              scale: 1,
              ease: "none",
              scrollTrigger: { trigger: project, start: "top bottom", end: "bottom top", scrub: true },
            },
          );
        }
        if (side) {
          gsap.from(side, {
            x: 40,
            opacity: 0,
            duration: 0.8,
            scrollTrigger: { trigger: project, start: "top 65%" },
          });
        }
      });

      const capWords = gsap.utils.toArray<HTMLElement>(".cap-statement span");
      if (capWords.length && document.querySelector(".cap-intro")) {
        media.add("(min-width: 901px)", () => {
          const timeline = gsap.timeline({
            scrollTrigger: {
              trigger: ".cap-intro",
              start: "top top",
              end: "+=150%",
              pin: true,
              scrub: true,
            },
          });
          capWords.forEach((word, index) => {
            timeline.to(word, { color: "#ffffff", duration: 1 }, index);
          });
          timeline.to(".cap-statement", { y: -40, duration: 1 }, 0);
        });
      }

      gsap.utils.toArray<HTMLElement>(".cap-row").forEach((row) => {
        gsap.from(row.children, {
          y: 40,
          opacity: 0,
          stagger: 0.08,
          duration: 0.9,
          ease: "power3.out",
          scrollTrigger: { trigger: row, start: "top 84%" },
        });
      });

      if (document.querySelector(".section-title")) {
        gsap.from(".section-title", {
          yPercent: 60,
          opacity: 0,
          duration: 1,
          scrollTrigger: { trigger: ".engagement", start: "top 75%" },
        });
      }
      if (document.querySelector(".plans")) {
        gsap.from(".plan", {
          y: 90,
          opacity: 0,
          stagger: 0.12,
          duration: 1,
          ease: "power3.out",
          scrollTrigger: { trigger: ".plans", start: "top 78%" },
        });
      }
      if (document.querySelector(".testimonial")) {
        gsap.from(".quote-photo", {
          clipPath: "inset(50% 50% 50% 50%)",
          duration: 1.2,
          ease: "power4.out",
          scrollTrigger: { trigger: ".testimonial", start: "top 70%" },
        });
        gsap.from(".quote", {
          y: 60,
          opacity: 0,
          duration: 1.1,
          ease: "power3.out",
          scrollTrigger: { trigger: ".testimonial", start: "top 68%" },
        });
      }
      if (document.querySelector(".archive-list")) {
        gsap.from(".archive-row", {
          y: 30,
          opacity: 0,
          stagger: 0.08,
          duration: 0.7,
          scrollTrigger: { trigger: ".archive-list", start: "top 82%" },
        });
      }

      if (document.querySelector(".cinematic")) {
        gsap.fromTo(
          ".cinematic-bg img",
          { scale: 1.12 },
          {
            scale: 1,
            ease: "none",
            scrollTrigger: { trigger: ".cinematic", start: "top top", end: "bottom top", scrub: true },
          },
        );
        gsap.from(".cinematic h2", {
          y: 60,
          opacity: 0,
          duration: 1,
          scrollTrigger: { trigger: ".cinematic", start: "top 70%" },
        });
        gsap.from(".ba", {
          y: 70,
          opacity: 0,
          duration: 1.1,
          ease: "power3.out",
          scrollTrigger: { trigger: ".ba", start: "top 88%" },
        });
      }

      gsap.utils.toArray<HTMLElement>(".stat").forEach((stat, index) => {
        gsap.from(stat, {
          y: 45,
          opacity: 0,
          duration: 0.8,
          delay: index * 0.05,
          scrollTrigger: { trigger: stat, start: "top 88%" },
        });
      });

      gsap.utils.toArray<HTMLElement>(".journal-item").forEach((item, index) => {
        gsap.from(item, {
          y: index % 2 ? -60 : 60,
          opacity: 0,
          duration: 1,
          scrollTrigger: { trigger: item, start: "top 88%" },
        });
      });

      if (document.querySelector(".footer-main")) {
        gsap.from(".footer-main > *", {
          y: 50,
          opacity: 0,
          stagger: 0.15,
          duration: 1,
          scrollTrigger: { trigger: ".footer", start: "top 78%" },
        });
        gsap.from(".footer-word", {
          yPercent: 60,
          duration: 1.2,
          ease: "power4.out",
          scrollTrigger: { trigger: ".footer", start: "top 45%" },
        });
      }

      gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((el) => {
        gsap.from(el, {
          y: 34,
          opacity: 0,
          duration: 0.9,
          ease: "power3.out",
          scrollTrigger: { trigger: el, start: "top 90%" },
        });
      });

      // Cursor label + archive preview, mouse only.
      const finePointer = window.matchMedia("(hover: hover) and (min-width: 641px)").matches;
      if (finePointer) {
        const cursor = document.querySelector<HTMLElement>(".cursor-label");
        if (cursor) {
          const moveCursorX = gsap.quickTo(cursor, "x", { duration: 0.2, ease: "power2.out" });
          const moveCursorY = gsap.quickTo(cursor, "y", { duration: 0.2, ease: "power2.out" });
          window.addEventListener("mousemove", (event) => {
            moveCursorX(event.clientX);
            moveCursorY(event.clientY);
          });

          document.querySelectorAll<HTMLElement>(".hover-media").forEach((element) => {
            const image = element.querySelector<HTMLElement>("img");
            element.addEventListener("mouseenter", () => gsap.to(cursor, { opacity: 1, scale: 1, duration: 0.25 }));
            element.addEventListener("mouseleave", () => gsap.to(cursor, { opacity: 0, scale: 0.7, duration: 0.25 }));
            if (image) {
              element.addEventListener("mousemove", () =>
                gsap.to(image, { scale: 1.025, duration: 0.4, overwrite: true }),
              );
              element.addEventListener("mouseleave", () =>
                gsap.to(image, { scale: 1, duration: 0.4, overwrite: true }),
              );
            }
          });
        }

        const preview = document.querySelector<HTMLElement>(".archive-preview");
        const previewImage = preview?.querySelector<HTMLImageElement>("img");
        if (preview && previewImage) {
          const movePreviewX = gsap.quickTo(preview, "x", { duration: 0.45, ease: "power3.out" });
          const movePreviewY = gsap.quickTo(preview, "y", { duration: 0.45, ease: "power3.out" });
          window.addEventListener("mousemove", (event) => {
            movePreviewX(event.clientX + 180);
            movePreviewY(event.clientY);
          });

          document.querySelectorAll<HTMLElement>(".archive-row").forEach((row) => {
            row.addEventListener("mouseenter", () => {
              const source = row.dataset.preview;
              if (source) previewImage.src = source;
              gsap.to(preview, { opacity: 1, scale: 1, duration: 0.3 });
            });
            row.addEventListener("mouseleave", () => {
              gsap.to(preview, { opacity: 0, scale: 0.85, duration: 0.25 });
            });
          });
        }

        document.querySelectorAll<HTMLElement>(".cap-row").forEach((row) => {
          row.addEventListener("mousemove", (event) => {
            const image = row.querySelector<HTMLElement>(".image");
            if (!image) return;
            const rect = row.getBoundingClientRect();
            gsap.to(image, {
              x: (event.clientX - rect.left - rect.width / 2) * 0.06,
              y: (event.clientY - rect.top - rect.height / 2) * 0.12,
              duration: 0.45,
              ease: "power3.out",
            });
          });
          row.addEventListener("mouseleave", () => {
            const image = row.querySelector<HTMLElement>(".image");
            if (image) gsap.to(image, { x: 0, y: 0, duration: 0.5 });
          });
        });
      }

      ScrollTrigger.refresh();
    });

    const onLoad = () => ScrollTrigger.refresh();
    window.addEventListener("load", onLoad);

    // Time-based safety net: entrance reveals must never leave copy hidden when
    // animation frames are paused (restored tab, throttled background window).
    const safety = window.setTimeout(() => {
      gsap.set(".hero-topcopy .line-mask span, .hero-link, .hero-word", { clearProps: "all" });
    }, 2400);

    return () => {
      window.clearTimeout(safety);
      window.removeEventListener("load", onLoad);
      if (tick) gsap.ticker.remove(tick);
      lenis?.destroy();
      ctx.revert();
      media.revert();
    };
  }, []);

  return null;
}
