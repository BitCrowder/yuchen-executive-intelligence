import React from "react";
import ReactDOM from "react-dom/client";
import { AiChatWorkspace } from "../src/App";
import type { DashboardOverviewResponse } from "../src/api";
import { acceptLocalRules } from "../src/features/ai/useAiRuntimeConfig";
import { MobileAppShell } from "../src/features/mobile/MobileAppShell";
import "../src/styles.css";

acceptLocalRules();
const overview: DashboardOverviewResponse = {
  latest_period: "2026-06",
  latest_metric: { revenue: 100, profit_total: 20, cash: 80, debt_ratio: 0.4 } as DashboardOverviewResponse["latest_metric"],
  period_metrics: [], report_coverage_note: null, kpis: [], trends: [], risk_signals: [], management_summary: [], data_quality_summary: "已核验",
};
const session = { activeConversationId: "history-browser", conversations: [{ id: "history-browser", title: "浏览器历史", createdAt: "2026-08-08T00:00:00Z", updatedAt: "2026-08-08T00:00:00Z", messages: [], input: "", initializedPeriod: "2026-06" }] };
const mode = new URLSearchParams(location.search).get("mode");
const app = mode === "more"
  ? <MobileAppShell view="dashboard" period="2026-06" roleLabel="老板" userName="历史回归" isLoading={false} isRescanning={false} isRefreshingSnapshot={false}
      onNavigate={() => undefined} onRescan={() => undefined} onRefreshSnapshot={() => undefined} onOpenHelp={() => undefined} onLogout={() => undefined}><span>经营内容</span></MobileAppShell>
  : <AiChatWorkspace data={null} overview={overview} variant="mobile" session={session} onSessionChange={() => undefined} />;

ReactDOM.createRoot(document.getElementById("root")!).render(app);
