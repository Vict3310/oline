"""Synthetic scenes: a grid of labelled land covers, each with a fixed spectrum."""

from __future__ import annotations

import datetime as dt

import numpy as np
import pytest

from oline_pipeline.observation import BANDS, Observation

SPECTRA = {
    "veg": dict(blue=0.03, green=0.05, red=0.03, nir=0.35, nir08=0.33, swir16=0.15, swir22=0.08),
    "dark": dict(blue=0.04, green=0.04, red=0.05, nir=0.06, nir08=0.06, swir16=0.08, swir22=0.07),
    "water": dict(blue=0.06, green=0.06, red=0.04, nir=0.02, nir08=0.02, swir16=0.01, swir22=0.005),
    "sand": dict(blue=0.20, green=0.22, red=0.25, nir=0.30, nir08=0.31, swir16=0.35, swir22=0.30),
    "cloud": dict(blue=0.60, green=0.60, red=0.60, nir=0.60, nir08=0.55, swir16=0.45, swir22=0.35),
    # Open fire on dark ground: shortwave infrared far above what sunlight explains.
    "hot": dict(blue=0.04, green=0.04, red=0.05, nir=0.06, nir08=0.10, swir16=0.50, swir22=1.20),
}
COVERS = list(SPECTRA)


def make_obs(labels: np.ndarray, date: dt.date, cloudy: np.ndarray | None = None) -> Observation:
    """An Observation whose pixels take the spectrum of their cover label."""
    index = np.vectorize(COVERS.index)(labels)
    bands = {
        name: np.array([SPECTRA[c][name] for c in COVERS], dtype=np.float32)[index] for name in BANDS
    }
    valid = np.ones(labels.shape, dtype=bool)
    clear = valid & (labels != "cloud")
    if cloudy is not None:
        clear &= ~cloudy
    return Observation(scene_id=f"TEST_{date:%Y%m%d}", date=date, bands=bands, clear=clear, valid=valid)


def field(shape=(60, 60), cover="veg") -> np.ndarray:
    return np.full(shape, cover, dtype=object)


@pytest.fixture
def locate():
    return lambda row, col: (6.0 + col * 0.001, 4.0 - row * 0.001)
