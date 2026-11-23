import type { Metadata } from "next";
import Link from "next/link";
import {
  ALERT_PAGE_SIZE,
  DAY_OPTIONS,
  alertQueryString,
  alertSince,
  alertsHref,
  parseAlertQuery,
  SORT_COLUMNS,
  type AlertQuery,
  type AlertSortKey,
} from "@/lib/alerts/filters";
import { requireWorkspace } from "@/lib/auth/session";
import {
  ALERT_TYPES,
  SEVERITIES,
  SEVERITY_COLORS,
  SEVERITY_LABELS,
  STATUSES,
  STATUS_LABELS,
  TYPE_LABELS,
} from "@/lib/map/constants";
import type { AlertStatus, AlertType, Severity } from "@/lib/map/types";
import { createServerSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Alerts",
  robots: { index: false, follow: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

type AlertListRow = {
  id: string;
  type: AlertType;
  severity: Severity;
  status: AlertStatus;
  confidence: number | string | null;
  summary: string | null;
  detected_at: string;
  distance_to_asset_m: number | null;
  area_id: string | null;
  is_demo: boolean;
};

type AreaRow = { id: string; name: string };

const ALERT_COLUMNS =
  "id, type, severity, status, confidence, summary, detected_at, distance_to_asset_m, area_id, is_demo";

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-NG", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function sortHref(query: AlertQuery, column: AlertSortKey): string {
  const dir = query.sort === column && query.dir === "desc" ? "asc" : "desc";
  return alertsHref({ ...query, sort: column, dir, page: 1 });
}

function pageHref(query: AlertQuery, page: number): string {
  return alertsHref({ ...query, page });
}

export default async function AlertsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const query = parseAlertQuery(params);
  const { organisation } = await requireWorkspace("/app/alerts");
  const supabase = await createServerSupabase();

  if (!supabase) {
    return (
      <div className="workspace-main">
        <div className="container">
          <div className="workspace-head">
            <div>
              <span className="eyebrow">Workspace / Alerts</span>
              <h1 className="display">Alerts</h1>
            </div>
          </div>
          <div className="panel">
            <h2>Connect Supabase to load alerts</h2>
            <p className="panel-sub">
              Alerts are read from your organisation&apos;s released detections. Add
              NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local, restart the
              server, then apply the migrations and run <code>npm run seed</code>.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const { filters, sort, dir, page } = query;

  const { data: areaData } = await supabase
    .from("watch_area_shapes")
    .select("id, name")
    .eq("org_id", organisation.id)
    .order("name", { ascending: true });

  const areas = (areaData as AreaRow[] | null) ?? [];

  let builder = supabase
    .from("alert_map_points")
    .select(ALERT_COLUMNS, { count: "exact" })
    .eq("org_id", organisation.id);

  const since = alertSince(filters);
  if (since) builder = builder.gte("detected_at", since);
  if (filters.severity !== "all") builder = builder.eq("severity", filters.severity);
  if (filters.type !== "all") builder = builder.eq("type", filters.type);
  if (filters.status !== "all") builder = builder.eq("status", filters.status);
  if (filters.area) builder = builder.eq("area_id", filters.area);

  const from = (page - 1) * ALERT_PAGE_SIZE;
  const { data, count, error } = await builder
    .order(sort, { ascending: dir === "asc" })
    .range(from, from + ALERT_PAGE_SIZE - 1);

  if (error) console.error("[oline] could not load alerts", error);

  const rows = (data as AlertListRow[] | null) ?? [];
  const total = count ?? rows.length;
  const totalPages = Math.max(1, Math.ceil(total / ALERT_PAGE_SIZE));
  const demoMode = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
  const exportHref = `/app/alerts/export?${alertQueryString({ filters, sort, dir })}`;

  return (
    <div className="workspace-main">
      <div className="container">
        <div className="workspace-head">
          <div>
            <span className="eyebrow">Workspace / Alerts</span>
            <h1 className="display">Alerts</h1>
          </div>
          <Link href={exportHref} className="btn" prefetch={false}>
            Export CSV
          </Link>
        </div>

        <div className="alert-toolbar">
          <form className="alert-filters" method="get" action="/app/alerts">
            <input type="hidden" name="sort" value={sort} />
            <input type="hidden" name="dir" value={dir} />

            <div className="filter-group">
              <label className="label" htmlFor="filter-days">
                Date range
              </label>
              <select
                id="filter-days"
                name="days"
                className="map-select"
                defaultValue={String(filters.days)}
              >
                {DAY_OPTIONS.map((option) => (
                  <option key={option.value} value={String(option.value)}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-group">
              <label className="label" htmlFor="filter-severity">
                Severity
              </label>
              <select
                id="filter-severity"
                name="severity"
                className="map-select"
                defaultValue={filters.severity}
              >
                <option value="all">All severities</option>
                {SEVERITIES.map((severity) => (
                  <option key={severity} value={severity}>
                    {SEVERITY_LABELS[severity]}
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-group">
              <label className="label" htmlFor="filter-type">
                Type
              </label>
              <select
                id="filter-type"
                name="type"
                className="map-select"
                defaultValue={filters.type}
              >
                <option value="all">All types</option>
                {ALERT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {TYPE_LABELS[type]}
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-group">
              <label className="label" htmlFor="filter-status">
                Status
              </label>
              <select
                id="filter-status"
                name="status"
                className="map-select"
                defaultValue={filters.status}
              >
                <option value="all">All statuses</option>
                {STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {STATUS_LABELS[status]}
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
                name="area"
                className="map-select"
                defaultValue={filters.area ?? ""}
              >
                <option value="">All areas</option>
                {areas.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.name}
                  </option>
                ))}
              </select>
            </div>

            <button type="submit" className="btn btn-primary alert-filter-apply">
              Apply
            </button>
            <Link href="/app/alerts" className="alert-filter-reset">
              Reset
            </Link>
          </form>
        </div>

        {error ? (
          <p className="alert-action-msg is-error">
            Alerts could not be loaded. Check that migrations 0001–0004 are applied.
          </p>
        ) : null}

        {rows.length === 0 ? (
          <div className="panel">
            <h2>No alerts match</h2>
            <p className="panel-sub">
              Nothing in your organisation matches these filters. Alerts appear here after an Oline
              analyst releases them.
            </p>
            <Link href="/app/alerts" className="btn">
              Clear filters
            </Link>
          </div>
        ) : (
          <div className="alert-table-wrap">
            <table className="alert-table">
              <thead>
                <tr>
                  <th scope="col">Alert</th>
                  {SORT_COLUMNS.map((column) => (
                    <th
                      key={column.key}
                      scope="col"
                      className={column.key === "distance_to_asset_m" ? "num" : undefined}
                      aria-sort={
                        sort === column.key
                          ? dir === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                    >
                      <Link href={sortHref(query, column.key)}>
                        {column.label}
                        {sort === column.key ? (
                          <span className="sort-mark">{dir === "asc" ? " ↑" : " ↓"}</span>
                        ) : null}
                      </Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td className="alert-id">
                      <Link href={`/app/alerts/${row.id}`}>#{row.id.slice(0, 8)}</Link>
                      {demoMode && row.is_demo ? (
                        <span className="alert-demo-tag">Demo</span>
                      ) : null}
                      {row.summary ? (
                        <span className="alert-row-summary">{row.summary}</span>
                      ) : null}
                    </td>
                    {SORT_COLUMNS.map((column) => {
                      if (column.key === "detected_at") {
                        return (
                          <td key={column.key} className="nowrap">
                            {formatDate(row.detected_at)}
                          </td>
                        );
                      }
                      if (column.key === "type") {
                        return <td key={column.key}>{TYPE_LABELS[row.type]}</td>;
                      }
                      if (column.key === "severity") {
                        return (
                          <td key={column.key}>
                            <span className="alert-sev">
                              <span
                                className="legend-dot"
                                style={{ backgroundColor: SEVERITY_COLORS[row.severity] }}
                              />
                              {SEVERITY_LABELS[row.severity]}
                            </span>
                          </td>
                        );
                      }
                      if (column.key === "confidence") {
                        return (
                          <td key={column.key} className="nowrap">
                            {row.confidence === null
                              ? "—"
                              : `${Math.round(Number(row.confidence) * 100)}%`}
                          </td>
                        );
                      }
                      if (column.key === "status") {
                        return (
                          <td key={column.key}>
                            <span className="alert-status">
                              <span
                                className={`alert-status-mark is-${row.status}`}
                                aria-hidden="true"
                              />
                              {STATUS_LABELS[row.status]}
                            </span>
                          </td>
                        );
                      }
                      return (
                        <td key={column.key} className="num">
                          {row.distance_to_asset_m === null
                            ? "—"
                            : `${row.distance_to_asset_m} m`}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="alert-count">
          {total === 0
            ? "No alerts"
            : `Showing ${from + 1}–${Math.min(from + ALERT_PAGE_SIZE, total)} of ${total}`}
        </p>

        {totalPages > 1 ? (
          <div className="alert-pagination">
            <div className="pages">
              {page > 1 ? (
                <Link href={pageHref(query, page - 1)}>← Previous</Link>
              ) : (
                <span className="disabled">← Previous</span>
              )}
              {page < totalPages ? (
                <Link href={pageHref(query, page + 1)}>Next →</Link>
              ) : (
                <span className="disabled">Next →</span>
              )}
            </div>
            <span className="alert-count" style={{ margin: 0 }}>
              Page {page} of {totalPages}
            </span>
          </div>
        ) : null}

        <p className="empty-note" style={{ marginTop: 24 }}>
          Unverified alerts are AI flags, not confirmed incidents. Every row shows the human
          verification status recorded on the alert.
        </p>
      </div>
    </div>
  );
}
