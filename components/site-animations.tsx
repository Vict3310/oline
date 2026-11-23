"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

// GSAP and Lenis are a desktop enhancement. Loading them dynamically keeps
// their bundle and setup work off phones and reduced-motion sessions.
const DesktopAnimations = dynamic(() => import("./site-animations-desktop"), { ssr: false });

export function SiteAnimations() {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const compact = window.matchMedia("(max-width: 900px), (hover: none)").matches;
    if (!reduce && !compact) setEnabled(true);
  }, []);

  return enabled ? <DesktopAnimations /> : null;
}
