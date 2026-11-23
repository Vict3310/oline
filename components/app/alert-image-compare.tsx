"use client";

import { useState, type CSSProperties } from "react";

export type AlertImagePair = {
  id: string;
  label: string;
  before: string | null;
  after: string | null;
};

type Props = {
  pairs: AlertImagePair[];
  caption: string;
};

export function AlertImageCompare({ pairs, caption }: Props) {
  const [active, setActive] = useState(0);
  const [split, setSplit] = useState(50);

  if (pairs.length === 0) {
    return (
      <p className="empty-note">
        Imagery has not been attached to this alert yet. Demo alerts use illustrative frames.
      </p>
    );
  }

  const pair = pairs[Math.min(active, pairs.length - 1)];
  if (!pair) return null;

  const both = Boolean(pair.before && pair.after);

  return (
    <div>
      {pairs.length > 1 ? (
        <div className="alert-slider-tabs" role="tablist" aria-label="Imagery type">
          {pairs.map((option, index) => (
            <button
              key={option.id}
              type="button"
              role="tab"
              aria-selected={active === index}
              aria-pressed={active === index}
              onClick={() => setActive(index)}
            >
              {option.label}
            </button>
          ))}
        </div>
      ) : null}

      <figure className="alert-slider">
        <div
          className="alert-slider-stage"
          style={both ? ({ "--split": `${split}%` } as CSSProperties) : undefined}
        >
          {pair.after ? (
            <img
              className={both ? "alert-slider-image alert-slider-after" : "alert-slider-image"}
              src={pair.after}
              alt={`${pair.label} after the change`}
            />
          ) : null}

          {both && pair.before ? (
            <>
              <img
                className="alert-slider-image alert-slider-before"
                src={pair.before}
                alt={`${pair.label} before the change`}
              />
              <div className="alert-slider-handle" aria-hidden="true" />
              <span className="alert-slider-tag left">Before</span>
              <span className="alert-slider-tag right">After</span>
              <input
                className="alert-slider-range"
                type="range"
                min={0}
                max={100}
                step={1}
                value={split}
                onChange={(event) => setSplit(Number(event.target.value))}
                aria-label={`Compare before and after ${pair.label.toLowerCase()}`}
                aria-valuetext={`${split}% before, ${100 - split}% after`}
              />
            </>
          ) : null}

          {!pair.after && pair.before ? (
            <img
              className="alert-slider-image"
              src={pair.before}
              alt={`${pair.label} imagery`}
            />
          ) : null}

          {!both ? <span className="alert-slider-tag left">{pair.label}</span> : null}
        </div>
        <figcaption className="alert-slider-caption">{caption}</figcaption>
      </figure>
    </div>
  );
}
