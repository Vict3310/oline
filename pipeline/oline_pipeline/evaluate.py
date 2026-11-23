"""Score candidates against a list of known sites.

The known-sites list is never complete, so an unmatched candidate is "unconfirmed", not
proven false. Precision here is a floor; recall is the number to watch.
"""

from __future__ import annotations

import json
import math
from dataclasses import asdict, dataclass
from pathlib import Path

EARTH_RADIUS_M = 6_371_008.8


def haversine_m(lon1: float, lat1: float, lon2: float, lat2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * EARTH_RADIUS_M * math.asin(math.sqrt(a))


def load_points(path: Path) -> list[dict]:
    """Point features from GeoJSON as {lon, lat, properties}."""
    data = json.loads(Path(path).read_text())
    points = []
    for feature in data.get("features", []):
        geometry = feature.get("geometry") or {}
        if geometry.get("type") != "Point":
            continue
        lon, lat = geometry["coordinates"][:2]
        points.append({"lon": float(lon), "lat": float(lat), "properties": feature.get("properties") or {}})
    return points


@dataclass
class Evaluation:
    radius_m: float
    candidates: int
    matched_candidates: int
    unconfirmed_candidates: int
    known_sites: int
    sites_found: int
    precision_floor: float | None
    recall: float | None
    area_km2: float | None
    unconfirmed_per_100km2: float | None
    per_candidate: list[dict]
    missed_sites: list[dict]

    def to_dict(self) -> dict:
        return asdict(self)


def evaluate(
    candidates: list[dict],
    sites: list[dict],
    radius_m: float = 250.0,
    area_km2: float | None = None,
) -> Evaluation:
    """Match each candidate to the nearest known site within `radius_m`."""
    found: set[int] = set()
    per_candidate = []
    for index, candidate in enumerate(candidates):
        nearest, nearest_m = None, math.inf
        for site_index, site in enumerate(sites):
            d = haversine_m(candidate["lon"], candidate["lat"], site["lon"], site["lat"])
            if d < nearest_m:
                nearest, nearest_m = site_index, d
        matched = nearest is not None and nearest_m <= radius_m
        if matched:
            found.add(nearest)  # type: ignore[arg-type]
        per_candidate.append(
            {
                "index": index,
                "matched": matched,
                "nearest_site": nearest,
                "distance_m": None if nearest is None else round(nearest_m, 1),
            }
        )

    matched_count = sum(1 for row in per_candidate if row["matched"])
    unconfirmed = len(candidates) - matched_count
    return Evaluation(
        radius_m=radius_m,
        candidates=len(candidates),
        matched_candidates=matched_count,
        unconfirmed_candidates=unconfirmed,
        known_sites=len(sites),
        sites_found=len(found),
        precision_floor=round(matched_count / len(candidates), 3) if candidates else None,
        recall=round(len(found) / len(sites), 3) if sites else None,
        area_km2=area_km2,
        unconfirmed_per_100km2=round(unconfirmed / area_km2 * 100, 2) if area_km2 else None,
        per_candidate=per_candidate,
        missed_sites=[
            {"index": i, "lon": s["lon"], "lat": s["lat"], "properties": s["properties"]}
            for i, s in enumerate(sites)
            if i not in found
        ],
    )
