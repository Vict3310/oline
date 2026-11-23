"use client";

import { useState, type CSSProperties } from "react";

type Props = {
  before: { src: string; alt: string };
  after: { src: string; alt: string };
};

export function BeforeAfter({ before, after }: Props) {
  const [split, setSplit] = useState(50);

  return (
    <div className="ba" style={{ "--split": `${split}%` } as CSSProperties}>
      <img className="ba-before" src={before.src} alt={before.alt} loading="lazy" />
      <img className="ba-after" src={after.src} alt={after.alt} loading="lazy" />
      <div className="ba-handle" aria-hidden="true" />
      <span className="ba-tag left">Before</span>
      <span className="ba-tag right">After</span>
      <input
        className="ba-range"
        type="range"
        min={0}
        max={100}
        step={1}
        value={split}
        onChange={(event) => setSplit(Number(event.target.value))}
        aria-label="Compare before and after satellite imagery"
        aria-valuetext={`${split}% before, ${100 - split}% after`}
      />
    </div>
  );
}
