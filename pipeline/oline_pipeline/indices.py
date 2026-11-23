"""Spectral indices and the two per-pixel rules (heat and scar). Pure numpy."""

from __future__ import annotations

import numpy as np

from oline_pipeline.config import Thresholds

# Sentinel-2A exo-atmospheric solar irradiance (W m-2 um-1). Multiplying reflectance by
# these gives values proportional to radiance, which is what the hotspot indices expect.
ESUN = {"nir08": 955.19, "swir16": 245.59, "swir22": 85.25}


def norm_diff(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    a = np.asarray(a, dtype=np.float32)
    b = np.asarray(b, dtype=np.float32)
    total = a + b
    with np.errstate(divide="ignore", invalid="ignore"):
        out = np.where(total != 0, (a - b) / total, np.nan)
    return out.astype(np.float32)


def ndvi(bands: dict[str, np.ndarray]) -> np.ndarray:
    return norm_diff(bands["nir"], bands["red"])


def nbr(bands: dict[str, np.ndarray]) -> np.ndarray:
    return norm_diff(bands["nir"], bands["swir22"])


def mndwi(bands: dict[str, np.ndarray]) -> np.ndarray:
    return norm_diff(bands["green"], bands["swir16"])


def hot_mask(bands: dict[str, np.ndarray], th: Thresholds = Thresholds()) -> np.ndarray:
    """Hot pixels by the Normalised Hotspot Indices.

    NHI_SWIR = (L12 - L11) / (L12 + L11) and NHI_SWNIR = (L11 - L8A) / (L11 + L8A);
    a pixel is hot when either is positive. Ordinary ground, water, vegetation and cloud
    stay negative on both, because sunlight is far weaker at 2.2 um than at 0.86 um.
    """
    l8a = bands["nir08"] * ESUN["nir08"]
    l11 = bands["swir16"] * ESUN["swir16"]
    l12 = bands["swir22"] * ESUN["swir22"]
    nhi_swir = norm_diff(l12, l11)
    nhi_swnir = norm_diff(l11, l8a)
    with np.errstate(invalid="ignore"):
        hot = ((nhi_swir > 0) | (nhi_swnir > 0)) & (bands["swir22"] >= th.min_hot_swir22)
    return np.nan_to_num(hot, nan=False).astype(bool)


def scar_mask(
    before: dict[str, np.ndarray],
    after: dict[str, np.ndarray],
    th: Thresholds = Thresholds(),
) -> tuple[np.ndarray, np.ndarray]:
    """Vegetation that turned into dark, non-water ground. Returns (mask, dNBR)."""
    ndvi_b, ndvi_a = ndvi(before), ndvi(after)
    dnbr = nbr(before) - nbr(after)
    with np.errstate(invalid="ignore"):
        mask = (
            (ndvi_b >= th.min_before_ndvi)
            & ((ndvi_b - ndvi_a) >= th.min_dndvi)
            & (dnbr >= th.min_dnbr)
            & (after["nir"] <= th.max_after_nir)
            & (mndwi(after) <= th.max_after_mndwi)
        )
    return np.nan_to_num(mask, nan=False).astype(bool), dnbr
