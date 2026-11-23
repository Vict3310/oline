"""Oline detection pipeline (rules-v0).

Finds candidate illegal-refinery sites in free Sentinel-2 imagery and pushes them,
unreleased, to the web platform's ingest API for staff review.
"""

from oline_pipeline.config import MODEL_VERSION, Thresholds

__all__ = ["MODEL_VERSION", "Thresholds"]
