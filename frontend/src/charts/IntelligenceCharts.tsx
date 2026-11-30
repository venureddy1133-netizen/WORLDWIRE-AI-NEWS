import React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const TOOLTIP_STYLE = {
  backgroundColor: "#101318",
  border: "1px solid #222732",
  borderRadius: "4px",
  fontSize: "12px",
  color: "#F3F4F6",
};

export function HorizontalBarMetricChart({
  data,
  nameKey,
  valueKey,
  emptyLabel,
  barColor = "#D1D5DB",
  height = 240,
}: {
  data: Record<string, string | number>[];
  nameKey: string;
  valueKey: string;
  emptyLabel: string;
  barColor?: string;
  height?: number;
}) {
  const nonZero = data.filter((d) => Number(d[valueKey]) > 0);
  if (nonZero.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center rounded border border-dashed border-terminal-border font-mono text-xs text-terminal-subtle">
        {emptyLabel}
      </div>
    );
  }

  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={nonZero} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1E2430" horizontal={false} />
          <XAxis type="number" stroke="#6B7280" fontSize={11} allowDecimals={false} />
          <YAxis
            type="category"
            dataKey={nameKey}
            stroke="#9CA3AF"
            fontSize={11}
            width={110}
            tickLine={false}
          />
          <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
          <Bar dataKey={valueKey} fill={barColor} radius={[0, 3, 3, 0]} maxBarSize={18} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ActivityAreaChart({
  data,
  xKey,
  yKey,
  emptyLabel,
  height = 220,
}: {
  data: Record<string, string | number>[];
  xKey: string;
  yKey: string;
  emptyLabel: string;
  height?: number;
}) {
  if (data.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center rounded border border-dashed border-terminal-border font-mono text-xs text-terminal-subtle">
        {emptyLabel}
      </div>
    );
  }

  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1E2430" />
          <XAxis dataKey={xKey} stroke="#6B7280" fontSize={10} tickLine={false} />
          <YAxis stroke="#6B7280" fontSize={11} allowDecimals={false} />
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Area
            type="monotone"
            dataKey={yKey}
            stroke="#E5E7EB"
            strokeWidth={1.75}
            fill="#E5E7EB"
            fillOpacity={0.12}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
