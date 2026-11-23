import datetime as dt

import numpy as np
import pytest

from conftest import field, make_obs
from oline_pipeline.config import Thresholds
from oline_pipeline.detect import composite, detect, score, severity_for

BEFORE_DATES = [dt.date(2025, 1, d) for d in (1, 11, 21)]
AFTER_DATES = [dt.date(2026, 1, d) for d in (1, 11, 21)]


def scenario():
    """Vegetation, then: a burnt camp with repeated fire, new water, new sand, stray heat."""
    before = [make_obs(field(), d) for d in BEFORE_DATES]
    after = []
    for i, d in enumerate(AFTER_DATES):
        labels = field()
        labels[10:15, 10:15] = "dark"
        labels[12, 12] = "hot"  # the camp burns on every look
        labels[30:34, 30:34] = "water"
        labels[45:50, 5:10] = "sand"
        if i < 2:
            labels[5, 50] = "hot"  # heat twice, no scar
        if i == 0:
            labels[50, 50] = "hot"  # heat once only
        after.append(make_obs(labels, d))
    return before, after


def test_finds_the_camp_and_the_repeated_heat_only(locate):
    before, after = scenario()
    result = detect(before, after, locate=locate, resolution=20)
    kinds = [(c.type, c.severity) for c in result.candidates]
    assert kinds == [("illegal_refinery", "high"), ("heat_anomaly", "medium")]

    camp = result.candidates[0]
    assert camp.scar_pixels == 25
    assert camp.scar_area_m2 == 25 * 400
    assert camp.hot_dates == [d.isoformat() for d in AFTER_DATES]
    assert abs(camp.row - 12) <= 1 and abs(camp.col - 12) <= 1
    assert camp.lon == pytest.approx(6.0125, abs=0.0015)
    assert "artisanal refining" in camp.summary and "Unverified" in camp.summary

    heat = result.candidates[1]
    assert heat.scar_pixels == 0
    assert len(heat.hot_dates) == 2


def test_clouds_in_the_after_window_suppress_the_scar(locate):
    before, _ = scenario()
    after = []
    for i, d in enumerate(AFTER_DATES):
        labels = field()
        labels[10:15, 10:15] = "dark"
        cloudy = np.zeros(labels.shape, dtype=bool)
        if i < 2:
            cloudy[10:15, 10:15] = True  # only one clear look at the camp
        after.append(make_obs(labels, d, cloudy))
    result = detect(before, after, locate=locate, resolution=20)
    assert result.candidates == []


def test_stable_landscape_gives_nothing(locate):
    before = [make_obs(field(), d) for d in BEFORE_DATES]
    after = [make_obs(field(), d) for d in AFTER_DATES]
    result = detect(before, after, locate=locate, resolution=20)
    assert result.candidates == []
    assert result.diagnostics["scar_pixels"] == 0


def test_composite_ignores_cloud():
    labels = field((4, 4))
    cloudy_labels = field((4, 4), "cloud")
    comp, looks = composite([make_obs(labels, BEFORE_DATES[0]), make_obs(cloudy_labels, BEFORE_DATES[1])])
    assert looks.max() == 1
    assert comp["nir"][0, 0] == pytest.approx(0.35)


def test_score_and_severity_bands():
    th = Thresholds()
    assert score(0, None, 1, th) < th.min_confidence  # one hot look alone is not enough
    assert severity_for(score(0, None, 2, th)) == "medium"
    assert severity_for(score(30, 0.7, 3, th)) == "high"
    assert severity_for(score(3, 0.2, 0, th)) == "low"
    assert score(30, 0.7, 3, th) < 1
