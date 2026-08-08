import type { TrendSeries } from "../../api";

const ORDER = ["revenue", "profit_total", "gross_margin", "cash", "debt_ratio"];

export function getMobileTrendOptions(trends: TrendSeries[]) {
  return [...trends]
    .filter((trend) => ORDER.includes(trend.key))
    .sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key));
}

function format(value: number | null, unit: string) {
  if (value === null) return "—";
  if (unit === "%") return `${value.toFixed(1)}%`;
  return `${value.toFixed(1)} ${unit}`.trim();
}

export function buildMobileTrendSummary(trend: TrendSeries) {
  const points = trend.points.filter((point): point is typeof point & { value: number } => point.value !== null);
  const values = points.map((point) => point.value);
  const latest = points[points.length - 1];
  return {
    latest: format(latest?.value ?? null, trend.unit),
    peak: format(values.length ? Math.max(...values) : null, trend.unit),
    low: format(values.length ? Math.min(...values) : null, trend.unit),
    range: points.length ? `${points[0].period_key} 至 ${latest.period_key}` : "暂无可绘制数据",
  };
}
