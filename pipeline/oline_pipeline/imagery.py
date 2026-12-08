"""Sentinel-2 L2A search and windowed reads from the public Earth Search catalogue.

No account or key is needed: Earth Search indexes the open Sentinel-2 cloud-optimised
GeoTIFFs on AWS, and only the pixels inside the watch box are fetched.
"""

from __future__ import annotations

import datetime as dt
import math
import re
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass

import numpy as np
from affine import Affine

from oline_pipeline.observation import BANDS, CLEAR_SCL, Observation

EARTH_SEARCH = "https://earth-search.aws.element84.com/v1"
COLLECTION = "sentinel-2-l2a"

GDAL_ENV = {
    "GDAL_DISABLE_READDIR_ON_OPEN": "EMPTY_DIR",
    "CPL_VSIL_CURL_ALLOWED_EXTENSIONS": ".tif",
    "GDAL_HTTP_MAX_RETRY": "5",
    "GDAL_HTTP_RETRY_DELAY": "2",
    "GDAL_HTTP_TIMEOUT": "60",
    "VSI_CACHE": "TRUE",
}

BBox = tuple[float, float, float, float]

_SCENE_ID = re.compile(r"^(S2[A-D])_(\w+?)_(\d{8})_(\d+)_L2A$")


@dataclass(frozen=True)
class Asset:
    href: str
    scale: float = 1.0
    offset: float = 0.0


@dataclass(frozen=True)
class Scene:
    id: str
    date: dt.date
    tile: str
    epsg: int
    cloud_cover: float
    bbox: BBox
    assets: dict[str, Asset]


@dataclass(frozen=True)
class Grid:
    """A pixel grid in the tile's UTM zone, snapped so every scene lines up exactly."""

    crs: str
    transform: Affine
    width: int
    height: int
    resolution: float

    @property
    def area_km2(self) -> float:
        return self.width * self.height * self.resolution**2 / 1e6


def _scale_offset(asset: dict) -> tuple[float, float]:
    """Reflectance scaling from STAC raster metadata; defaults suit Sentinel-2 L2A."""
    bands = asset.get("raster:bands") or asset.get("bands") or [{}]
    first = bands[0] if isinstance(bands, list) and bands else {}
    scale = first.get("scale", first.get("raster:scale", asset.get("raster:scale", 1e-4)))
    offset = first.get("offset", first.get("raster:offset", asset.get("raster:offset", 0.0)))
    return float(scale), float(offset)


def _is_public_cog(href: str) -> bool:
    return href.startswith("https://") and href.lower().endswith((".tif", ".tiff"))


def scene_from_item(item: dict) -> Scene | None:
    """Parse a STAC item dict; None when a band we need is missing."""
    props = item.get("properties", {})
    assets = item.get("assets", {})
    if any(name not in assets for name in (*BANDS, "scl")):
        return None
    # A few items link only to the requester-pays JPEG2000 archive (s3://sentinel-s2-l2a/...jp2)
    # instead of the public cloud-optimised GeoTIFFs; those need an AWS account, so skip them.
    if any(not _is_public_cog(assets[name].get("href", "")) for name in (*BANDS, "scl")):
        return None

    epsg = props.get("proj:epsg")
    if epsg is None and isinstance(props.get("proj:code"), str):
        epsg = int(props["proj:code"].split(":")[-1])
    if epsg is None or "datetime" not in props:
        return None

    # Earth Search sets this when the -0.1 processing-baseline offset is already baked into the
    # pixel values, yet still advertises offset -0.1 on the bands. Applying it twice pushes dark
    # ground below zero, which wrecks every index downstream.
    offset_in_data = props.get("earthsearch:boa_offset_applied") is True

    parsed = {}
    for name in BANDS:
        scale, offset = _scale_offset(assets[name])
        parsed[name] = Asset(assets[name]["href"], scale, 0.0 if offset_in_data else offset)
    parsed["scl"] = Asset(assets["scl"]["href"])

    when = dt.datetime.fromisoformat(props["datetime"].replace("Z", "+00:00")).date()
    tile = str(props.get("grid:code") or props.get("s2:mgrs_tile") or "unknown")
    bbox = tuple(float(v) for v in item.get("bbox", (0, 0, 0, 0))[:4])
    return Scene(
        id=str(item["id"]),
        date=when,
        tile=tile,
        epsg=int(epsg),
        cloud_cover=float(props.get("eo:cloud_cover", 100.0)),
        bbox=bbox,  # type: ignore[arg-type]
        assets=parsed,
    )


def dedupe(scenes: list[Scene]) -> list[Scene]:
    """One look per tile per day.

    Earth Search can hold several processings of one acquisition, and two satellites can pass
    on the same day (S2A and S2C flew in tandem in late 2024). Duplicates would double-weight
    that day in the median, so keep the clearest, then the newest processing.
    """
    best: dict[tuple, tuple[tuple[float, int], Scene]] = {}
    for scene in scenes:
        match = _SCENE_ID.match(scene.id)
        rank = (-scene.cloud_cover, int(match.group(4)) if match else 0)
        key = (scene.tile, scene.date)
        if key not in best or rank > best[key][0]:
            best[key] = (rank, scene)
    return sorted((scene for _, scene in best.values()), key=lambda s: (s.date, s.id))


