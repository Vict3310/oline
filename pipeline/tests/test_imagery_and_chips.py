import datetime as dt

import numpy as np
import pytest

from oline_pipeline.chips import data_uri, stack, stretch_limits, to_png
from oline_pipeline.evaluate import evaluate, haversine_m, random_baseline
from oline_pipeline.imagery import choose, dedupe, pick_tile, scene_from_item
from oline_pipeline.observation import BANDS


def item(scene_id: str, tile: str = "MGRS-32NKL", cloud: float = 20, bbox=(6.29, 4.43, 7.28, 5.43), date="2026-02-05"):
    asset = {"href": "https://example.invalid/b.tif", "raster:bands": [{"scale": 0.0001, "offset": -0.1}]}
    return {
        "id": scene_id,
        "bbox": list(bbox),
        "properties": {"datetime": f"{date}T10:05:00Z", "grid:code": tile, "proj:code": "EPSG:32632", "eo:cloud_cover": cloud},
        "assets": {**{name: dict(asset) for name in BANDS}, "scl": {"href": "https://example.invalid/scl.tif"}},
    }


def test_scene_from_item_reads_scaling_and_crs():
    scene = scene_from_item(item("S2B_32NKL_20260205_0_L2A"))
    assert scene is not None
    assert scene.epsg == 32632
    assert scene.date == dt.date(2026, 2, 5)
    assert scene.assets["red"].scale == pytest.approx(1e-4)
    assert scene.assets["red"].offset == pytest.approx(-0.1)


def test_offset_already_in_data_is_not_applied_twice():
    baked = item("S2A_32NKL_20260103_1_L2A")
    baked["properties"]["earthsearch:boa_offset_applied"] = True
    scene = scene_from_item(baked)
    assert scene.assets["red"].offset == 0.0
    assert scene.assets["red"].scale == pytest.approx(1e-4)


def test_scene_linking_only_to_the_paid_jp2_archive_is_skipped():
    jp2 = item("S2B_32NKL_20231115_0_L2A")
    jp2["assets"]["blue"]["href"] = "s3://sentinel-s2-l2a/tiles/32/N/KL/2023/11/15/0/R10m/B02.jp2"
    assert scene_from_item(jp2) is None


def test_scene_without_bands_is_skipped():
    broken = item("S2B_32NKL_20260205_0_L2A")
    del broken["assets"]["swir22"]
    assert scene_from_item(broken) is None


def test_dedupe_keeps_latest_processing():
    scenes = [scene_from_item(item(i)) for i in ("S2A_32NKL_20260103_0_L2A", "S2A_32NKL_20260103_1_L2A")]
    kept = dedupe(scenes)
    assert [s.id for s in kept] == ["S2A_32NKL_20260103_1_L2A"]


def test_dedupe_keeps_one_look_per_day_across_satellites():
    a = scene_from_item(item("S2A_32NKL_20241207_0_L2A", cloud=30, date="2024-12-07"))
    c = scene_from_item(item("S2C_32NKL_20241207_1_L2A", cloud=10, date="2024-12-07"))
    other_day = scene_from_item(item("S2B_32NKL_20241212_0_L2A", cloud=50, date="2024-12-12"))
    assert [s.id for s in dedupe([a, c, other_day])] == ["S2C_32NKL_20241207_1_L2A", "S2B_32NKL_20241212_0_L2A"]


def test_pick_tile_prefers_full_coverage_then_choose_by_cloud():
    box = (6.85, 4.62, 6.97, 4.74)
    partial = [scene_from_item(item(f"S2A_32NKM_2026010{d}_0_L2A", "MGRS-32NKM", bbox=(6.9, 4.7, 7.9, 5.7))) for d in range(1, 5)]
    full = [scene_from_item(item("S2A_32NKL_20260101_0_L2A"))]
    assert pick_tile(partial + full, box) == "MGRS-32NKL"

    many = [scene_from_item(item(f"S2A_32NKL_202601{d:02d}_0_L2A", cloud=c, date=f"2026-01-{d:02d}")) for d, c in ((1, 50), (6, 5), (11, 30), (16, 10))]
    assert [s.date.day for s in choose(many, 2)] == [6, 16]


def test_chip_window_pads_at_the_edge_and_encodes_png():
    bands = {n: np.full((10, 10), 0.1, dtype=np.float32) for n in ("red", "green", "blue")}
    chip = stack(bands, ("red", "green", "blue"), 0, 0, 4)
    assert chip.shape == (8, 8, 3)
    assert np.isnan(chip[0, 0, 0]) and chip[5, 5, 0] == pytest.approx(0.1)
    low, high = stretch_limits(chip)
    png = to_png(chip, low, high, scale=4)
    assert png.startswith(b"\x89PNG")
    assert data_uri(png).startswith("data:image/png;base64,")


def test_evaluate_matches_within_radius():
    sites = [{"lon": 6.9, "lat": 4.7, "properties": {"name": "a"}}, {"lon": 7.0, "lat": 4.6, "properties": {"name": "b"}}]
    candidates = [{"lon": 6.9, "lat": 4.701}, {"lon": 6.95, "lat": 4.65}]  # ~111 m from a; far from both
    result = evaluate(candidates, sites, radius_m=250, area_km2=200)
    assert result.sites_found == 1 and result.recall == 0.5
    assert result.matched_candidates == 1 and result.precision_floor == 0.5
    assert result.unconfirmed_per_100km2 == 0.5
    assert [s["properties"]["name"] for s in result.missed_sites] == ["b"]
    assert haversine_m(6.9, 4.7, 6.9, 4.701) == pytest.approx(111.2, abs=0.5)


def test_evaluate_uses_site_uncertainty_and_ignores_sites_outside_the_box():
    sites = [
        {"lon": 6.90, "lat": 4.70, "properties": {"name": "village", "uncertainty_m": 3000}},
        {"lon": 7.50, "lat": 5.20, "properties": {"name": "outside"}},
    ]
    candidate = [{"lon": 6.92, "lat": 4.70}]  # ~2.2 km east of the village
    loose = evaluate(candidate, sites, radius_m=250, bbox=(6.8, 4.6, 7.0, 4.8))
    assert loose.sites_in_box == 1 and loose.sites_found == 1 and loose.recall == 1.0
    assert loose.per_candidate[0]["matched"] and loose.per_candidate[0]["distance_m"] == pytest.approx(2216, abs=10)
    assert [s["properties"]["name"] for s in loose.missed_sites] == []

    strict = evaluate(candidate, [{**sites[0], "properties": {"name": "village"}}], radius_m=250)
    assert strict.sites_found == 0 and strict.recall == 0.0


def test_random_baseline_grows_with_site_uncertainty():
    box = (6.8, 4.6, 7.0, 4.8)
    site = lambda u: [{"lon": 6.9, "lat": 4.7, "properties": {"uncertainty_m": u}}]
    tight = random_baseline(5, site(0), 250, box, trials=200)
    loose = random_baseline(5, site(5000), 250, box, trials=200)
    assert tight["recall_mean"] < 0.1
    assert loose["recall_mean"] > 0.5  # five random points often land within 5 km of the site
    assert 0 <= loose["precision_mean"] <= 1
