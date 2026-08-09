// @ts-expect-error -- Vitest runs in Node; the browser-only frontend tsconfig intentionally omits Node types.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { DashboardOverviewResponse } from "../../api";
import { MobileAnalytics } from "./MobileAnalytics";

const mobileCss = readFileSync(new URL("./mobile.css", import.meta.url), "utf8");

function ruleBody(selector: string) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return mobileCss.match(new RegExp(`${escaped} \\{([^}]*)\\}`))?.[1] ?? "";
}

const overview = {
  latest_period: "2026-06",
  latest_metric: null,
  period_metrics: [],
  report_coverage_note: null,
  kpis: [],
  trends: [
    {
      key: "gross_margin",
      label: "毛利率",
      unit: "%",
      points: [
        { period_key: "2026-05", value: 31.6 },
        { period_key: "2026-06", value: 31.2 },
      ],
    },
    {
      key: "revenue",
      label: "营收",
      unit: "万元",
      points: [
        { period_key: "2026-05", value: 900 },
        { period_key: "2026-06", value: 943.5 },
      ],
    },
  ],
  risk_signals: [
    {
      key: "revenue",
      level: "warning",
      title: "营收变化需要复核",
      detail: "核对本月收入的客户与产品结构。",
      evidence: "本月营收 943.5 万元",
      action: "复核前五大客户。",
    },
  ],
  management_summary: ["保持对毛利率的连续跟踪。"],
  data_quality_summary: "数据完整",
} satisfies DashboardOverviewResponse;

describe("MobileAnalytics", () => {
  it("keeps every analytics filter at least 44px tall", () => {
    const filterRule = ruleBody(".mobile-analysis-filters button");
    const filterContainerRule = ruleBody(".mobile-analysis-filters");
    const analyticsPageRule = ruleBody(".mobile-analytics");
    const minHeight = Number(filterRule.match(/min-height:\s*(\d+)px/)?.[1] ?? 0);

    expect(minHeight).toBeGreaterThanOrEqual(44);
    expect(filterRule).toContain("flex: 0 0 auto;");
    expect(filterContainerRule).toContain("width: 100%;");
    expect(filterContainerRule).toContain("max-width: 100%;");
    expect(filterContainerRule).toContain("overflow-x: auto;");
    expect(analyticsPageRule).toContain("max-width: 100%;");
    expect(mobileCss).toMatch(/html,[\s\S]*#root \{[\s\S]*overflow-x: clip;/);
  });

  it("keeps the full chart pointer surface touch-native", () => {
    expect(ruleBody(".mobile-analysis-chart .mini-chart-pointer-surface")).toContain("touch-action: manipulation;");
    expect(mobileCss).not.toContain(".mobile-analysis-chart .mini-chart-hit-area");
  });

  it("renders the approved summary hierarchy from API-derived trends", () => {
    const html = renderToStaticMarkup(<MobileAnalytics overview={overview} onOpenAi={() => undefined} />);

    expect(html.indexOf("营收")).toBeLessThan(html.indexOf("毛利率"));
    expect(html).toContain('aria-label="分析指标"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain("范围 2026-05 至 2026-06");
    expect(html).toContain("峰值 943.5 万元");
    expect(html).toContain("低点 900.0 万元");
    expect(html).toContain("营收变化需要复核");
    expect(html).toContain("核对本月收入的客户与产品结构。");
    expect(html).toContain("让 AI 解读这项趋势");
  });

  it("shows an honest empty state without inventing a conclusion", () => {
    const html = renderToStaticMarkup(
      <MobileAnalytics overview={{ ...overview, trends: [], risk_signals: [], management_summary: [] }} onOpenAi={() => undefined} />,
    );

    expect(html).toContain("暂无可绘制的经营趋势。");
    expect(html).toContain("数据不足，先到数据中心核对报表。");
  });

  it("matches only risks compatible with the selected metric aliases", () => {
    const aliasOverview = {
      ...overview,
      trends: [
        { key: "profit_total", label: "利润", unit: "万元", points: [{ period_key: "2026-05", value: 80 }, { period_key: "2026-06", value: 90 }] },
      ],
      risk_signals: [
        { key: "inventory", level: "warning" as const, title: "库存风险", detail: "库存风险详情", evidence: "库存", action: "核对库存" },
        { key: "profit", level: "warning" as const, title: "利润风险", detail: "利润风险详情", evidence: "利润", action: "核对利润" },
      ],
      management_summary: ["管理摘要兜底"],
    } satisfies DashboardOverviewResponse;
    const html = renderToStaticMarkup(<MobileAnalytics overview={aliasOverview} onOpenAi={() => undefined} />);

    expect(html).toContain("利润风险");
    expect(html).toContain("利润风险详情");
    expect(html).not.toContain("库存风险详情");
  });

  it("uses an honest selected-metric fallback instead of another metric's first risk", () => {
    const noMatch = {
      ...overview,
      risk_signals: [{ key: "inventory", level: "warning" as const, title: "库存风险", detail: "库存风险详情", evidence: "库存", action: "核对库存" }],
      management_summary: ["当前指标暂无匹配风险，继续观察趋势。"],
    } satisfies DashboardOverviewResponse;
    const html = renderToStaticMarkup(<MobileAnalytics overview={noMatch} onOpenAi={() => undefined} />);

    expect(html).toContain("当前指标暂无匹配风险，继续观察趋势。");
    expect(html).not.toContain("库存风险详情");
  });
});
