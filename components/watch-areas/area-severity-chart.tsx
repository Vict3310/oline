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
import { SEVERITY_COLORS, SEVERITY_LABELS } from "@/lib/map/constants";
import type { Severity } from "@/lib/map/types";
import type { WeeklySeverity } from "@/lib/watch-areas/load";

const SERIES: Severity[] = ["critical", "high", "medium", "low"];

export function AreaSeverityChart({ data }: { data: WeeklySeverity[] }) {
  const total = data.reduce((sum, week) => sum + week.total, 0);

  if (total === 0) {
    return (
      <p className="empty-note">
        No released alerts in this area in the last 12 weeks. The chart fills in as detections are
        verified and released.
      </p>
    );
  }

  return (
    <div className="area-chart">
      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -18 }}>
          <CartesianGrid stroke="rgba(14,22,38,0.12)" vertical={false} />
          <XAxis
            dataKey="week"
            tick={{ fontSize: 10, fill: "#6d727b" }}
            axisLine={{ stroke: "rgba(14,22,38,0.18)" }}
            tickLine={false}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fontSize: 10, fill: "#6d727b" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              background: "#0e1626",
              border: 0,
              borderRadius: 0,
              color: "#f3f0e9",
              fontSize: 11,
            }}
            labelStyle={{ color: "#c9c6bd", fontSize: 10, letterSpacing: "0.08em" }}
          />
          <Legend
            wrapperStyle={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.08em" }}
            iconSize={8}
          />
          {SERIES.map((severity) => (
            <Bar
              key={severity}
              dataKey={severity}
              name={SEVERITY_LABELS[severity]}
              stackId="alerts"
              fill={SEVERITY_COLORS[severity]}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
