"""One scan: search, read, detect, draw chips, write the run folder."""

from __future__ import annotations

import datetime as dt
import json
import sys
import time
from dataclasses import asdict
from pathlib import Path

from oline_pipeline.chips import stack, stretch_limits, to_png
from oline_pipeline.config import MODEL_VERSION, Thresholds
from oline_pipeline.detect import Candidate, detect
from oline_pipeline.evaluate import haversine_m, load_points
from oline_pipeline.imagery import BBox, Grid, choose, grid_for, pick_tile, read_scene, search_scenes
from oline_pipeline.observation import Observation

MIN_VALID_FRACTION = 0.2  # skip scenes whose swath barely touches the box


def _log(message: str) -> None:
    print(f"[oline] {message}", file=sys.stderr, flush=True)


def _locator(grid: Grid):
    from rasterio.warp import transform

    def locate(row: float, col: float) -> tuple[float, float]:
        x, y = grid.transform * (col, row)
        lons, lats = transform(grid.crs, "EPSG:4326", [x], [y])
        return float(lons[0]), float(lats[0])

    return locate


def _exclude(candidates: list[Candidate], path: Path | None) -> tuple[list[Candidate], int]:
    """Drop candidates near listed places such as licensed gas flares and flow stations."""
    if path is None:
        return candidates, 0
    zones = load_points(path)
    kept = [
        c
        for c in candidates
        if not any(
            haversine_m(c.lon, c.lat, z["lon"], z["lat"]) <= float(z["properties"].get("radius_m", 500))
            for z in zones
        )
    ]
    return kept, len(candidates) - len(kept)


def _read_window(label: str, scenes, grid: Grid) -> list[Observation]:
    observations = []
    for number, scene in enumerate(scenes, 1):
        started = time.monotonic()
        try:
            obs = read_scene(scene, grid)
        except Exception as error:  # one unreadable scene must not sink a whole run
            _log(f"{label} {number}/{len(scenes)} {scene.id}: unreadable, skipped ({error})")
            continue
        took = time.monotonic() - started
        if obs.valid_fraction < MIN_VALID_FRACTION:
            _log(f"{label} {number}/{len(scenes)} {scene.id}: outside swath, skipped ({took:.0f}s)")
            continue
        _log(f"{label} {number}/{len(scenes)} {scene.id}: {obs.clear_fraction:.0%} clear ({took:.0f}s)")
        observations.append(obs)
    return observations


def _window_meta(window: tuple[str, str], observations: list[Observation]) -> dict:
    return {
        "start": window[0],
        "end": window[1],
        "latest_date": max(o.date for o in observations).isoformat(),
        "scenes": [
            {"id": o.scene_id, "date": o.date.isoformat(), "clear": round(o.clear_fraction, 3)}
            for o in observations
        ],
    }


def run_scan(
    bbox: BBox,
    before: tuple[str, str],
    after: tuple[str, str],
    out_dir: Path,
    *,
    max_scenes: int = 8,
    max_cloud: float = 70,
    resolution: float = 20,
    exclude: Path | None = None,
    th: Thresholds = Thresholds(),
) -> dict:
    started_at = dt.datetime.now(dt.timezone.utc)
    out_dir.mkdir(parents=True, exist_ok=True)

    _log(f"searching Sentinel-2 L2A for {bbox}")
    found_before = search_scenes(bbox, *before, max_cloud)
    found_after = search_scenes(bbox, *after, max_cloud)
    tile = pick_tile(found_before + found_after, bbox)
    before_scenes = choose([s for s in found_before if s.tile == tile], max_scenes)
    after_scenes = choose([s for s in found_after if s.tile == tile], max_scenes)
    if not before_scenes or not after_scenes:
        raise ValueError(f"Tile {tile} has no scenes under {max_cloud}% cloud in one of the windows; widen the dates.")

    grid = grid_for(bbox, before_scenes[0].epsg, resolution)
    _log(
        f"tile {tile}, {grid.width}x{grid.height} px at {resolution:g} m ({grid.area_km2:.0f} km²); "
        f"reading {len(before_scenes)} before + {len(after_scenes)} after scenes"
    )
    before_obs = _read_window("before", before_scenes, grid)
    after_obs = _read_window("after", after_scenes, grid)
    if not before_obs or not after_obs:
        raise ValueError("No usable scenes in one of the windows after reading; try another box or dates.")

    result = detect(before_obs, after_obs, locate=_locator(grid), resolution=resolution, th=th)
    candidates, excluded = _exclude(result.candidates, exclude)
    _log(f"{len(candidates)} candidate(s) kept, {excluded} excluded, diagnostics {result.diagnostics}")

    chips_dir = out_dir / "chips"
    chips_dir.mkdir(exist_ok=True)
    half = int(480 // resolution)
    scale = max(1, int(round(resolution / 5)))
    features = []
    for number, c in enumerate(candidates, 1):
        rgb = ("red", "green", "blue")
        before_chip = stack(result.before, rgb, c.row, c.col, half)
        after_chip = stack(result.after, rgb, c.row, c.col, half)
        low, high = stretch_limits(before_chip, after_chip)
        chips = {}
        for kind, chip in (("before", before_chip), ("after", after_chip)):
            name = f"{number:03d}-{kind}.png"
            (chips_dir / name).write_bytes(to_png(chip, low, high, scale))
            chips[kind] = f"chips/{name}"
        heat_date = None
        if c.hottest is not None:
            obs = result.observations[c.hottest]
            heat_chip = stack(obs.bands, ("swir22", "swir16", "nir08"), c.row, c.col, half)
            name = f"{number:03d}-heat.png"
            (chips_dir / name).write_bytes(to_png(heat_chip, 0.0, 0.5, scale))
            chips["heat"] = f"chips/{name}"
            heat_date = obs.date.isoformat()

        props = {k: v for k, v in asdict(c).items() if k not in ("lon", "lat", "row", "col", "hottest")}
        props.update({"rank": number, "chips": chips, "heat_date": heat_date})
        features.append(
            {"type": "Feature", "geometry": {"type": "Point", "coordinates": [c.lon, c.lat]}, "properties": props}
        )

    finished_at = dt.datetime.now(dt.timezone.utc)
    meta = {
        "model_version": MODEL_VERSION,
        "bbox": list(bbox),
        "tile": tile,
        "crs": grid.crs,
        "resolution_m": resolution,
        "area_km2": round(grid.area_km2, 2),
        "before": _window_meta(before, before_obs),
        "after": _window_meta(after, after_obs),
        "thresholds": asdict(th),
        "excluded": excluded,
        "diagnostics": result.diagnostics,
        "started_at": started_at.isoformat(timespec="seconds").replace("+00:00", "Z"),
        "finished_at": finished_at.isoformat(timespec="seconds").replace("+00:00", "Z"),
    }
    collection = {"type": "FeatureCollection", "oline": meta, "features": features}
    (out_dir / "candidates.geojson").write_text(json.dumps(collection, indent=2))
    _log(f"wrote {out_dir / 'candidates.geojson'} in {(finished_at - started_at).total_seconds():.0f}s")
    return collection
