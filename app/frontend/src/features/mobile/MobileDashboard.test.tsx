import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ActionItem, DashboardOverviewResponse } from "../../api";
import { MobileDashboard, MobileDashboardSkeleton } from "./MobileDashboard";

const overview = {
  latest_period: "2026-06",
  latest_metric: null,
  period_metrics: [],
  report_coverage_note: null,
  kpis: [
    {
      key: "cash",
      label: "现金余额",
      value: 16978000,
      unit: "万元",
      display_value: "1697.8 万",
      helper: "资产负债表",
      status: "neutral",
      change_label: null,
    },
    {
      key: "debt_ratio",
      label: "负债率",
      value: 0.496,
      unit: "%",
      display_value: "49.6%",
      helper: "总负债 / 总资产",
      status: "warn",
      change_label: null,
    },
    {
      key: "revenue",
      label: "本月营收",
      value: 9435000,
      unit: "万元",
      display_value: "943.5 万",
      helper: "利润表",
      status: "good",
      change_label: "+4.8%",
    },
    {
      key: "profit_total",
      label: "本月利润",
      value: 1382000,
      unit: "万元",
      display_value: "138.2 万",
      helper: "利润表",
      status: "neutral",
      change_label: null,
    },
  ],
  trends: [],
  risk_signals: [
    {
      key: "inventory",
      level: "warning",
      title: "库存占用偏高",
      detail: "库存增长仍在占用现金。",
      evidence: "库存余额 1,860 万",
      action: "核对前五大库存科目对应订单。",
    },
  ],
  management_summary: ["毛利率改善带来缓冲。"],
  data_quality_summary: "数据完整",
} satisfies DashboardOverviewResponse;

function renderDashboard(data: DashboardOverviewResponse | null, fallbackPeriod: string | null = null, actions: ActionItem[] | null = null) {
  return renderToStaticMarkup(
    <MobileDashboard
      overview={data}
      fallbackPeriod={fallbackPeriod}
      actions={actions}
      onOpenAnalytics={() => undefined}
      onOpenActionCenter={() => undefined}
    />,
  );
}

const action: ActionItem = {
  id: "action-1", period_key: "2026-06", priority: "P0", title: "复核现金回款", source: "risk",
  owner_suggestion: "财务负责人", due_label: "今日", evidence: "现金下降", next_action: "核对前五大回款",
  status: "in_progress", owner: "财务总监", due_date: "2026-08-09", review_note: null, updated_at: null,
};

describe("MobileDashboard", () => {
  it("renders exact API KPI labels and values in the approved executive order", () => {
    const html = renderDashboard(overview);
    const cards = [...html.matchAll(/<article class="mobile-daily-kpi [^"]+">([\s\S]*?)<\/article>/g)].map(
      (match) => match[1],
    );

    expect(cards).toHaveLength(4);
    expect(cards[0]).toContain("本月营收");
    expect(cards[0]).toContain("943.5 万");
    expect(cards[1]).toContain("本月利润");
    expect(cards[1]).toContain("138.2 万");
    expect(cards[2]).toContain("现金余额");
    expect(cards[2]).toContain("1697.8 万");
    expect(cards[3]).toContain("负债率");
    expect(cards[3]).toContain("49.6%");
    expect(html).toContain("已核验指标");
  });

  it("maps the first evidenced risk to the judgment, risk row, and owner action", () => {
    const html = renderDashboard(overview);

    expect(html.indexOf("本月经营判断")).toBeLessThan(html.indexOf("关键经营数据"));
    expect(html.indexOf("关键经营数据")).toBeLessThan(html.indexOf("首要风险"));
    expect(html.indexOf("首要风险")).toBeLessThan(html.indexOf("负责人动作"));
    expect(html).toContain('2026-06 先处理「库存占用偏高」');
    expect(html).toContain("库存增长仍在占用现金。");
    expect(html).toContain("库存余额 1,860 万");
    expect(html).toContain("行动数据暂不可用");
  });

  it("renders the real Action Center content, owner, and deadline", () => {
    const html = renderToStaticMarkup(
      <MobileDashboard overview={overview} fallbackPeriod="2026-06" actions={[action]}
        onOpenAnalytics={() => undefined} onOpenActionCenter={() => undefined} />,
    );
    expect(html).toContain("复核现金回款");
    expect(html).toContain("核对前五大回款");
    expect(html).toContain("财务总监 · 截止 2026-08-09");
    expect(html).toContain("P0");
  });

  it("renders the mobile-only dashboard hierarchy skeleton", () => {
    const html = renderToStaticMarkup(<MobileDashboardSkeleton />);
    expect(html).toContain("mobile-dashboard-skeleton");
    expect(html).toContain("本月经营判断");
    expect(html).toContain("关键经营数据");
    expect(html).toContain("首要风险");
    expect(html).toContain("负责人动作");
    expect(html).not.toContain("loader");
  });

  it("reports unavailable data without implying verified safety or a numbered action", () => {
    const html = renderDashboard(null, "2026-07");

    expect(html).toContain("2026-07");
    expect(html).toContain("经营判断待数据刷新");
    expect(html).toContain("核心指标尚不可用，请刷新指标快照后再判断风险与动作。");
    expect(html).toContain("指标待刷新");
    expect(html).toContain("经营风险暂无法判断");
    expect(html).toContain("指标数据不可用，请刷新后再判断。");
    expect(html).toContain("行动数据暂不可用");
    expect(html).toContain("进入行动中心重新读取");
    expect(html).not.toContain("已核验指标");
    expect(html).not.toContain("当前无明显风险");
    expect(html).not.toContain("第 01 项");
    expect(html).not.toContain("暂无待处理动作");
  });

  it("distinguishes a verified no-signal result from unavailable data", () => {
    const html = renderDashboard({ ...overview, risk_signals: [] }, null, []);

    expect(html).toContain("本期未生成风险信号");
    expect(html).toContain("基于当前已核验指标，继续关注经营变化。");
    expect(html).toContain("无处置项");
    expect(html).toContain("当前没有待跟进的行动项");
    expect(html).toContain("行动中心已返回空队列。");
    expect(html).not.toContain("经营风险暂无法判断");
    expect(html).not.toContain("行动数据暂不可用");
    expect(html).not.toContain("第 01 项");
  });

  it("uses non-form semantics for KPI captions", () => {
    expect(renderDashboard(overview)).not.toContain("<label");
  });

  it("does not expose demo manufacturing metrics", () => {
    const html = renderToStaticMarkup(
      <MobileDashboard
        overview={null}
        fallbackPeriod={null}
        actions={null}
        onOpenAnalytics={() => undefined}
        onOpenActionCenter={() => undefined}
      />,
    );

    expect(html).not.toMatch(/OEE|产能|交付率/);
    expect(html).toContain("暂无数据");
  });
});
