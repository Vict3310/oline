"""Model version, tunable thresholds and named watch boxes.

Every threshold here is a starting guess, not a calibrated value. Tune them against
known sites with `oline-pipeline evaluate` before quoting any accuracy to a buyer.
"""

from __future__ import annotations

from dataclasses import dataclass

MODEL_VERSION = "rules-v0"


@dataclass(frozen=True)
class Thresholds:
    # --- Scar: dark ground replacing vegetation between the two composites ---
    min_before_ndvi: float = 0.40  # the pixel was vegetated before
    min_dndvi: float = 0.20  # vegetation loss
    min_dnbr: float = 0.20  # burn-ratio drop (charring, oil staining)
    max_after_nir: float = 0.15  # stays dark: excludes bright sand, dredging spoil, roofs
    max_after_mndwi: float = 0.0  # not open water afterwards (shifting creeks, flooding)
    min_clear_obs: int = 2  # cloud-free looks needed in each window
    min_scar_pixels: int = 3

    # --- Heat: Normalised Hotspot Indices on each scene (Marchese et al., 2019) ---
    min_hot_swir22: float = 0.05  # reflectance floor so noise on dark water cannot fire

    # --- Grouping and scoring ---
    merge_radius_px: int = 2  # heat and scar pixels this close become one candidate
    min_confidence: float = 0.30


# Watch boxes as (west, south, east, north) in degrees. Keep a run under ~400 km² at 20 m.
PRESETS: dict[str, tuple[float, float, float, float]] = {
    # Creeks south-west of Port Harcourt, Rivers State (~13 x 13 km).
    "rivers-creeks-small": (6.85, 4.62, 6.97, 4.74),
    # Wider box over the same creek system (~27 x 25 km); slower and memory-hungry.
    "rivers-creeks": (6.80, 4.55, 7.05, 4.78),
}
