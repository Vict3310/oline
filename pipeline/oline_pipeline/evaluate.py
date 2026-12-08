"""Score candidates against a list of known sites.

The known-sites list is never complete, so an unmatched candidate is "unconfirmed", not
proven false. Precision here is a floor; recall is the number to watch.

Sites placed from a village name are only good to a few kilometres: give each one an
`uncertainty_m` property and it is matched within that distance (or `radius_m`, whichever
is larger). Sites outside the scanned box are left out of recall: the run never looked there.
"""

from __future__ import annotations

import json
import math
import random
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


def _inside(site: dict, bbox: tuple[float, float, float, float] | None) -> bool:
    if bbox is None:
        return True
    west, south, east, north = bbox
    return west <= site["lon"] <= east and south <= site["lat"] <= north


def _reach(site: dict, radius_m: float) -> float:
    try:
        uncertainty = float(site["properties"].get("uncertainty_m") or 0)
    except (TypeError, ValueError):
        uncertainty = 0.0
    return max(radius_m, uncertainty)


@dataclass
class Evaluation:
    radius_m: float
    candidates: int
    matched_candidates: int
    unconfirmed_candidates: int
    known_sites: int
    sites_in_box: int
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
    bbox: tuple[float, float, float, float] | None = None,
) -> Evaluation:
    """Match candidates to in-box sites within each site's reach (radius or uncertainty)."""
    scope = [i for i, site in enumerate(sites) if _inside(site, bbox)]
    found: set[int] = set()
    per_candidate = []
    for index, candidate in enumerate(candidates):
        distances = {
            i: haversine_m(candidate["lon"], candidate["lat"], sites[i]["lon"], sites[i]["lat"]) for i in scope
        }
        within = {i: d for i, d in distances.items() if d <= _reach(sites[i], radius_m)}
        found.update(within)
        pool = within or distances
        nearest = min(pool, key=pool.get) if pool else None
        per_candidate.append(
            {
                "index": index,
                "matched": bool(within),
                "nearest_site": nearest,
                "distance_m": None if nearest is None else round(distances[nearest], 1),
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
        sites_in_box=len(scope),
        sites_found=len(found),
        precision_floor=round(matched_count / len(candidates), 3) if candidates else None,
        recall=round(len(found) / len(scope), 3) if scope else None,
        area_km2=area_km2,
        unconfirmed_per_100km2=round(unconfirmed / area_km2 * 100, 2) if area_km2 else None,
        per_candidate=per_candidate,
        missed_sites=[
            {"index": i, "lon": sites[i]["lon"], "lat": sites[i]["lat"], "properties": sites[i]["properties"]}
            for i in scope
            if i not in found
        ],
    )


def random_baseline(
    count: int,
    sites: list[dict],
    radius_m: float,
    bbox: tuple[float, float, float, float],
    trials: int = 500,
    seed: int = 0,
) -> dict:
    """What the same number of random points in the box would score.

    With sites good only to a few kilometres, their reach covers a real share of the box,
    so chance alone finds some of them. A run is only evidence if it beats this.
    """
    rng = random.Random(seed)
    west, south, east, north = bbox
    recalls, precisions = [], []
    for _ in range(trials):
        points = [{"lon": rng.uniform(west, east), "lat": rng.uniform(south, north)} for _ in range(count)]
        result = evaluate(points, sites, radius_m, None, bbox)
        recalls.append(result.recall or 0.0)
        precisions.append(result.precision_floor or 0.0)
    recalls.sort()
    precisions.sort()
    p95 = int(0.95 * (trials - 1))
    return {
        "trials": trials,
        "recall_mean": round(sum(recalls) / trials, 3),
        "recall_p95": round(recalls[p95], 3),
        "precision_mean": round(sum(precisions) / trials, 3),
        "precision_p95": round(precisions[p95], 3),
    }
