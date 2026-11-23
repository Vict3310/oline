import numpy as np
import pytest

from conftest import SPECTRA
from oline_pipeline.indices import hot_mask, ndvi, norm_diff, scar_mask


def spectrum(cover: str) -> dict[str, np.ndarray]:
    return {k: np.array([v], dtype=np.float32) for k, v in SPECTRA[cover].items()}


def test_norm_diff_handles_zero_sum():
    out = norm_diff(np.array([0.0, 0.3]), np.array([0.0, 0.1]))
    assert np.isnan(out[0])
    assert out[1] == pytest.approx(0.5)


def test_ndvi_separates_vegetation_from_dark_ground():
    assert ndvi(spectrum("veg"))[0] > 0.8
    assert ndvi(spectrum("dark"))[0] < 0.2


def test_only_fire_is_hot():
    for cover in ("veg", "dark", "water", "sand", "cloud"):
        assert not hot_mask(spectrum(cover))[0], cover
    assert hot_mask(spectrum("hot"))[0]


def test_hot_needs_a_swir_floor():
    faint = spectrum("hot")
    faint = {k: v / 100 for k, v in faint.items()}  # same ratios, almost no signal
    assert not hot_mask(faint)[0]


def test_scar_only_for_vegetation_turning_dark_ground():
    before = spectrum("veg")
    for after, expected in (("dark", True), ("water", False), ("sand", False), ("veg", False)):
        mask, _ = scar_mask(before, spectrum(after))
        assert bool(mask[0]) is expected, after


def test_scar_needs_vegetation_before():
    mask, _ = scar_mask(spectrum("sand"), spectrum("dark"))
    assert not mask[0]
