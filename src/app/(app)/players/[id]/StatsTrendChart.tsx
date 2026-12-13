"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { StatFormat } from "@/lib/players/config";
import { formatStat } from "@/lib/players/format";

type Point = { season: string; value: number };

/**
 * Bar chart of one stat over seasons. Colors come from theme tokens via CSS variables.
 * The same numbers are in the season table below, so screen readers get a text summary.
 */
export default function StatsTrendChart({
  data,
  label,
  format,
}: {
  data: Point[];
  label: string;
  format: StatFormat;
}) {
  const summary = `${label} by season: ${data.map((d) => `${d.season}, ${formatStat(d.value, format)}`).join("; ")}`;

  return (
    <figure role="img" aria-label={summary} className="h-48 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 8, right: 8, bottom: 0, left: -8 }}
          accessibilityLayer={false}
        >
          <CartesianGrid vertical={false} stroke="var(--color-line)" />
          <XAxis
            dataKey="season"
            tickLine={false}
            axisLine={{ stroke: "var(--color-line)" }}
            tick={{ fill: "var(--color-fg-muted)", fontSize: 12 }}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={48}
            tick={{ fill: "var(--color-fg-muted)", fontSize: 12 }}
            tickFormatter={(v: number) => formatStat(v, format)}
          />
          <Tooltip
            cursor={{ fill: "var(--color-raised)" }}
            formatter={(v) => [formatStat(Number(v), format), label]}
            contentStyle={{
              background: "var(--color-overlay)",
              border: "1px solid var(--color-line-strong)",
              borderRadius: 6,
              fontSize: 12,
            }}
            labelStyle={{ color: "var(--color-fg)" }}
            itemStyle={{ color: "var(--color-fg-muted)" }}
          />
          <Bar
            dataKey="value"
            fill="var(--color-accent)"
            radius={[3, 3, 0, 0]}
            maxBarSize={48}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}
