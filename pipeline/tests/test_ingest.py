"""Ingest payloads and signatures, plus the shared contract fixture.

`fixtures/sample-batch.json` is also validated by the web app's zod schema in
`tests/unit/pipeline-contract.test.ts`, so a change on either side that breaks the
other fails a test. Regenerate it with `UPDATE_FIXTURES=1 pytest tests/test_ingest.py`.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import shutil
import subprocess
from pathlib import Path

import pytest

from oline_pipeline.ingest import alerts_from_collection, batches, check_key, serialize, sign

FIXTURE = Path(__file__).parent / "fixtures" / "sample-batch.json"
KEY = "oln_0a1b2c3d_" + "k" * 32  # test value, not a real key
# A 1x1 PNG, fixed so the fixture does not depend on the zlib build.
PIXEL = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg=="
)
AREA = "8f2d6c1e-3b4a-4c5d-9e8f-0a1b2c3d4e5f"
SCAN = "1d2e3f40-5a6b-4c7d-8e9f-a0b1c2d3e4f5"


def collection(tmp: Path) -> dict:
    chips = tmp / "chips"
    chips.mkdir()
    for kind in ("before", "after", "heat"):
        (chips / f"001-{kind}.png").write_bytes(PIXEL)
    return {
        "type": "FeatureCollection",
        "oline": {
            "model_version": "rules-v0",
            "tile": "MGRS-32NKL",
            "resolution_m": 20,
            "before": {"start": "2024-11-01", "end": "2025-03-31", "latest_date": "2025-03-12"},
            "after": {"start": "2025-11-01", "end": "2026-03-31", "latest_date": "2026-02-05"},
        },
        "features": [
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [6.91234, 4.68765]},
                "properties": {
                    "type": "illegal_refinery",
                    "severity": "high",
                    "confidence": 0.887,
                    "summary": "Dark scar of 1.00 ha replacing vegetation (dNBR 0.70); heat detected on 3 date(s). "
                    "Pattern consistent with artisanal refining. Unverified AI flag (rules-v0).",
                    "scar_pixels": 25,
                    "scar_area_m2": 10000.0,
                    "mean_dnbr": 0.705,
                    "hot_dates": ["2026-01-01", "2026-01-11", "2026-01-21"],
                    "heat_date": "2026-01-11",
                    "chips": {k: f"chips/001-{k}.png" for k in ("before", "after", "heat")},
                },
            }
        ],
    }


def sample_batch(tmp: Path) -> dict:
    alerts = alerts_from_collection(collection(tmp), tmp, AREA, "2026-11-24T09:00:00Z")
    return next(batches(alerts, "rules-v0", SCAN))


def test_contract_fixture_is_current(tmp_path):
    batch = sample_batch(tmp_path)
    if os.environ.get("UPDATE_FIXTURES"):
        FIXTURE.parent.mkdir(exist_ok=True)
        FIXTURE.write_text(json.dumps(batch, indent=2) + "\n")
    assert json.loads(FIXTURE.read_text()) == batch


def test_alert_mapping(tmp_path):
    alert = sample_batch(tmp_path)["alerts"][0]
    assert alert["area_id"] == AREA
    assert (alert["lon"], alert["lat"]) == (6.91234, 4.68765)
    assert alert["image_before_date"] == "2025-03-12"
    assert alert["image_after_date"] == "2026-02-05"
    assert [i["kind"] for i in alert["images"]] == ["before", "after", "heat"]
    assert alert["images"][0]["url_or_base64"].startswith("data:image/png;base64,")
    assert alert["images"][2]["captured_at"] == "2026-01-11T00:00:00Z"
    assert alert["raw"]["hot_dates"] == ["2026-01-01", "2026-01-11", "2026-01-21"]


def test_no_images_option(tmp_path):
    alerts = alerts_from_collection(collection(tmp_path), tmp_path, AREA, "2026-11-24T09:00:00Z", include_images=False)
    assert alerts[0]["images"] == []


def test_signature_is_hmac_of_exact_body():
    body = serialize({"a": 1, "b": "Ọ̀nà"})
    expected = hmac.new(KEY.encode(), body, hashlib.sha256).hexdigest()
    assert sign(body, KEY) == f"sha256={expected}"
    assert b" " not in body  # compact separators: what is signed is what is sent


@pytest.mark.skipif(shutil.which("node") is None, reason="node not installed")
def test_signature_matches_the_servers_node_crypto():
    body = serialize({"alerts": [{"summary": "Ọ̀nà · 82%"}]})
    script = (
        "const c=require('node:crypto');let d='';process.stdin.on('data',x=>d+=x);"
        "process.stdin.on('end',()=>process.stdout.write(c.createHmac('sha256',process.argv[1]).update(d,'utf8').digest('hex')))"
    )
    node = subprocess.run(["node", "-e", script, KEY], input=body, capture_output=True, check=True)
    assert sign(body, KEY) == "sha256=" + node.stdout.decode()


def test_key_shape_is_checked():
    assert check_key(f"  {KEY}\n") == KEY
    with pytest.raises(ValueError):
        check_key("sk_live_whatever")


def test_batches_split_by_count_and_size():
    alerts = [{"summary": "x" * 100, "n": i} for i in range(120)]
    by_count = list(batches(alerts, "rules-v0", max_alerts=50))
    assert [len(b["alerts"]) for b in by_count] == [50, 50, 20]
    by_size = list(batches(alerts, "rules-v0", max_bytes=1_000))
    assert all(len(serialize(b)) <= 1_000 for b in by_size)
    assert sum(len(b["alerts"]) for b in by_size) == 120
