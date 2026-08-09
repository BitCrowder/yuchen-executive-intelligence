import { describe, expect, it } from "vitest";
import type { ActionItem, DashboardOverviewResponse } from "../../api";
import {
  MOBILE_PRIMARY_NAV,
  PHONE_LAYOUT_QUERY,
  buildMobileActionViewState,
  buildMobileDashboardModel,
  isMobileMoreSelected,
  isPhoneViewport,
  orderMobileActions,
  type ViewKey,
} from "./model";

const overview = {
  latest_period: "2026-06",
  latest_metric: null,
  period_metrics: [],
  report_coverage_note: null,
  kpis: [
    { key: "revenue", label: "本月营收", value: 9435000, unit: "万元", display_value: "943.5 万", helper: "利润表", status: "good", change_label: "+4.8%" },
    { key: "profit_total", label: "本月利润", value: 1382000, unit: "万元", display_value: "138.2 万", helper: "利润表", status: "neutral", change_label: null },
    { key: "cash", label: "现金余额", value: 16978000, unit: "万元", display_value: "1697.8 万", helper: "资产负债表", status: "neutral", change_label: null },
    { key: "debt_ratio", label: "负债率", value: 0.496, unit: "%", display_value: "49.6%", helper: "总负债 / 总资产", status: "warn", change_label: null },
  ],
  trends: [],
  risk_signals: [{ key: "inventory", level: "warning", title: "库存占用偏高", detail: "库存增长仍在占用现金。", evidence: "库存余额", action: "核对前五大库存科目对应订单。" }],
  management_summary: ["毛利率改善带来缓冲。"],
  data_quality_summary: "数据完整",
} satisfies DashboardOverviewResponse;

describe("mobile navigation", () => {
  it("contains exactly four primary views in the approved order", () => {
    expect(MOBILE_PRIMARY_NAV.map((item) => item.view)).toEqual(["dashboard", "analytics", "action-center", "ai-diagnosis"]);
  });

  it("keeps secondary navigation outside the primary dock", () => {
    const secondaryViews: ViewKey[] = ["data-center", "settings"];
    expect(MOBILE_PRIMARY_NAV.some((item) => secondaryViews.includes(item.view))).toBe(false);
  });

  it("marks More only for an open sheet or a secondary page", () => {
    expect(isMobileMoreSelected("dashboard", false)).toBe(false);
    expect(isMobileMoreSelected("dashboard", true)).toBe(true);
    expect(isMobileMoreSelected("data-center", false)).toBe(true);
    expect(isMobileMoreSelected("settings", false)).toBe(true);
  });
});

describe("phone viewport", () => {
  it("exports the exact CSS and matchMedia query", () => {
    expect(PHONE_LAYOUT_QUERY).toBe("(max-width: 767px), (pointer: coarse) and (max-height: 540px)");
  });

  it.each([
    [{ width: 390, height: 844, pointerCoarse: true }, true],
    [{ width: 844, height: 390, pointerCoarse: true }, true],
    [{ width: 844, height: 390, pointerCoarse: false }, false],
    [{ width: 1024, height: 768, pointerCoarse: true }, false],
  ])("maps %o to %s", (viewport, expected) => {
    expect(isPhoneViewport(viewport)).toBe(expected);
  });
});

