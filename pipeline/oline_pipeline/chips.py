"""Small PNG image chips for the alert's before/after slider and heat tab."""

from __future__ import annotations

import base64
import io

import numpy as np
from PIL import Image, ImageDraw

AMBER = (242, 169, 59)  # the platform's alert accent


def _window(band: np.ndarray, row: int, col: int, half: int) -> np.ndarray:
    out = np.full((2 * half, 2 * half), np.nan, dtype=np.float32)
    r0, c0 = row - half, col - half
    rs, cs = max(r0, 0), max(c0, 0)
    re, ce = min(r0 + 2 * half, band.shape[0]), min(c0 + 2 * half, band.shape[1])
    if rs < re and cs < ce:
        out[rs - r0 : re - r0, cs - c0 : ce - c0] = band[rs:re, cs:ce]
    return out


def stack(bands: dict[str, np.ndarray], names: tuple[str, str, str], row: int, col: int, half: int) -> np.ndarray:
    return np.dstack([_window(bands[n], row, col, half) for n in names])


def stretch_limits(*chips: np.ndarray) -> tuple[float, float]:
    """Shared 2-98 % limits so before and after are drawn on the same scale."""
    values = np.concatenate([c[np.isfinite(c)] for c in chips]) if chips else np.array([])
    if values.size == 0:
        return 0.0, 0.3
    low, high = np.percentile(values, [2, 98])
    return float(low), float(max(high, low + 1e-3))


def to_png(chip: np.ndarray, low: float, high: float, scale: int = 4, marker: bool = True) -> bytes:
    scaled = np.clip((np.nan_to_num(chip, nan=low) - low) / (high - low), 0, 1)
    image = Image.fromarray((scaled**0.8 * 255).astype(np.uint8))
    image = image.resize((image.width * scale, image.height * scale), Image.NEAREST)
    if marker:
        draw = ImageDraw.Draw(image)
        cx, cy, r = image.width // 2, image.height // 2, 5 * scale
        draw.rectangle((cx - r, cy - r, cx + r, cy + r), outline=AMBER, width=2)
    buffer = io.BytesIO()
    image.save(buffer, format="PNG", optimize=True)
    return buffer.getvalue()


def data_uri(png: bytes) -> str:
    return "data:image/png;base64," + base64.b64encode(png).decode("ascii")
