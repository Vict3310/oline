import type { AreaKind } from "@/lib/map/types";

export const AREA_KINDS: AreaKind[] = ["pipeline_corridor", "zone", "facility"];

export const AREA_KIND_LABELS: Record<AreaKind, string> = {
  pipeline_corridor: "Pipeline corridor",
  zone: "Monitoring zone",
  facility: "Facility",
};

export const AREA_KIND_HINTS: Record<AreaKind, string> = {
  pipeline_corridor: "Draw or import the centre line. A buffer is applied to either side.",
  zone: "Draw or import a polygon around the area you want scanned.",
  facility: "Draw or import the facility boundary polygon.",
};

export const MIN_BUFFER_M = 50;
export const MAX_BUFFER_M = 5000;
export const DEFAULT_BUFFER_M = 500;

export const SCAN_FREQUENCIES = [
  { value: 1, label: "Daily" },
  { value: 3, label: "Every 3 days" },
  { value: 7, label: "Weekly" },
  { value: 14, label: "Every 2 weeks" },
  { value: 30, label: "Monthly" },
];
