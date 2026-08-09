import React from "react";
import ReactDOM from "react-dom/client";

import type { DashboardOverviewResponse } from "../src/api";
import { MobileAnalytics } from "../src/features/mobile/MobileAnalytics";
import "../src/styles.css";
import "../src/features/mobile/mobile.css";

const revenuePoints = Array.from({ length: 12 }, (_, index) => ({
  period_key: `2025-${String(index + 1).padStart(2, "0")}`,
  value: 800 + index * 25,
}));
const marginPoints = revenuePoints.map((point, index) => ({ ...point, value: 30 + index * 0.2 }));

const overview: DashboardOverviewResponse = {
  latest_period: "2025-12",
  latest_metric: null,
  period_metrics: [],
  report_coverage_note: null,
  kpis: [],
  trends: [
    { key: "revenue", label: "营收", unit: "万元", points: revenuePoints },
    { key: "gross_margin", label: "毛利率", unit: "%", points: marginPoints },
  ],
  risk_signals: [],
  management_summary: ["测试数据只用于浏览器交互回归。"],
  data_quality_summary: "浏览器测试 fixture",
};

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <MobileAnalytics overview={overview} onOpenAi={() => undefined} />,
);
