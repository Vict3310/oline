"""Push candidates to the web platform's ingest API (README "Ingest API").

Every request carries `Authorization: Bearer <ingest key>` and
`X-Oline-Signature: sha256=<HMAC-SHA256 of the exact body bytes, keyed with the key>`.
Alerts land unreleased; nothing reaches a customer until Oline staff release it.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import re
import urllib.error
import urllib.request
from collections.abc import Iterator
from pathlib import Path

from oline_pipeline.chips import data_uri

KEY_PATTERN = re.compile(r"^oln_[a-f0-9]{8}_[A-Za-z0-9_-]{24,}$")
MAX_ALERTS = 50  # server limit per batch
MAX_BYTES = 10_000_000  # server accepts 12 MB; keep headroom


def check_key(key: str) -> str:
    key = key.strip()
    if not KEY_PATTERN.match(key):
        raise ValueError("OLINE_INGEST_KEY does not look like an ingest key (oln_<8 hex>_<secret>).")
    return key


def serialize(payload: dict) -> bytes:
    """Compact UTF-8 JSON. These exact bytes are both signed and sent."""
    return json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def sign(body: bytes, key: str) -> str:
    return "sha256=" + hmac.new(key.encode("utf-8"), body, hashlib.sha256).hexdigest()


def _images(props: dict, base_dir: Path) -> list[dict]:
    images = []
    for kind in ("before", "after", "heat"):
        rel = (props.get("chips") or {}).get(kind)
        if not rel:
            continue
        image = {"kind": kind, "url_or_base64": data_uri((base_dir / rel).read_bytes())}
        if kind == "heat" and props.get("heat_date"):
            image["captured_at"] = f"{props['heat_date']}T00:00:00Z"
        images.append(image)
    return images


def alerts_from_collection(
    collection: dict,
    base_dir: Path,
    area_id: str,
    detected_at: str,
    include_images: bool = True,
) -> list[dict]:
    """Map a candidates.geojson FeatureCollection to ingest alert objects."""
    meta = collection.get("oline", {})
    before, after = meta.get("before", {}), meta.get("after", {})
    alerts = []
    for feature in collection.get("features", []):
        props = feature["properties"]
        lon, lat = feature["geometry"]["coordinates"][:2]
        alerts.append(
            {
                "area_id": area_id,
                "type": props["type"],
                "severity": props["severity"],
                "confidence": props["confidence"],
                "lon": lon,
                "lat": lat,
                "detected_at": detected_at,
                "image_before_date": before.get("latest_date"),
                "image_after_date": after.get("latest_date"),
                "summary": props["summary"],
                "images": _images(props, base_dir) if include_images else [],
                "raw": {
                    "pipeline": meta.get("model_version"),
                    "tile": meta.get("tile"),
                    "resolution_m": meta.get("resolution_m"),
                    "before_window": [before.get("start"), before.get("end")],
                    "after_window": [after.get("start"), after.get("end")],
                    "scar_pixels": props.get("scar_pixels"),
                    "scar_area_m2": props.get("scar_area_m2"),
                    "mean_dnbr": props.get("mean_dnbr"),
                    "hot_dates": props.get("hot_dates"),
                },
            }
        )
    return alerts


def batches(
    alerts: list[dict],
    model_version: str,
    scan_id: str | None = None,
    max_alerts: int = MAX_ALERTS,
    max_bytes: int = MAX_BYTES,
) -> Iterator[dict]:
    """Split alerts into payloads under both the count and the size limit."""
    current: list[dict] = []
    for alert in alerts:
        trial = {"scan_id": scan_id, "model_version": model_version, "alerts": [*current, alert]}
        if current and (len(trial["alerts"]) > max_alerts or len(serialize(trial)) > max_bytes):
            yield {"scan_id": scan_id, "model_version": model_version, "alerts": current}
            current = [alert]
        else:
            current = trial["alerts"]
    if current:
        yield {"scan_id": scan_id, "model_version": model_version, "alerts": current}


def post(base_url: str, path: str, payload: dict, key: str, timeout: float = 120) -> tuple[int, dict]:
    body = serialize(payload)
    request = urllib.request.Request(
        base_url.rstrip("/") + path,
        data=body,
        method="POST",
        headers={
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
            "X-Oline-Signature": sign(body, key),
            "User-Agent": "oline-pipeline/0.1",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return response.status, json.loads(response.read() or b"{}")
    except urllib.error.HTTPError as error:
        text = error.read().decode("utf-8", "replace")
        try:
            return error.code, json.loads(text)
        except json.JSONDecodeError:
            return error.code, {"error": text[:500]}
