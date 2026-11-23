"""One Sentinel-2 look at the watch box, already on the shared pixel grid."""

from __future__ import annotations

import datetime as dt
from dataclasses import dataclass

import numpy as np

# Band names follow the Earth Search asset keys.
BANDS = ("blue", "green", "red", "nir", "nir08", "swir16", "swir22")

# Scene Classification classes kept for composites: 2 dark area, 4 vegetation, 5 bare,
# 6 water, 7 unclassified, 11 snow. Class 2 must stay: oil-stained and charred ground is
# exactly what the classifier calls "dark area", so masking it would hide the target.
CLEAR_SCL = (2, 4, 5, 6, 7, 11)


@dataclass
class Observation:
    scene_id: str
    date: dt.date
    bands: dict[str, np.ndarray]  # float32 surface reflectance, NaN outside the swath
    clear: np.ndarray  # bool: valid and not cloud, shadow or cirrus
    valid: np.ndarray  # bool: inside the swath

    @property
    def valid_fraction(self) -> float:
        return float(self.valid.mean()) if self.valid.size else 0.0

    @property
    def clear_fraction(self) -> float:
        return float(self.clear.mean()) if self.clear.size else 0.0
