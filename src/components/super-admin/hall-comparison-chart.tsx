"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { HallComparisonRow } from "@/lib/admin-data";

interface HallComparisonChartProps {
  halls: HallComparisonRow[];
}

export function HallComparisonChart({ halls }: HallComparisonChartProps) {
  const hasLogs = halls.some((h) => h.meals_logged > 0);

  if (!hasLogs) {
    return (
      <div className="flex h-72 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-500">
        No waste logs recorded across dining halls yet.
      </div>
    );
  }

  return (
    <div className="h-72 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={halls}
          margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis
            dataKey="hall_name"
            tick={{ fontSize: 12, fill: "#334155" }}
            tickLine={false}
          />
          <YAxis
            tick={{ fontSize: 12, fill: "#475569" }}
            unit="%"
            tickLine={false}
          />
          <Tooltip
            formatter={(value) => {
              if (typeof value === "number") {
                return [`${value.toFixed(2)}%`, "Weighted Waste %"];
              }
              return ["0%", "Weighted Waste %"];
            }}
            contentStyle={{
              borderRadius: "0.75rem",
              border: "1px solid #e2e8f0",
              fontSize: "12px",
            }}
          />
          <Bar
            dataKey="waste_pct"
            fill="#059669"
            radius={[6, 6, 0, 0]}
            barSize={48}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
