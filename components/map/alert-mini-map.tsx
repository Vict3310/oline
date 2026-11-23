"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import "@/lib/map/maplibre-worker";
import type { Geometry } from "geojson";
import Map, { Layer, Marker, NavigationControl, Source } from "react-map-gl/maplibre";
import { MAP_STREETS_STYLE, SEVERITY_COLORS } from "@/lib/map/constants";
import type { AlertStatus, Severity } from "@/lib/map/types";

type Props = {
  lat: number;
  lng: number;
  severity: Severity;
  status: AlertStatus;
  geometry: Geometry | null;
  label: string;
};

export function AlertMiniMap({ lat, lng, severity, status, geometry, label }: Props) {
  return (
    <div className="mini-map">
      <Map
        initialViewState={{ longitude: lng, latitude: lat, zoom: 11.2 }}
        mapStyle={MAP_STREETS_STYLE}
        style={{ width: "100%", height: 260 }}
      >
        <NavigationControl position="top-right" showCompass={false} />

        {geometry ? (
          <Source
            id="alert-asset"
            type="geojson"
            data={{ type: "Feature", properties: {}, geometry }}
          >
            <Layer
              id="alert-asset-line"
              type="line"
              paint={{
                "line-color": "#0e1626",
                "line-width": 1.4,
                "line-opacity": 0.75,
                "line-dasharray": [2, 1],
              }}
            />
          </Source>
        ) : null}

        <Marker longitude={lng} latitude={lat} anchor="center">
          <span
            className={`alert-marker alert-marker-pin is-${status}`}
            style={{ backgroundColor: SEVERITY_COLORS[severity] }}
            title={label}
          />
        </Marker>
      </Map>
    </div>
  );
}
