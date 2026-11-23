"""rules-v0: turn before/after observations into scored refinery candidates.

Two kinds of evidence, both visible in free 20 m Sentinel-2 data:

* **Scar**: vegetation in the "before" composite that became dark, non-water ground in
  the "after" composite. Artisanal refining camps leave charred, oil-soaked clearings.
* **Heat**: pixels hot enough to show in shortwave infrared on individual scenes.
  Crude is cooked over open fires, so active sites light up again and again.

A candidate with both is typed `illegal_refinery`; heat alone is `heat_anomaly`; a scar
alone is `clearing`. Confidence is a heuristic score, not a probability: it ranks the
review queue and must be calibrated against known sites before anyone quotes it.
"""

from __future__ import annotations

import warnings
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field

import numpy as np
from scipy import ndimage

from oline_pipeline.config import Thresholds
from oline_pipeline.indices import hot_mask, scar_mask
from oline_pipeline.observation import BANDS, Observation

Locate = Callable[[float, float], tuple[float, float]]  # (row, col) -> (lon, lat)

_EIGHT = np.ones((3, 3), dtype=bool)


@dataclass
class Candidate:
    lon: float
    lat: float
    row: int
    col: int
    type: str
    severity: str
    confidence: float
    scar_pixels: int
    scar_area_m2: float
    mean_dnbr: float | None
    hot_dates: list[str]
    hottest: int | None  # index into the combined observations, for the heat chip
    summary: str


@dataclass
class Detection:
    candidates: list[Candidate]
    before: dict[str, np.ndarray]
    after: dict[str, np.ndarray]
    observations: list[Observation]
    diagnostics: dict = field(default_factory=dict)


def composite(observations: Sequence[Observation]) -> tuple[dict[str, np.ndarray], np.ndarray]:
    """Per-pixel median of cloud-free looks, and how many looks each pixel had."""
    if not observations:
        raise ValueError("A composite needs at least one observation.")
    clear = np.stack([o.clear for o in observations])
    out: dict[str, np.ndarray] = {}
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)  # all-NaN pixels stay NaN
        for name in BANDS:
            stack = np.stack([np.where(o.clear, o.bands[name], np.nan) for o in observations])
            out[name] = np.nanmedian(stack, axis=0).astype(np.float32)
    return out, clear.sum(axis=0)


def _drop_specks(mask: np.ndarray, min_pixels: int) -> np.ndarray:
    labels, count = ndimage.label(mask, structure=_EIGHT)
    if count == 0:
        return mask
    sizes = ndimage.sum_labels(mask, labels, index=np.arange(1, count + 1))
    keep = np.zeros(count + 1, dtype=bool)
    keep[1:] = sizes >= min_pixels
    return keep[labels]


def score(scar_pixels: int, mean_dnbr: float | None, hot_dates: int, th: Thresholds) -> float:
    """Combine scar and heat evidence into a 0-1 ranking score."""
    scar = 0.0
    if scar_pixels > 0:
        size = np.clip((scar_pixels - th.min_scar_pixels + 1) / 15, 0, 1)
        depth = np.clip(((mean_dnbr or 0) - th.min_dnbr) / 0.4, 0, 1)
        scar = 0.4 + 0.3 * size + 0.3 * depth
    heat = float(np.clip(hot_dates / 3, 0, 1))
    return round(float(1 - (1 - 0.55 * scar) * (1 - 0.75 * heat)), 3)


def severity_for(confidence: float) -> str:
    # rules-v0 never says "critical": that call belongs to the analyst who releases it.
    if confidence >= 0.75:
        return "high"
    if confidence >= 0.5:
        return "medium"
    return "low"


def _summary(kind: str, area_m2: float, dnbr: float | None, hot_dates: list[str]) -> str:
    parts: list[str] = []
    if area_m2 > 0:
        parts.append(f"Dark scar of {area_m2 / 10_000:.2f} ha replacing vegetation (dNBR {dnbr:.2f})")
    if hot_dates:
        shown = ", ".join(hot_dates[:4]) + (" ..." if len(hot_dates) > 4 else "")
        parts.append(f"heat detected on {len(hot_dates)} date(s): {shown}")
    lead = {
        "illegal_refinery": "Pattern consistent with artisanal refining.",
        "heat_anomaly": "Repeated heat with no new scar; could be a refinery, flare or burning.",
        "clearing": "New dark clearing with no heat seen; could be a spill, burn or site prep.",
    }[kind]
    body = "; ".join(parts)
    return f"{body[0].upper()}{body[1:]}. {lead} Unverified AI flag (rules-v0)."[:600]


def detect(
    before: Sequence[Observation],
    after: Sequence[Observation],
    *,
    locate: Locate,
    resolution: float,
    th: Thresholds = Thresholds(),
) -> Detection:
    before_c, before_obs = composite(before)
    after_c, after_obs = composite(after)

    scar, dnbr = scar_mask(before_c, after_c, th)
    scar &= (before_obs >= th.min_clear_obs) & (after_obs >= th.min_clear_obs)
    scar = _drop_specks(scar, th.min_scar_pixels)

    observations = [*before, *after]
    hot_layers = [hot_mask(o.bands, th) & o.valid for o in observations]
    hot_any = np.any(hot_layers, axis=0) if hot_layers else np.zeros_like(scar)

    evidence = scar | hot_any
    grouped = ndimage.binary_dilation(evidence, structure=_EIGHT, iterations=th.merge_radius_px)
    labels, count = ndimage.label(grouped, structure=_EIGHT)

    candidates: list[Candidate] = []
    pixel_m2 = resolution * resolution
    for label in range(1, count + 1):
        region = labels == label
        scar_px = region & scar
        hot_px = region & hot_any
        n_scar = int(scar_px.sum())

        hits = [int((layer & region).sum()) for layer in hot_layers]
        hot_dates = sorted({observations[i].date.isoformat() for i, n in enumerate(hits) if n})
        hottest = int(np.argmax(hits)) if any(hits) else None

        mean_dnbr = float(np.nanmean(dnbr[scar_px])) if n_scar else None
        confidence = score(n_scar, mean_dnbr, len(hot_dates), th)
        if confidence < th.min_confidence:
            continue

        kind = "illegal_refinery" if n_scar and hot_dates else ("heat_anomaly" if hot_dates else "clearing")
        rows, cols = np.nonzero(scar_px | hot_px)
        row, col = float(rows.mean()), float(cols.mean())
        lon, lat = locate(row + 0.5, col + 0.5)
        area = n_scar * pixel_m2
        candidates.append(
            Candidate(
                lon=round(lon, 6),
                lat=round(lat, 6),
                row=int(round(row)),
                col=int(round(col)),
                type=kind,
                severity=severity_for(confidence),
                confidence=confidence,
                scar_pixels=n_scar,
                scar_area_m2=area,
                mean_dnbr=None if mean_dnbr is None else round(mean_dnbr, 3),
                hot_dates=hot_dates,
                hottest=hottest,
                summary=_summary(kind, area, mean_dnbr, hot_dates),
            )
        )

    candidates.sort(key=lambda c: c.confidence, reverse=True)
    diagnostics = {
        "scar_pixels": int(scar.sum()),
        "hot_pixels": int(hot_any.sum()),
        "regions": int(count),
        "kept": len(candidates),
        "median_clear_looks_before": float(np.median(before_obs)),
        "median_clear_looks_after": float(np.median(after_obs)),
    }
    return Detection(candidates, before_c, after_c, observations, diagnostics)
