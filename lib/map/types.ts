import type { Geometry } from "geojson";

export type Severity = "critical" | "high" | "medium" | "low";

export type AlertStatus = "new" | "under_review" | "confirmed" | "false_alarm" | "resolved";

export type AlertType =
  | "illegal_refinery"
  | "pipeline_tap"
  | "oil_spill"
  | "vessel_cluster"
  | "clearing"
  | "heat_anomaly"
  | "other";

export type AreaKind = "pipeline_corridor" | "zone" | "facility";

export type MapAlert = {
  id: string;
  type: AlertType;
  severity: Severity;
  status: AlertStatus;
  confidence: number | null;
  summary: string | null;
  detectedAt: string;
  distanceToAssetM: number | null;
  lat: number;
  lng: number;
  areaName: string | null;
  thumbnail: string | null;
  isDemo: boolean;
};

export type MapArea = {
  id: string;
  name: string;
  kind: AreaKind;
  bufferM: number | null;
  lengthKm: number | null;
  areaKm2: number | null;
  geometry: Geometry;
};

export type MapDataset = {
  alerts: MapAlert[];
  areas: MapArea[];
};
