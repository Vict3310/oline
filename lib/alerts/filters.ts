import { ALERT_TYPES, SEVERITIES, STATUSES } from "@/lib/map/constants";
import type { AlertStatus, AlertType, Severity } from "@/lib/map/types";

export const ALERT_PAGE_SIZE = 25;

export type AlertDays = 7 | 30 | 90 | "all";

export type AlertSortKey =
  | "detected_at"
  | "severity"
  | "confidence"
  | "distance_to_asset_m"
  | "status"
  | "type";

export type SortDirection = "asc" | "desc";

export type AlertFilters = {
  days: AlertDays;
  severity: Severity | "all";
  type: AlertType | "all";
  status: AlertStatus | "all";
  area: string | null;
};

export type AlertQuery = {
  filters: AlertFilters;
  sort: AlertSortKey;
  dir: SortDirection;
  page: number;
};

export const SORT_COLUMNS: { key: AlertSortKey; label: string }[] = [
  { key: "detected_at", label: "Detected" },
  { key: "type", label: "Type" },
  { key: "severity", label: "Severity" },
  { key: "confidence", label: "Confidence" },
  { key: "status", label: "Status" },
  { key: "distance_to_asset_m", label: "Distance" },
];

export const DAY_OPTIONS: { value: AlertDays; label: string }[] = [
  { value: 7, label: "Last 7 days" },
  { value: 30, label: "Last 30 days" },
  { value: 90, label: "Last 90 days" },
  { value: "all", label: "All time" },
];

const DAY_VALUES: AlertDays[] = [7, 30, 90, "all"];

type ParamValue = string | string[] | undefined;

function first(value: ParamValue): string | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function oneOf<T extends string>(value: string | null, allowed: readonly T[]): T | null {
  if (!value) return null;
  return (allowed as readonly string[]).includes(value) ? (value as T) : null;
}

export function parseAlertQuery(params: Record<string, ParamValue>): AlertQuery {
  const daysRaw = first(params.days);
  const days = DAY_VALUES.find((option) => String(option) === daysRaw) ?? "all";

  const pageRaw = Number(first(params.page));
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;

  const areaRaw = first(params.area);

  return {
    filters: {
      days,
      severity: oneOf(first(params.severity), SEVERITIES) ?? "all",
      type: oneOf(first(params.type), ALERT_TYPES) ?? "all",
      status: oneOf(first(params.status), STATUSES) ?? "all",
      area: areaRaw && areaRaw.length > 0 ? areaRaw : null,
    },
    sort: oneOf(first(params.sort), SORT_COLUMNS.map((column) => column.key)) ?? "detected_at",
    dir: first(params.dir) === "asc" ? "asc" : "desc",
    page,
  };
}

/** Oldest detection date to include, or null for "all time". */
export function alertSince(filters: AlertFilters): string | null {
  if (filters.days === "all") return null;
  return new Date(Date.now() - filters.days * 24 * 60 * 60 * 1000).toISOString();
}

export function alertQueryString(
  query: Pick<AlertQuery, "filters" | "sort" | "dir"> & { page?: number },
): string {
  const params = new URLSearchParams();
  const { filters } = query;

  if (filters.days !== "all") params.set("days", String(filters.days));
  if (filters.severity !== "all") params.set("severity", filters.severity);
  if (filters.type !== "all") params.set("type", filters.type);
  if (filters.status !== "all") params.set("status", filters.status);
  if (filters.area) params.set("area", filters.area);
  if (query.sort !== "detected_at") params.set("sort", query.sort);
  if (query.dir !== "desc") params.set("dir", query.dir);
  if ((query.page ?? 1) > 1) params.set("page", String(query.page));

  return params.toString();
}

export function alertsHref(query: AlertQuery): string {
  const suffix = alertQueryString(query);
  return suffix ? `/app/alerts?${suffix}` : "/app/alerts";
}