describe("mobile actions", () => {
  it("orders mobile actions by P0, P1, then P2 without mutating input", () => {
    const input = [{ id: "2", priority: "P2" }, { id: "0", priority: "P0" }, { id: "1", priority: "P1" }];
    expect(orderMobileActions(input).map((item) => item.id)).toEqual(["0", "1", "2"]);
    expect(input.map((item) => item.id)).toEqual(["2", "0", "1"]);
  });

  it("keeps loading counts and status unverified before the first response", () => {
    const state = buildMobileActionViewState(null, true, null);

    expect(state.kind).toBe("loading");
    expect(state.headline).toBe("正在读取行动候选。");
    expect(state.summary).toEqual({ total: "读取中", p0: "待确认", p1: "待确认", p2: "待确认" });
    expect(state.p0Tone).toBe("neutral");
    expect(state.canRetry).toBe(false);
  });

  it("marks cached action data as refreshing while a later fetch is active", () => {
    const state = buildMobileActionViewState(
      {
        items: [{ id: "cached", priority: "P1", title: "上次行动", next_action: "等待刷新" }],
        summary: { total: 1, p0_count: 0, p1_count: 1, p2_count: 0 },
      },
      true,
      null,
    );

    expect(state.kind).toBe("refreshing");
    expect(state.headline).toBe("正在刷新行动数据。");
    expect(state.detail).toContain("上次结果暂供参考");
    expect(state.summary).toEqual({ total: "刷新中", p0: "待确认", p1: "待确认", p2: "待确认" });
    expect(state.orderedItems.map((item) => item.id)).toEqual(["cached"]);
    expect(state.p0Tone).toBe("neutral");
    expect(state.canRetry).toBe(false);
  });

  it("exposes a retryable error without fabricating zero counts", () => {
    const state = buildMobileActionViewState(null, false, "行动中心读取失败：请求超时");

    expect(state.kind).toBe("error");
    expect(state.headline).toBe("行动数据暂不可用。");
    expect(state.detail).toContain("请求超时");
    expect(Object.values(state.summary)).toEqual(["待确认", "待确认", "待确认", "待确认"]);
    expect(state.p0Tone).toBe("neutral");
    expect(state.canRetry).toBe(true);
  });

  it("marks cached data stale and retryable when a later fetch fails", () => {
    const state = buildMobileActionViewState(
      {
        items: [{ id: "cached", priority: "P1", title: "上次行动", next_action: "等待刷新" }],
        summary: { total: 1, p0_count: 0, p1_count: 1, p2_count: 0 },
      },
      false,
      "行动中心读取失败：请求超时",
    );

    expect(state.kind).toBe("error");
    expect(state.headline).toBe("行动数据刷新失败。");
    expect(state.detail).toContain("上次结果仅供参考");
    expect(state.summary).toEqual({ total: "待确认", p0: "待确认", p1: "待确认", p2: "待确认" });
    expect(state.orderedItems.map((item) => item.id)).toEqual(["cached"]);
    expect(state.p0Tone).toBe("neutral");
    expect(state.canRetry).toBe(true);
  });

  it("shows zero counts only for a verified empty response", () => {
    const state = buildMobileActionViewState(
      { items: [], summary: { total: 0, p0_count: 0, p1_count: 0, p2_count: 0 } },
      false,
      null,
    );

    expect(state.kind).toBe("empty");
    expect(state.headline).toBe("当前没有待跟进的行动项。");
    expect(state.summary).toEqual({ total: 0, p0: 0, p1: 0, p2: 0 });
    expect(state.p0Tone).toBe("good");
    expect(state.canRetry).toBe(false);
  });

  it("orders and describes populated responses from verified action data", () => {
    const state = buildMobileActionViewState(
      {
        items: [
          { id: "later", priority: "P2", title: "补齐资料", next_action: "补齐台账" },
          { id: "first", priority: "P0", title: "先核对现金", next_action: "复核回款" },
        ],
        summary: { total: 2, p0_count: 1, p1_count: 0, p2_count: 1 },
      },
      false,
      null,
    );

    expect(state.kind).toBe("populated");
    expect(state.orderedItems.map((item) => item.id)).toEqual(["first", "later"]);
    expect(state.headline).toBe("先处理：先核对现金");
    expect(state.detail).toBe("复核回款");
    expect(state.summary).toEqual({ total: 2, p0: 1, p1: 0, p2: 1 });
    expect(state.p0Tone).toBe("warn");
  });
});

describe("buildMobileDashboardModel", () => {
  it("selects the four approved metrics and first evidenced risk without fabricating an action", () => {
    const model = buildMobileDashboardModel(overview, "2026-06");
    expect(model.period).toBe("2026-06");
    expect(model.kpis.map((item) => item.key)).toEqual(["revenue", "profit_total", "cash", "debt_ratio"]);
    expect(model.risk?.title).toBe("库存占用偏高");
    expect(model.action.title).toBe("行动数据暂不可用");
  });

  it("maps the highest-priority Action Center item without deriving it from risk text", () => {
    const actions: ActionItem[] = [
      {
        id: "later", period_key: "2026-06", priority: "P2", title: "补齐证据", source: "data_quality",
        owner_suggestion: "财务负责人", due_label: "本周", evidence: "缺少明细", next_action: "补齐库存明细",
        status: "suggested", owner: null, due_date: null, review_note: null, updated_at: null,
      },
      {
        id: "first", period_key: "2026-06", priority: "P0", title: "复核现金", source: "risk",
        owner_suggestion: "老板", due_label: "今日", evidence: "现金下降", next_action: "核对前五大回款",
        status: "in_progress", owner: "财务总监", due_date: "2026-08-09", review_note: null, updated_at: null,
      },
    ];

    const model = buildMobileDashboardModel(overview, "2026-06", actions);

    expect(model.action).toEqual({
      kind: "populated",
      priority: "P0",
      title: "复核现金",
      detail: "核对前五大回款",
      meta: "财务总监 · 截止 2026-08-09",
    });
  });

  it("distinguishes a verified empty action queue from unavailable action data", () => {
    expect(buildMobileDashboardModel(overview, "2026-06", []).action).toEqual({
      kind: "empty",
      priority: null,
      title: "当前没有待跟进的行动项",
      detail: "行动中心已返回空队列。",
      meta: "进入行动中心查看最新状态",
    });
    expect(buildMobileDashboardModel(overview, "2026-06", null).action).toEqual({
      kind: "unavailable",
      priority: null,
      title: "行动数据暂不可用",
      detail: "尚未取得可核验的负责人动作。",
      meta: "进入行动中心重新读取",
    });
  });

  it("uses explicit empty values rather than demo numbers", () => {
    const model = buildMobileDashboardModel(null, null);
    expect(model.kpis.every((item) => item.display_value === "—")).toBe(true);
    expect(model.risk).toBeNull();
    expect(model.riskState).toBe("unavailable");
    expect(model.kpisVerified).toBe(false);
    expect(model.headline).toBe("经营判断待数据刷新");
    expect(model.action.title).toBe("行动数据暂不可用");
    expect(model.action.meta).toBe("进入行动中心重新读取");
  });
});
