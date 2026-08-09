import React from "react";
import ReactDOM from "react-dom/client";

import type { DashboardOverviewResponse } from "../src/api";
import { MobileAnalytics } from "../src/features/mobile/MobileAnalytics";
import "../src/styles.css";
import "../src/features/mobile/mobile.css";

const revenueValues = [800, 770, 880, 830, 920, 940, 420, 870, 860, 875, 900, 960];
const revenuePoints = revenueValues.map((value, index) => ({
  period_key: `2025-${String(index + 1).padStart(2, "0")}`,
  value,
}));

const overview: DashboardOverviewResponse = {
  latest_period: "2025-12",
  latest_metric: null,
  period_metrics: [],
  report_coverage_note: null,
  kpis: [],
  trends: [{ key: "revenue", label: "营收", unit: "万元", points: revenuePoints }],
  risk_signals: [],
  management_summary: ["测试数据只用于短屏遮挡回归。"],
  data_quality_summary: "浏览器测试 fixture",
};

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <main className="mobile-app-shell">
    <header className="mobile-app-header">
      <span className="mobile-brand-seal" aria-hidden="true">YR</span>
      <div className="mobile-header-copy"><h1>经营分析</h1><p>2025-12</p></div>
      <button className="mobile-more-button" type="button" aria-label="更多">···</button>
    </header>
    <section className="mobile-content"><MobileAnalytics overview={overview} onOpenAi={() => undefined} /></section>
    <nav className="mobile-bottom-nav" aria-label="手机主导航">
      {["经营", "分析", "行动", "AI"].map((label) => <button type="button" key={label}>{label}</button>)}
    </nav>
  </main>,
);
