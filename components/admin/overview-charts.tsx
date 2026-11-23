"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { DEMO_STATUSES, DEMO_STATUS_LABELS, type DemoStatus } from "@/lib/admin/constants";
import type { OverviewDay } from "@/lib/admin/load";

const TOOLTIP = {
  background: "#0e1626",
  border: 0,
  borderRadius: 0,
  color: "#f3f0e9",
  fontSize: 11,
};

export function AlertVolumeChart({ data }: { data: OverviewDay[] }) {
  const total = data.reduce((sum, day) => sum + day.released + day.pending, 0);

  return (
    <div className="admin-chart">
      <ResponsiveContainer width="100%" height={250}>
        <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
          <CartesianGrid stroke="rgba(14,22,38,0.12)" vertical={false} />
          <XAxis
            dataKey="day"
            tick={{ fontSize: 10, fill: "#6d727b" }}
            axisLine={{ stroke: "rgba(14,22,38,0.18)" }}
            tickLine={false}
            interval={1}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fontSize: 10, fill: "#6d727b" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip contentStyle={TOOLTIP} labelStyle={{ color: "#c9c6bd", fontSize: 10 }} />
          <Legend
            wrapperStyle={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.08em" }}
            iconSize={8}
          />
          <Bar dataKey="released" name="Released" stackId="alerts" fill="#3FB8AF" />
          <Bar dataKey="pending" name="Pending QA" stackId="alerts" fill="#F2A93B" />
        </BarChart>
      </ResponsiveContainer>
      {total === 0 ? <p className="empty-note">No detections in the last 14 days.</p> : null}
    </div>
  );
}

export function DemoPipelineChart({ data }: { data: Record<DemoStatus, number> }) {
  const rows = DEMO_STATUSES.map((status) => ({
    status: DEMO_STATUS_LABELS[status],
    count: data[status],
  }));
  const total = rows.reduce((sum, row) => sum + row.count, 0);

  if (total === 0) {
    return <p className="empty-note">No demo requests yet.</p>;
  }

  return (
    <div className="admin-chart">
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 8 }}>
          <CartesianGrid stroke="rgba(14,22,38,0.12)" horizontal={false} />
          <XAxis
            type="number"
            allowDecimals={false}
            tick={{ fontSize: 10, fill: "#6d727b" }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="status"
            width={76}
            tick={{ fontSize: 10, fill: "#6d727b" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip contentStyle={TOOLTIP} />
          <Bar dataKey="count" name="Requests" fill="#0E1626" radius={0} barSize={14} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
