"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { FeatureCollection, Geometry, Point } from "geojson";
import type { StyleSpecification } from "maplibre-gl";
import "@/lib/map/maplibre-worker";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import Map, { Layer, Marker, NavigationControl, Source } from "react-map-gl/maplibre";
import {
  ALERT_TYPES,
  DAYS_OPTIONS,
  MAP_STREETS_STYLE,
  SEVERITIES,
  SEVERITY_COLORS,
  SEVERITY_LABELS,
  STATUSES,
  STATUS_LABELS,
  TYPE_LABELS,
} from "@/lib/map/constants";
import type { AlertStatus, AlertType, MapAlert, MapDataset, Severity } from "@/lib/map/types";
import { getBrowserSupabase } from "@/lib/supabase/browser";

const SATELLITE_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    esri: {
      type: "raster",
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
      maxzoom: 19,
      attribution: "Imagery © Esri, Maxar, Earthstar Geographics",
    },
  },
  layers: [{ id: "esri-imagery", type: "raster", source: "esri", minzoom: 0, maxzoom: 19 }],
};

const TYPE_FILTERS = ["all", ...ALERT_TYPES] as const;

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-NG", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function AlertsMap({ dataset, orgId }: { dataset: MapDataset; orgId: string }) {
  const router = useRouter();
  const [basemap, setBasemap] = useState<"streets" | "satellite">("streets");
  const [heatmap, setHeatmap] = useState(false);
  const [days, setDays] = useState<(typeof DAYS_OPTIONS)[number]>(90);
  const [severities, setSeverities] = useState<Severity[]>([...SEVERITIES]);
  const [statuses, setStatuses] = useState<AlertStatus[]>([...STATUSES]);
  const [type, setType] = useState<(typeof TYPE_FILTERS)[number]>("all");
  const [areaName, setAreaName] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const { alerts, areas } = dataset;
  const demoMode = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
  const hasDemoAlerts = demoMode && alerts.some((alert) => alert.isDemo);

  const filtered = useMemo(() => {
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    return alerts.filter((alert) => {
      if (new Date(alert.detectedAt).getTime() < cutoff) return false;
      if (!severities.includes(alert.severity)) return false;
      if (!statuses.includes(alert.status)) return false;
      if (type !== "all" && alert.type !== type) return false;
      if (areaName !== "all" && alert.areaName !== areaName) return false;
      return true;
    });
  }, [alerts, days, severities, statuses, type, areaName]);

  const selected: MapAlert | null = alerts.find((alert) => alert.id === selectedId) ?? null;

  const areasGeoJson = useMemo<FeatureCollection<Geometry, { name: string }>>(
    () => ({
      type: "FeatureCollection",
      features: areas.map((area) => ({
        type: "Feature",
        properties: { name: area.name },
        geometry: area.geometry,
      })),
    }),
    [areas],
  );

  const alertsGeoJson = useMemo<FeatureCollection<Point, { weight: number }>>(
    () => ({
      type: "FeatureCollection",
      features: filtered.map((alert) => ({
        type: "Feature",
        properties: { weight: 1 },
        geometry: { type: "Point", coordinates: [Number(alert.lng), Number(alert.lat)] },
      })),
    }),
    [filtered],
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const supabase = getBrowserSupabase();
    if (!supabase) return;

    const channel = supabase
      .channel(`alerts-${orgId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "alerts", filter: `org_id=eq.${orgId}` },
        (payload) => {
          const row = payload.new as { released?: boolean; severity?: string };
          if (!row.released) return;
          setToast(`New ${row.severity ?? ""} alert released`.replace("  ", " "));
          router.refresh();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [orgId, router]);

  // Frame the watched areas and alerts from the data itself, so the view is right
  // on first paint regardless of when the map canvas is measured.
  const initialViewState = useMemo(() => {
    const lngs: number[] = [];
    const lats: number[] = [];

    const collect = (coordinates: unknown) => {
      if (!Array.isArray(coordinates)) return;
      if (typeof coordinates[0] === "number" && typeof coordinates[1] === "number") {
        lngs.push(coordinates[0]);
        lats.push(coordinates[1]);
        return;
      }
      coordinates.forEach(collect);
    };

    areas.forEach((area) => {
      const geometry = area.geometry as Geometry & { coordinates?: unknown };
      collect(geometry.coordinates);
    });
    alerts.forEach((alert) => {
      lngs.push(Number(alert.lng));
      lats.push(Number(alert.lat));
    });

    if (lngs.length === 0) {
      return { longitude: 6.3, latitude: 4.85, zoom: 7.1 };
    }

    return {
      bounds: [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ] as [[number, number], [number, number]],
      fitBoundsOptions: { padding: 90 },
    };
  }, [alerts, areas]);

  const toggleSeverity = (severity: Severity) => {
    setSeverities((current) =>
      current.includes(severity) ? current.filter((item) => item !== severity) : [...current, severity],
    );
  };

  const toggleStatus = (status: AlertStatus) => {
    setStatuses((current) =>
      current.includes(status) ? current.filter((item) => item !== status) : [...current, status],
    );
  };

  const resetFilters = () => {
    setDays(90);
    setSeverities([...SEVERITIES]);
    setStatuses([...STATUSES]);
    setType("all");
    setAreaName("all");
  };

  return (
    <div className="map-page">
      <Map
        mapStyle={basemap === "satellite" ? SATELLITE_STYLE : MAP_STREETS_STYLE}
        initialViewState={initialViewState}
        reuseMaps
        attributionControl={{ compact: true }}
      >
        <NavigationControl position="bottom-right" showCompass={false} />

        <Source id="watch-areas" type="geojson" data={areasGeoJson}>
          <Layer
            id="watch-area-buffer"
            type="line"
            filter={["==", ["geometry-type"], "LineString"]}
            paint={{ "line-color": "#3FB8AF", "line-width": 16, "line-opacity": 0.13 }}
          />
          <Layer
            id="watch-area-fill"
            type="fill"
            filter={["==", ["geometry-type"], "Polygon"]}
            paint={{ "fill-color": "#3FB8AF", "fill-opacity": 0.08 }}
          />
          <Layer
            id="watch-area-line"
            type="line"
            paint={{ "line-color": "#3FB8AF", "line-width": 1.6, "line-opacity": 0.85 }}
          />
        </Source>

        {heatmap ? (
          <Source id="alert-heat" type="geojson" data={alertsGeoJson}>
            <Layer
              id="alert-heat-layer"
              type="heatmap"
              paint={{
                "heatmap-weight": ["get", "weight"],
                "heatmap-intensity": 0.7,
                "heatmap-radius": 28,
                "heatmap-opacity": 0.62,
                "heatmap-color": [
                  "interpolate",
                  ["linear"],
                  ["heatmap-density"],
                  0,
                  "rgba(14,22,38,0)",
                  0.35,
                  "#3FB8AF",
                  0.65,
                  "#E6C34A",
                  1,
                  "#E5484D",
                ],
              }}
            />
          </Source>
        ) : null}

        {filtered.map((alert) => (
          <Marker
            key={alert.id}
            longitude={Number(alert.lng)}
            latitude={Number(alert.lat)}
            anchor="center"
          >
            <button
              type="button"
              className={`alert-marker is-${alert.status}${selectedId === alert.id ? " is-selected" : ""}`}
              style={{ backgroundColor: SEVERITY_COLORS[alert.severity] }}
              onClick={() => setSelectedId(alert.id)}
              aria-label={`${TYPE_LABELS[alert.type]}, ${SEVERITY_LABELS[alert.severity]}, ${STATUS_LABELS[alert.status]}, ${formatDate(alert.detectedAt)}`}
              title={`${TYPE_LABELS[alert.type]} · ${STATUS_LABELS[alert.status]}`}
            />
          </Marker>
        ))}
      </Map>

      <div className="map-panel map-filters">
        <div className="map-filters-head">
          <h2>Filters</h2>
          <span>{filtered.length} alerts</span>
        </div>

        {hasDemoAlerts ? <p className="map-demo">Demo data</p> : null}

        <div className="filter-group">
          <span className="label">Detected</span>
          <div className="seg">
            {DAYS_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setDays(option)}
                aria-pressed={days === option}
              >
                {option} d
              </button>
            ))}
          </div>
        </div>

        <div className="filter-group">
          <span className="label">Severity</span>
          {SEVERITIES.map((severity) => (
            <label className="check" key={severity}>
              <input
                type="checkbox"
                checked={severities.includes(severity)}
                onChange={() => toggleSeverity(severity)}
              />
              <span className="legend-dot" style={{ backgroundColor: SEVERITY_COLORS[severity] }} />
              {SEVERITY_LABELS[severity]}
            </label>
          ))}
        </div>

        <div className="filter-group">
          <span className="label">Status</span>
          <div className="check-grid">
            {STATUSES.map((status) => (
              <label className="check" key={status}>
                <input
                  type="checkbox"
                  checked={statuses.includes(status)}
                  onChange={() => toggleStatus(status)}
                />
                {STATUS_LABELS[status]}
              </label>
            ))}
          </div>
        </div>

        <div className="filter-group">
          <label className="label" htmlFor="filter-type">
            Type
          </label>
          <select
            id="filter-type"
            className="map-select"
            value={type}
            onChange={(event) => setType(event.target.value as (typeof TYPE_FILTERS)[number])}
          >
            {TYPE_FILTERS.map((option) => (
              <option key={option} value={option}>
                {option === "all" ? "All types" : TYPE_LABELS[option]}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label className="label" htmlFor="filter-area">
            Watch area
          </label>
          <select
            id="filter-area"
            className="map-select"
            value={areaName}
            onChange={(event) => setAreaName(event.target.value)}
          >
            <option value="all">All areas</option>
            {areas.map((area) => (
              <option key={area.id} value={area.name}>
                {area.name}
              </option>
            ))}
          </select>
        </div>

        <button type="button" className="map-reset" onClick={resetFilters}>
          Reset filters
        </button>

        {filtered.length === 0 ? (
          <p className="empty-note" style={{ marginTop: 14 }}>
            No released alerts match these filters in the selected window.
          </p>
        ) : null}
      </div>

      <div className="map-panel map-toggles">
        <button
          type="button"
          onClick={() => setBasemap("streets")}
          aria-pressed={basemap === "streets"}
        >
          Streets
        </button>
        <button
          type="button"
          onClick={() => setBasemap("satellite")}
          aria-pressed={basemap === "satellite"}
        >
          Satellite
        </button>
        <button type="button" onClick={() => setHeatmap((value) => !value)} aria-pressed={heatmap}>
          Heatmap
        </button>
      </div>

      <div className="map-panel map-legend">
        {SEVERITIES.map((severity) => (
          <span className="legend-item" key={severity}>
            <span className="legend-dot" style={{ backgroundColor: SEVERITY_COLORS[severity] }} />
            {SEVERITY_LABELS[severity]}
          </span>
        ))}
        <span className="legend-shapes">Shape shows status · tap a pin for detail</span>
      </div>

      {selected ? (
        <aside className="map-panel map-detail" aria-label="Alert summary">
          <div className="map-detail-head">
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <span
                className="status-pill"
                style={{ color: "#0e1626", borderColor: SEVERITY_COLORS[selected.severity] }}
              >
                <span
                  className="legend-dot"
                  style={{ backgroundColor: SEVERITY_COLORS[selected.severity] }}
                />
                {SEVERITY_LABELS[selected.severity]}
              </span>
              {demoMode && selected.isDemo ? <span className="status-pill pending">Demo data</span> : null}
            </div>
            <button type="button" onClick={() => setSelectedId(null)} aria-label="Close alert panel">
              ×
            </button>
          </div>

          {selected.thumbnail ? (
            <img className="map-thumb" src={selected.thumbnail} alt="" loading="lazy" />
          ) : null}

          <p className="eyebrow" style={{ color: "#6d727b", marginTop: 16 }}>
            {TYPE_LABELS[selected.type]}
          </p>
          <h2>{selected.summary ?? TYPE_LABELS[selected.type]}</h2>

          <ul className="app-list">
            <li>
              <span>Status</span>
              <span>{STATUS_LABELS[selected.status]}</span>
            </li>
            <li>
              <span>Confidence</span>
              <span>
                {selected.confidence === null ? "—" : `${Math.round(selected.confidence * 100)}%`}
              </span>
            </li>
            <li>
              <span>Detected</span>
              <span>{formatDate(selected.detectedAt)}</span>
            </li>
            <li>
              <span>Watch area</span>
              <span>{selected.areaName ?? "—"}</span>
            </li>
            <li>
              <span>Distance to asset</span>
              <span>
                {selected.distanceToAssetM === null ? "—" : `${selected.distanceToAssetM} m`}
              </span>
            </li>
            <li>
              <span>Coordinates</span>
              <span>
                {Number(selected.lat).toFixed(4)}, {Number(selected.lng).toFixed(4)}
              </span>
            </li>
          </ul>

          <p className="map-flag">AI flag — requires human verification.</p>

          <Link href={`/app/alerts/${selected.id}`} className="btn btn-primary">
            Open alert ↗
          </Link>
        </aside>
      ) : null}

      {toast ? (
        <div className="map-toast" role="status">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Dismiss notification">
            ×
          </button>
        </div>
      ) : null}
    </div>
  );
}
