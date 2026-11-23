import { SEVERITY_LABELS, STATUS_LABELS, TYPE_LABELS } from "@/lib/map/constants";
import type { AlertStatus, AlertType, Severity } from "@/lib/map/types";

export type AlertCsvRow = {
  id: string;
  type: AlertType;
  severity: Severity;
  status: AlertStatus;
  confidence: number | null;
  areaName: string | null;
  distanceToAssetM: number | null;
  detectedAt: string;
  isDemo: boolean;
};

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

function csvCell(value: string | number | boolean | null): string {
  if (value === null) return "";
  let text = String(value);
  // A leading =, +, - or @ makes spreadsheet software treat the cell as a
  // formula. Prefixing an apostrophe keeps it as text.
  if (FORMULA_PREFIX.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function toCsv(rows: readonly (readonly (string | number | boolean | null)[])[]): string {
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

export function alertRowsToCsv(rows: AlertCsvRow[]): string {
  const header = [
    "Alert ID",
    "Type",
    "Severity",
    "Confidence %",
    "Status",
    "Watch area",
    "Distance to asset (m)",
    "Detected at",
    "Demo data",
  ];

  const body = rows.map((row) => [
    row.id,
    TYPE_LABELS[row.type],
    SEVERITY_LABELS[row.severity],
    row.confidence === null ? null : Math.round(row.confidence * 100),
    STATUS_LABELS[row.status],
    row.areaName,
    row.distanceToAssetM,
    row.detectedAt,
    row.isDemo ? "yes" : "no",
  ]);

  return toCsv([header, ...body]);
}
