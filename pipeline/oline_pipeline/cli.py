"""Command line: scan, evaluate, post.

    oline-pipeline scan --preset rivers-creeks-small \\
        --before 2024-11-01/2025-03-31 --after 2025-11-01/2026-03-31 --out runs/rivers-small
    oline-pipeline evaluate runs/rivers-small --sites data/known-sites.geojson
    OLINE_INGEST_KEY=oln_... oline-pipeline post runs/rivers-small --area-id <watch area uuid>
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import sys
from pathlib import Path

from oline_pipeline.config import MODEL_VERSION, PRESETS
from oline_pipeline.evaluate import evaluate, load_points, random_baseline
from oline_pipeline.ingest import alerts_from_collection, batches, check_key, post, serialize, sign


def _window(text: str) -> tuple[str, str]:
    try:
        start, end = text.split("/")
        if dt.date.fromisoformat(start) > dt.date.fromisoformat(end):
            raise ValueError
    except ValueError:
        raise argparse.ArgumentTypeError("use YYYY-MM-DD/YYYY-MM-DD with start before end") from None
    return start, end


def _bbox(text: str) -> tuple[float, float, float, float]:
    try:
        w, s, e, n = (float(v) for v in text.split(","))
    except ValueError:
        raise argparse.ArgumentTypeError("use west,south,east,north in degrees") from None
    if not (-180 <= w < e <= 180 and -90 <= s < n <= 90):
        raise argparse.ArgumentTypeError("west < east and south < north, in degrees")
    return w, s, e, n


def _load_run(run: Path) -> dict:
    path = run / "candidates.geojson" if run.is_dir() else run
    return json.loads(path.read_text())


def cmd_scan(args: argparse.Namespace) -> int:
    from oline_pipeline.pipeline import run_scan

    bbox = args.bbox or PRESETS[args.preset]
    collection = run_scan(
        bbox,
        args.before,
        args.after,
        Path(args.out),
        max_scenes=args.max_scenes,
        max_cloud=args.max_cloud,
        resolution=args.resolution,
        exclude=Path(args.exclude) if args.exclude else None,
    )
    for feature in collection["features"][:15]:
        p = feature["properties"]
        lon, lat = feature["geometry"]["coordinates"]
        print(f"#{p['rank']:>3} {p['type']:<16} {p['severity']:<6} {p['confidence']:.2f}  {lat:.5f},{lon:.5f}")
    print(f"{len(collection['features'])} candidate(s) -> {args.out}/candidates.geojson")
    return 0


def cmd_evaluate(args: argparse.Namespace) -> int:
    run = Path(args.run)
    collection = _load_run(run)
    candidates = [
        {"lon": f["geometry"]["coordinates"][0], "lat": f["geometry"]["coordinates"][1]}
        for f in collection["features"]
    ]
    sites = load_points(Path(args.sites))
    meta = collection.get("oline", {})
    bbox = tuple(meta["bbox"]) if len(meta.get("bbox") or []) == 4 else None
    result = evaluate(candidates, sites, args.radius, meta.get("area_km2"), bbox)
    report = result.to_dict()
    baseline = None
    if bbox and candidates and result.sites_in_box:
        baseline = random_baseline(len(candidates), sites, args.radius, bbox)
        report["random_baseline"] = baseline
    out = (run if run.is_dir() else run.parent) / "evaluation.json"
    out.write_text(json.dumps(report, indent=2))
    if baseline:
        print(
            f"random points, same count ({baseline['trials']} trials): recall mean {baseline['recall_mean']} "
            f"(95th pct {baseline['recall_p95']}), precision mean {baseline['precision_mean']} "
            f"(95th pct {baseline['precision_p95']})"
        )
    print(
        f"known sites inside the scanned box: {result.sites_in_box}/{result.known_sites}\n"
        f"known sites found: {result.sites_found}/{result.sites_in_box} (recall {result.recall})\n"
        f"candidates on a known site: {result.matched_candidates}/{result.candidates} "
        f"(precision floor {result.precision_floor})\n"
        f"unconfirmed per 100 km²: {result.unconfirmed_per_100km2}\n"
        f"details -> {out}"
    )
    return 0


def cmd_post(args: argparse.Namespace) -> int:
    run = Path(args.run)
    collection = _load_run(run)
    base = run if run.is_dir() else run.parent
    meta = collection.get("oline", {})
    detected_at = meta.get("finished_at") or dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
    alerts = alerts_from_collection(collection, base, args.area_id, detected_at, include_images=not args.no_images)
    if not alerts:
        print("No candidates to post.")
        return 0

    key = os.environ.get("OLINE_INGEST_KEY", "")
    if args.dry_run:
        payloads = list(batches(alerts, meta.get("model_version", MODEL_VERSION)))
        Path(args.dry_run).write_text(json.dumps(payloads, indent=2))
        signed = f", first signature {sign(serialize(payloads[0]), check_key(key))}" if key else ""
        print(f"dry run: {len(alerts)} alert(s) in {len(payloads)} batch(es) -> {args.dry_run}{signed}")
        return 0

    try:
        key = check_key(key)
    except ValueError as error:
        print(error, file=sys.stderr)
        return 2

    scan_id = None
    if not args.no_scan:
        scenes = len(meta.get("before", {}).get("scenes", [])) + len(meta.get("after", {}).get("scenes", []))
        record = {
            "area_id": args.area_id,
            "status": "succeeded",
            "started_at": meta.get("started_at"),
            "finished_at": meta.get("finished_at"),
            "sources": ["sentinel-2-l2a"],
            "images_processed": scenes,
            "alerts_created": len(alerts),
            "model_version": meta.get("model_version", MODEL_VERSION),
        }
        status, body = post(args.url, "/api/ingest/scans", {k: v for k, v in record.items() if v is not None}, key)
        if status >= 300:
            print(f"scan record failed ({status}): {body}", file=sys.stderr)
            return 1
        scan_id = body.get("id")
        print(f"scan recorded: {scan_id}")

    failed = False
    for number, payload in enumerate(batches(alerts, meta.get("model_version", MODEL_VERSION), scan_id), 1):
        status, body = post(args.url, "/api/ingest/alerts", payload, key)
        if status >= 300:
            failed = True
            print(f"batch {number} failed ({status}): {body}", file=sys.stderr)
            continue
        print(
            f"batch {number}: created {len(body.get('created', []))}, merged {len(body.get('merged', []))}, "
            f"rejected {body.get('rejected', [])}, images {body.get('imagesStored', 0)}"
        )
    return 1 if failed else 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="oline-pipeline", description="Oline detection pipeline (rules-v0)")
    sub = parser.add_subparsers(dest="command", required=True)

    scan = sub.add_parser("scan", help="find candidates in a box between two date windows")
    where = scan.add_mutually_exclusive_group(required=True)
    where.add_argument("--bbox", type=_bbox, help="west,south,east,north in degrees")
    where.add_argument("--preset", choices=sorted(PRESETS), help="a named watch box")
    scan.add_argument("--before", type=_window, required=True, help="baseline window YYYY-MM-DD/YYYY-MM-DD")
    scan.add_argument("--after", type=_window, required=True, help="window to search YYYY-MM-DD/YYYY-MM-DD")
    scan.add_argument("--out", required=True, help="run folder for candidates.geojson and chips")
    scan.add_argument("--max-scenes", type=int, default=8, help="clearest scenes per window (default 8)")
    scan.add_argument("--max-cloud", type=float, default=70, help="tile cloud cover ceiling, %% (default 70)")
    scan.add_argument("--resolution", type=float, default=20, choices=(10, 20), help="metres (default 20)")
    scan.add_argument("--exclude", help="GeoJSON points to ignore (flares, flow stations); radius_m property")
    scan.set_defaults(func=cmd_scan)

    ev = sub.add_parser("evaluate", help="score a run against known sites")
    ev.add_argument("run", help="run folder or candidates.geojson")
    ev.add_argument("--sites", required=True, help="GeoJSON points of known sites")
    ev.add_argument(
        "--radius",
        type=float,
        default=250,
        help="match distance in metres (default 250); a site's uncertainty_m widens it",
    )
    ev.set_defaults(func=cmd_evaluate)

    po = sub.add_parser("post", help="send a run to the ingest API (key in OLINE_INGEST_KEY)")
    po.add_argument("run", help="run folder or candidates.geojson")
    po.add_argument("--area-id", required=True, help="watch area UUID the alerts belong to")
    po.add_argument("--url", default=os.environ.get("OLINE_URL", "http://localhost:3000"))
    po.add_argument("--no-images", action="store_true", help="send alerts without chips")
    po.add_argument("--no-scan", action="store_true", help="do not record a scan run")
    po.add_argument("--dry-run", metavar="FILE", help="write the payloads to FILE instead of sending")
    po.set_defaults(func=cmd_post)

    args = parser.parse_args(argv)
    try:
        return args.func(args)
    except (ValueError, OSError) as error:  # OSError covers missing files and unreachable URLs
        print(f"error: {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