def _contains(outer: BBox, inner: BBox) -> bool:
    return outer[0] <= inner[0] and outer[1] <= inner[1] and outer[2] >= inner[2] and outer[3] >= inner[3]


def pick_tile(scenes: list[Scene], bbox: BBox) -> str:
    """The tile with the most scenes, preferring tiles whose footprint holds the whole box."""
    if not scenes:
        raise ValueError("No Sentinel-2 scenes matched the box and dates.")
    by_tile: dict[str, list[Scene]] = {}
    for scene in scenes:
        by_tile.setdefault(scene.tile, []).append(scene)
    covering = {t: ss for t, ss in by_tile.items() if any(_contains(s.bbox, bbox) for s in ss)}
    pool = covering or by_tile
    return max(pool, key=lambda tile: len(pool[tile]))


def choose(scenes: list[Scene], max_scenes: int) -> list[Scene]:
    """The clearest scenes, returned in date order."""
    clearest = sorted(scenes, key=lambda s: (s.cloud_cover, s.date))[:max_scenes]
    return sorted(clearest, key=lambda s: s.date)


def search_scenes(bbox: BBox, start: str, end: str, max_cloud: float, catalog: str = EARTH_SEARCH) -> list[Scene]:
    from pystac_client import Client

    client = Client.open(catalog)
    search = client.search(
        collections=[COLLECTION],
        bbox=list(bbox),
        datetime=f"{start}T00:00:00Z/{end}T23:59:59Z",
        query={"eo:cloud_cover": {"lt": max_cloud}},
        max_items=1000,
    )
    parsed = (scene_from_item(item.to_dict()) for item in search.items())
    return dedupe([scene for scene in parsed if scene is not None])


def grid_for(bbox: BBox, epsg: int, resolution: float) -> Grid:
    from rasterio.warp import transform_bounds

    crs = f"EPSG:{epsg}"
    left, bottom, right, top = transform_bounds("EPSG:4326", crs, *bbox, densify_pts=21)
    left = math.floor(left / resolution) * resolution
    bottom = math.floor(bottom / resolution) * resolution
    right = math.ceil(right / resolution) * resolution
    top = math.ceil(top / resolution) * resolution
    width = int(round((right - left) / resolution))
    height = int(round((top - bottom) / resolution))
    return Grid(crs, Affine(resolution, 0, left, 0, -resolution, top), width, height, resolution)


def _read(asset: Asset, grid: Grid, categorical: bool) -> np.ndarray:
    import rasterio
    from rasterio.enums import Resampling
    from rasterio.windows import from_bounds

    left, top = grid.transform.c, grid.transform.f
    right = left + grid.width * grid.resolution
    bottom = top - grid.height * grid.resolution
    with rasterio.Env(**GDAL_ENV), rasterio.open(asset.href) as src:
        if src.crs and src.crs.to_string() != grid.crs:
            raise ValueError(f"{asset.href} is in {src.crs}, expected {grid.crs}")
        window = from_bounds(left, bottom, right, top, transform=src.transform)
        inside = (
            window.col_off >= 0
            and window.row_off >= 0
            and window.col_off + window.width <= src.width
            and window.row_off + window.height <= src.height
        )
        return src.read(
            1,
            window=window,
            out_shape=(grid.height, grid.width),
            resampling=Resampling.nearest if categorical else Resampling.average,
            boundless=not inside,
            fill_value=0,
        )


def read_scene(scene: Scene, grid: Grid, workers: int = 8) -> Observation:
    """Fetch the box from one scene: seven bands as reflectance plus the cloud mask."""
    names = (*BANDS, "scl")
    with ThreadPoolExecutor(max_workers=workers) as pool:
        arrays = dict(zip(names, pool.map(lambda n: _read(scene.assets[n], grid, n == "scl"), names)))

    scl = arrays.pop("scl").astype(np.uint8)
    valid = scl != 0
    for raw in arrays.values():
        valid &= raw != 0

    # Guard against offset metadata that does not match the data: if the offset would push
    # most of the scene's red band below zero, the data cannot contain it.
    red = scene.assets["red"]
    drop_offset = False
    if red.offset < 0 and valid.any():
        below_zero = arrays["red"][valid] < (-red.offset / red.scale)
        drop_offset = bool(below_zero.mean() > 0.25)

    bands: dict[str, np.ndarray] = {}
    for name, raw in arrays.items():
        asset = scene.assets[name]
        offset = 0.0 if drop_offset else asset.offset
        reflectance = raw.astype(np.float32) * np.float32(asset.scale) + np.float32(offset)
        reflectance = np.clip(reflectance, 0.0, None)
        reflectance[~valid] = np.nan
        bands[name] = reflectance

    clear = valid & np.isin(scl, CLEAR_SCL)
    return Observation(scene_id=scene.id, date=scene.date, bands=bands, clear=clear, valid=valid)
