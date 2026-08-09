import React from "react";
import ReactDOM from "react-dom/client";
import { useState } from "react";

import { AiChatWorkspace } from "../src/App";
import type { DashboardOverviewResponse } from "../src/api";
import { acceptLocalRules } from "../src/features/ai/useAiRuntimeConfig";
import { MobileAppShell } from "../src/features/mobile/MobileAppShell";
import "../src/styles.css";

acceptLocalRules();

const overview: DashboardOverviewResponse = {
  latest_period: "2026-06",
  latest_metric: { period_key: "2026-06", revenue: 100 } as DashboardOverviewResponse["latest_metric"],
  period_metrics: [],
  report_coverage_note: null,
  kpis: [],
  trends: [],
  risk_signals: [],
  management_summary: [],
  data_quality_summary: "数据待确认",
};

const welcomeMessages = [
  { id: "browser-system", role: "system" as const, content: "欢迎进入经营会商台。结论会引用统一指标层与报表证据。" },
];

const toolMessages = [
  ...welcomeMessages,
  ...Array.from({ length: 14 }, (_, index) => [
    { id: `browser-user-${index}`, role: "user" as const, content: `第 ${index + 1} 轮：请复核现金、库存和应收的变化。` },
    { id: `browser-assistant-${index}`, role: "assistant" as const, content: "先核对本月现金安全线，再查看库存和应收是否同步占用资金。经营判断必须回到统一指标层与报表证据。" },
  ]).flat(),
];

const fixtureState = new URLSearchParams(window.location.search).get("state");
const initialSession = {
  activeConversationId: "browser-layout",
  conversations: [
    {
      id: "browser-layout",
      title: "移动布局回归",
      createdAt: "2026-08-07T00:00:00.000Z",
      updatedAt: "2026-08-07T00:00:00.000Z",
      messages: fixtureState === "welcome" ? welcomeMessages : toolMessages,
      input: "",
      initializedPeriod: "2026-06",
    },
  ],
};

function BrowserAiFixture() {
  const [session, setSession] = useState(initialSession);
  return (
    <MobileAppShell
      view="ai-diagnosis"
      period="2026-06"
      roleLabel="老板"
      userName="布局回归"
      isLoading={false}
      isRescanning={false}
      isRefreshingSnapshot={false}
      onNavigate={() => undefined}
      onRescan={() => undefined}
      onRefreshSnapshot={() => undefined}
      onOpenHelp={() => undefined}
      onLogout={() => undefined}
    >
      <AiChatWorkspace
        data={null}
        overview={overview}
        variant="mobile"
        session={session}
        onSessionChange={setSession}
      />
    </MobileAppShell>
  );
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(<BrowserAiFixture />);
