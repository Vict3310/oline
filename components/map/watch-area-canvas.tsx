"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import "@/lib/map/maplibre-worker";
import type { Feature, FeatureCollection, Geometry, Position } from "geojson";
import { useMemo, useState } from "react";
import Map, { Layer, Marker, NavigationControl, Source } from "react-map-gl/maplibre";
import {
  geometryFromPositions,
  isLineKind,
  primaryPositions,
  type AreaGeometry,
} from "@/lib/geo/geometry";
import { MAP_STREETS_STYLE } from "@/lib/map/constants";
import type { AreaKind } from "@/lib/map/types";

type Props = {
  geometry: ReturnType<typeof geometryFromPositions>;
  kind: AreaKind;
  onChange?: (geometry: ReturnType<typeof geometryFromPositions>) => void;
  height?: number;
  readOnly?: boolean;
};

const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };

function initialView(geometry: AreaGeometry | null) {
  const positions = primaryPositions(geometry).filter(
    (position): position is Position => position.length >= 2,
  );
  if (positions.length === 0) {
    return { longitude: 6.35, latitude: 4.85, zoom: 6.4 };
  }
  const lngs = positions.map((position) => position[0]!);
  const lats = positions.map((position) => position[1]!);
  return {
    bounds: [
      [Math.min(...lngs), Math.min(...lats)],
      [Math.max(...lngs), Math.max(...lats)],
    ] as [[number, number], [number, number]],
    fitBoundsOptions: { padding: 40 },
  };
}

export function WatchAreaCanvas({ geometry, kind, onChange, height = 400, readOnly = false }: Props) {
  const [view] = useState(() => initialView(geometry));
  const line = isLineKind(kind);

  const positions = useMemo(() => primaryPositions(geometry), [geometry]);
  const data = useMemo<Feature<Geometry> | FeatureCollection>(() => {
    if (!geometry) return EMPTY;
    return { type: "Feature", properties: {}, geometry };
  }, [geometry]);

  const vertices = useMemo<FeatureCollection>(
    () => ({
      type: "FeatureCollection",
      features: positions.map((position) => ({
        type: "Feature" as const,
        properties: {},
        geometry: { type: "Point" as const, coordinates: position },
      })),
    }),
    [positions],
  );

  const addPoint = (lng: number, lat: number) => {
    if (readOnly || !onChange) return;
    const next: Position[] = [...positions, [lng, lat]];
    onChange(geometryFromPositions(next, line));
  };

  const undo = () => {
    if (readOnly || !onChange) return;
    onChange(geometryFromPositions(positions.slice(0, -1), line));
  };

  return (
    <div className="area-canvas">
      <Map
        initialViewState={view}
        mapStyle={MAP_STREETS_STYLE}
        style={{ width: "100%", height }}
        cursor={readOnly ? "grab" : "crosshair"}
        onClick={(event) => addPoint(event.lngLat.lng, event.lngLat.lat)}
      >
        <NavigationControl position="top-right" showCompass={false} />

        {line ? (
          <Source id="area-shape" type="geojson" data={data}>
            <Layer
              id="area-line"
              type="line"
              paint={{ "line-color": "#0e1626", "line-width": 2.5, "line-opacity": 0.9 }}
            />
          </Source>
        ) : (
          <Source id="area-shape" type="geojson" data={data}>
            <Layer
              id="area-fill"
              type="fill"
              paint={{ "fill-color": "#3fb8af", "fill-opacity": 0.22 }}
            />
            <Layer
              id="area-outline"
              type="line"
              paint={{ "line-color": "#0e1626", "line-width": 2 }}
            />
          </Source>
        )}

        <Source id="area-vertices" type="geojson" data={vertices}>
          <Layer
            id="area-vertex-dots"
            type="circle"
            paint={{
              "circle-radius": 4,
              "circle-color": "#f3f0e9",
              "circle-stroke-color": "#0e1626",
              "circle-stroke-width": 1.5,
            }}
          />
        </Source>

        {!readOnly
          ? positions.map((position, index) => (
              <Marker
                key={`${position[0]}-${position[1]}-${index}`}
                longitude={position[0]!}
                latitude={position[1]!}
                anchor="center"
              >
                <span className="area-vertex" aria-hidden="true" />
              </Marker>
            ))
          : null}
      </Map>

      {!readOnly ? (
        <div className="area-canvas-tools">
          <span className="area-canvas-hint">
            {positions.length === 0
              ? line
                ? "Click the map to trace the corridor. Two points minimum."
                : "Click the map to outline the area. Three points minimum."
              : `${positions.length} points · ${line ? "corridor" : "polygon"}`}
          </span>
          <span className="area-canvas-buttons">
            <button type="button" onClick={undo} disabled={positions.length === 0}>
              Undo point
            </button>
            <button type="button" onClick={() => onChange?.(null)} disabled={!geometry}>
              Clear
            </button>
          </span>
        </div>
      ) : null}
    </div>
  );
}
