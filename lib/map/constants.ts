import type { AlertStatus, AlertType, Severity } from "@/lib/map/types";

export const SEVERITIES: Severity[] = ["critical", "high", "medium", "low"];

export const SEVERITY_LABELS: Record<Severity, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};

/** Status colours come from the brand status palette in §3. */
export const SEVERITY_COLORS: Record<Severity, string> = {
  critical: "#E5484D",
  high: "#F2A93B",
  medium: "#E6C34A",
  low: "#3FB8AF",
};

export const STATUSES: AlertStatus[] = ["new", "under_review", "confirmed", "false_alarm", "resolved"];

export const STATUS_LABELS: Record<AlertStatus, string> = {
  new: "New",
  under_review: "Under review",
  confirmed: "Confirmed",
  false_alarm: "False alarm",
  resolved: "Resolved",
};

export const ALERT_TYPES: AlertType[] = [
  "illegal_refinery",
  "pipeline_tap",
  "oil_spill",
  "vessel_cluster",
  "clearing",
  "heat_anomaly",
  "other",
];

export const TYPE_LABELS: Record<AlertType, string> = {
  illegal_refinery: "Illegal refinery",
  pipeline_tap: "Pipeline tap",
  oil_spill: "Oil spill",
  vessel_cluster: "Vessel cluster",
  clearing: "Clearing",
  heat_anomaly: "Heat anomaly",
  other: "Other",
};

export const DAYS_OPTIONS = [7, 30, 90] as const;

/** Default vector basemap; override with NEXT_PUBLIC_MAP_STYLE_URL. */
export const MAP_STREETS_STYLE =
  process.env.NEXT_PUBLIC_MAP_STYLE_URL ?? "https://tiles.openfreemap.org/styles/liberty";
