"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, TrendingDown } from "lucide-react";
import type { DailyWastePoint, DishWastePoint } from "@/lib/admin-data";

interface AdminChartsProps {
  dailyTrend: DailyWastePoint[];
  topDishes: DishWastePoint[];
}

export function AdminCharts({ dailyTrend, topDishes }: AdminChartsProps) {
  const hasDailyLogs = dailyTrend.some((d) => d.waste_pct !== null);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* Chart 1: Daily Weighted Waste % Trend (Last 7 Days) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 min-w-0">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <TrendingDown className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">
              Daily Waste % Trend (Last 7 Days)
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Weighted by total prepared kg (SUM wasted ÷ SUM prepared).
          </p>
        </div>

        {!hasDailyLogs ? (
          <div className="flex h-72 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-500">
            No waste logs recorded in the last 7 days.
          </div>
        ) : (
          <div className="h-72 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={dailyTrend}
                margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: "#475569" }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: "#475569" }}
                  tickLine={false}
                  unit="%"
                  domain={[0, "auto"]}
                />
                <Tooltip
                  formatter={(value) => {
                    if (typeof value === "number") {
                      return [`${value.toFixed(2)}%`, "Waste %"];
                    }
                    return ["No logs", "Waste %"];
                  }}
                  contentStyle={{
                    borderRadius: "0.75rem",
                    border: "1px solid #e2e8f0",
                    fontSize: "12px",
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="waste_pct"
                  stroke="#059669"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: "#059669" }}
                  activeDot={{ r: 6 }}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Chart 2: Top 5 Dishes by Waste % */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 min-w-0">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-amber-600" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">
              Top 5 Dishes by Waste %
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Highest weighted waste dishes logged in the last 7 days.
          </p>
        </div>

        {topDishes.length === 0 ? (
          <div className="flex h-72 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-500">
            Log waste on completed meals to rank dishes.
          </div>
        ) : (
          <div className="h-72 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topDishes}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 8, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 12, fill: "#475569" }}
                  unit="%"
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="dish"
                  width={130}
                  tick={{ fontSize: 11, fill: "#334155" }}
                  tickLine={false}
                  tickFormatter={(val: string) =>
                    val.length > 18 ? `${val.slice(0, 17)}…` : val
                  }
                />
                <Tooltip
                  formatter={(value) => {
                    if (typeof value === "number") {
                      return [`${value.toFixed(2)}%`, "Waste %"];
                    }
                    return ["0%", "Waste %"];
                  }}
                  contentStyle={{
                    borderRadius: "0.75rem",
                    border: "1px solid #e2e8f0",
                    fontSize: "12px",
                  }}
                />
                <Bar
                  dataKey="waste_pct"
                  fill="#d97706"
                  radius={[0, 6, 6, 0]}
                  barSize={24}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </div>
  );
}
