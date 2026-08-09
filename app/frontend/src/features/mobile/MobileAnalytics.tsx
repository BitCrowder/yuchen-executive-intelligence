import { Bot, CircleAlert, LineChart } from "lucide-react";
import { useEffect, useState } from "react";
import type { DashboardOverviewResponse } from "../../api";
import { MiniTrendChart } from "../charts/MiniTrendChart";
import { buildMobileTrendSummary, getMobileTrendOptions } from "./analyticsModel";

const METRIC_RISK_ALIASES: Record<string, string[]> = {
  profit: ["profit", "profit_total"],
  profit_total: ["profit", "profit_total"],
};

export function isRiskCompatibleWithMetric(riskKey: string, metricKey: string) {
  const compatibleKeys = METRIC_RISK_ALIASES[metricKey] ?? [metricKey];
  return compatibleKeys.includes(riskKey);
}

export function MobileAnalytics({
  overview,
  onOpenAi,
}: {
  overview: DashboardOverviewResponse | null;
  onOpenAi: () => void;
}) {
  const options = getMobileTrendOptions(overview?.trends ?? []);
  const [selectedKey, setSelectedKey] = useState(options[0]?.key ?? "");
  const selected = options.find((trend) => trend.key === selectedKey) ?? options[0] ?? null;
  const summary = selected ? buildMobileTrendSummary(selected) : null;
  const risk = selected
    ? overview?.risk_signals.find((item) => isRiskCompatibleWithMetric(item.key, selected.key)) ?? null
    : null;

  useEffect(() => {
    if (options.length && !options.some((item) => item.key === selectedKey)) setSelectedKey(options[0].key);
  }, [options, selectedKey]);

  return (
    <div className="mobile-ledger-page mobile-analytics">
      <div className="mobile-analysis-filters" aria-label="分析指标">
        {options.map((trend) => (
          <button
            type="button"
            key={trend.key}
            aria-pressed={selected?.key === trend.key}
            onClick={() => setSelectedKey(trend.key)}
          >
            {trend.label}
          </button>
        ))}
      </div>
      {selected && summary ? (
        <section className="mobile-analysis-chart">
          <header>
            <span>
              <small>{selected.label}</small>
              <strong>{summary.latest}</strong>
            </span>
            <LineChart size={19} />
          </header>
          <MiniTrendChart key={selected.key} points={selected.points} unit={selected.unit} />
          <div className="mobile-analysis-legend">
            <span>范围 {summary.range}</span>
            <span>峰值 {summary.peak}</span>
            <span>低点 {summary.low}</span>
          </div>
        </section>
      ) : (
        <section className="mobile-analysis-empty">暂无可绘制的经营趋势。</section>
      )}
      <section className="mobile-analysis-note">
        <CircleAlert size={19} />
        <span>
          <b>{risk?.title ?? (selected ? `${selected.label}分析结论` : "本期分析结论")}</b>
          <p>{risk?.detail ?? overview?.management_summary[0] ?? "数据不足，先到数据中心核对报表。"}</p>
        </span>
      </section>
      <button className="mobile-analysis-ai" type="button" onClick={onOpenAi}>
        <Bot size={18} />让 AI 解读这项趋势
      </button>
    </div>
  );
}
