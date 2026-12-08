# Oline detection pipeline (rules-v0)

Finds candidate illegal-refinery sites in free Sentinel-2 imagery and sends them, unreleased,
to the web platform's ingest API. Oline staff review each one in `/admin/review` before any
customer sees it.

This is the demo from the pitch brief's next steps: *find known illegal refinery sites in past
Niger Delta images*. It uses fixed rules rather than a trained model, so it needs no labelled
data to start. Use it to collect the labels a model will need later.

## What it looks for

| Evidence | How | Becomes |
| --- | --- | --- |
| **Scar**: vegetation that turned into dark, dry ground | Median cloud-free composites of a "before" and an "after" window; NDVI and burn ratio (NBR) both drop, near-infrared stays dark (not sand), and it is not water | `clearing` on its own |
| **Heat**: fire hot enough to show in shortwave infrared | Normalised Hotspot Indices (Marchese et al., 2019) on every scene, using band 12, 11 and 8A | `heat_anomaly` on its own |
| Both within ~40 m | | `illegal_refinery` |

Confidence is a ranking score, not a probability. One hot look alone is dropped. rules-v0 never
assigns `critical`; that call belongs to the analyst who releases the alert.

**What it cannot see.** At 20 m it cannot see pipeline taps, people, small boats or vehicle tracks.
In the rainy season (roughly April to October) optical images are mostly cloud, so use dry-season
windows until radar (Sentinel-1) is added.

## Setup

```bash
cd pipeline
python3 -m venv .venv
.venv/bin/pip install -e '.[dev]'
.venv/bin/pytest
```

The imagery comes from the public [Earth Search](https://earth-search.aws.element84.com/v1)
catalogue of Sentinel-2 L2A on AWS. You need no account or key, and Copernicus Sentinel data is
free for commercial use. Only the pixels inside the box are downloaded.

## Run

```bash
# 1. Scan: compare the 2024/25 and 2025/26 dry seasons over the Rivers creeks.
.venv/bin/oline-pipeline scan --preset rivers-creeks-small \
  --before 2024-11-01/2025-03-31 --after 2025-11-01/2026-03-31 \
  --out runs/rivers-small

# 2. Evaluate against known sites (see below).
.venv/bin/oline-pipeline evaluate runs/rivers-small --sites data/known-sites.geojson

# 3. Post to the app as unreleased alerts on one watch area.
OLINE_INGEST_KEY=oln_... .venv/bin/oline-pipeline post runs/rivers-small \
  --area-id <watch-area-uuid> --url http://localhost:3000
```

- `--bbox west,south,east,north` replaces `--preset`. Keep a run under about 400 km² at 20 m: the
  scenes are held in memory.
- `--max-scenes` (default 8) picks the clearest scenes in each window. `--max-cloud` (default 70)
  is the tile-level cloud ceiling. Most Delta tiles are 25–40 % cloud even in the dry season.
- `--exclude data/exclusions.geojson` drops candidates near licensed gas flares and flow
  stations. Flares are genuinely hot, so they fire the heat rule.
- `post --dry-run batch.json` writes the payloads without sending them. Mint a key with
  `node --env-file=.env.local scripts/ingest-key.mjs --name "Pipeline v1"` from the repository
  root. Keep it in an environment variable, never on the command line.

A run folder holds `candidates.geojson` (open it in QGIS or geojson.io) and `chips/` with
true-colour before/after PNGs and a shortwave-infrared heat chip for each candidate. The amber
box marks the candidate.

## First run (24 Nov 2026)

On `rivers-creeks-small` (178 km², tile 32NKL), comparing the 2024/25 and 2025/26 dry seasons
with 8 scenes each, the run took about 4 minutes on a slow link and kept 8 candidates (4.5 per
100 km²):

- 1 `illegal_refinery` (medium, 0.55): a 0.24 ha scar with a clear shortwave-infrared hotspot
  on 31 Jan 2025
- 7 `clearing` (low)

None are verified yet. The payload passed the app's zod schema (8 alerts, 17 images, 209 KB).

Earth Search marks most items `earthsearch:boa_offset_applied: true` but still advertises a
-0.1 offset on the bands. Applying it twice drove dark ground below zero and produced 120 false
candidates. `scene_from_item` honours the flag, and `read_scene` drops an offset that would push
most of a scene negative.

## Known sites and the numbers to report

`evaluate` matches candidates to known sites within 250 m, or within a site's `uncertainty_m`
when that is larger. It counts only sites inside the scanned box, and reports:

- **Recall**: the share of known sites found. This is the headline number for the demo.
- **Precision floor**: the share of candidates on a known site. It is only a floor because the
  list of known sites is never complete.
- **Unconfirmed per 100 km²**: the false-alarm load a buyer's team would have to check.
- **Random baseline**: what the same number of random points in the box would score. When sites
  are placed only to a village, chance alone finds some of them, so a run counts as evidence only
  if it beats this.

Copy `data/known-sites.example.geojson` to `data/known-sites.geojson` and add one point per site,
recording its source. Places to look:

- Navy and Joint Task Force press releases on destroyed refinery camps (they often name the
  community or creek)
- NOSDRA's Nigerian Oil Spill Monitor, for spill sites
- Stakeholder Democracy Network reports on artisanal refining
- Academic papers that map refining sites with Sentinel-2 or Landsat

Look at every chip before quoting a number. A candidate with no match may be a real site that
nobody has listed.

## Tuning

All thresholds live in `oline_pipeline/config.py` (`Thresholds`) and are starting guesses. Change
one at a time and re-run `evaluate`. The ones that matter most:

- `min_dnbr` / `min_dndvi`: how strong the vegetation loss must be
- `max_after_nir`: how dark the new ground must be
- `min_hot_swir22`: the noise floor for heat
- `min_confidence`: the cut-off for sending a candidate at all

## Not done yet (v1 list)

- Sentinel-1 radar for the cloudy season and for spills on water
- NASA FIRMS heat points as a second heat source (needs a free MAP_KEY)
- Distance to the customer's pipeline (`distance_to_asset_m`), from the watch-area geometry
- 10 m true-colour chips (the default run reads everything at 20 m)
- Runs that span two Sentinel-2 tiles, and scheduling (cron or a queue) per active watch area
