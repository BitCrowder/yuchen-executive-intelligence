import type { ActionItem, DashboardOverviewResponse, KpiCard, RiskSignal } from "../../api";

export const PHONE_LAYOUT_QUERY = "(max-width: 767px), (pointer: coarse) and (max-height: 540px)";

export type ViewKey =
  | "dashboard"
  | "analytics"
  | "action-center"
  | "ai-diagnosis"
  | "data-center"
  | "settings"
  | "table-lens"
  | "architecture";

export const MOBILE_PRIMARY_NAV = [
  { view: "dashboard", label: "经营" },
  { view: "analytics", label: "分析" },
  { view: "action-center", label: "行动" },
  { view: "ai-diagnosis", label: "AI" },
] as const satisfies ReadonlyArray<{ view: ViewKey; label: string }>;

export const MOBILE_SECONDARY_VIEWS = new Set<ViewKey>(["data-center", "settings", "table-lens", "architecture"]);

export type PhoneViewport = { width: number; height: number; pointerCoarse: boolean };

export function isPhoneViewport({ width, height, pointerCoarse }: PhoneViewport) {
  return width <= 767 || (pointerCoarse && height <= 540);
}

export function isMobileMoreSelected(view: ViewKey, sheetOpen: boolean) {
  return sheetOpen || MOBILE_SECONDARY_VIEWS.has(view);
}

export function orderMobileActions<T extends { priority: string }>(items: readonly T[]) {
  const rank: Record<string, number> = { P0: 0, P1: 1, P2: 2 };
  return [...items].sort((a, b) => (rank[a.priority] ?? 3) - (rank[b.priority] ?? 3));
}

type MobileActionLike = { priority: string; title: string; next_action: string };
type MobileActionResponseLike<T extends MobileActionLike> = {
  items: readonly T[];
  summary: { total: number; p0_count: number; p1_count: number; p2_count: number };
};

export type MobileActionViewState<T extends MobileActionLike> = {
  kind: "loading" | "refreshing" | "error" | "empty" | "populated";
  headline: string;
  detail: string;
  orderedItems: T[];
  summary: { total: number | string; p0: number | string; p1: number | string; p2: number | string };
  p0Tone: "neutral" | "good" | "warn";
  canRetry: boolean;
};

export function buildMobileActionViewState<T extends MobileActionLike>(
  response: MobileActionResponseLike<T> | null,
  isLoading: boolean,
  error: string | null,
): MobileActionViewState<T> {
  const orderedItems = response ? orderMobileActions(response.items) : [];
  if (isLoading) {
    return {
      kind: response ? "refreshing" : "loading",
      headline: response ? "正在刷新行动数据。" : "正在读取行动候选。",
      detail: response
        ? "正在核对最新行动状态；上次结果暂供参考。"
        : "正在核对行动总数、优先级和负责人。",
      orderedItems,
      summary: { total: response ? "刷新中" : "读取中", p0: "待确认", p1: "待确认", p2: "待确认" },
      p0Tone: "neutral",
      canRetry: false,
    };
  }

  if (error || !response) {
    return {
      kind: "error",
      headline: response ? "行动数据刷新失败。" : "行动数据暂不可用。",
      detail: response
        ? `${error ?? "行动中心刷新失败。"} 上次结果仅供参考，可重新读取行动项。`
        : `${error ?? "行动中心尚未返回可核验数据。"} 可重新读取行动项。`,
      orderedItems,
      summary: { total: "待确认", p0: "待确认", p1: "待确认", p2: "待确认" },
      p0Tone: "neutral",
      canRetry: true,
    };
  }

  const firstAction = orderedItems[0];
  const summary = {
    total: response.summary.total,
    p0: response.summary.p0_count,
    p1: response.summary.p1_count,
    p2: response.summary.p2_count,
  };
  if (!firstAction) {
    return {
      kind: "empty",
      headline: "当前没有待跟进的行动项。",
      detail: "行动接口已返回空队列；出现新的风险或人工决策后会进入这里。",
      orderedItems,
      summary,
      p0Tone: "good",
      canRetry: false,
    };
  }
  return {
    kind: "populated",
    headline: `先处理：${firstAction.title}`,
    detail: firstAction.next_action,
    orderedItems,
    summary,
    p0Tone: response.summary.p0_count > 0 ? "warn" : "good",
    canRetry: false,
  };
}

type MobileKpi = Pick<KpiCard, "key" | "label" | "display_value" | "helper" | "status" | "change_label">;

export type MobileDashboardModel = {
  period: string;
  headline: string;
  summary: string;
  kpis: MobileKpi[];
  kpisVerified: boolean;
  risk: RiskSignal | null;
  riskState: "risk" | "none" | "unavailable";
  action: {
    kind: "populated" | "empty" | "unavailable";
    priority: ActionItem["priority"] | null;
    title: string;
    detail: string;
    meta: string;
  };
};

const KPI_ORDER = ["revenue", "profit_total", "cash", "debt_ratio"] as const;
const KPI_FALLBACKS: Record<(typeof KPI_ORDER)[number], MobileKpi> = {
  revenue: { key: "revenue", label: "本月营收", display_value: "—", helper: "暂无数据", status: "neutral", change_label: null },
  profit_total: { key: "profit_total", label: "本月利润", display_value: "—", helper: "暂无数据", status: "neutral", change_label: null },
  cash: { key: "cash", label: "现金余额", display_value: "—", helper: "暂无数据", status: "neutral", change_label: null },
  debt_ratio: { key: "debt_ratio", label: "负债率", display_value: "—", helper: "暂无数据", status: "neutral", change_label: null },
};

export function buildMobileDashboardModel(
  overview: DashboardOverviewResponse | null,
  fallbackPeriod: string | null,
  actions: readonly ActionItem[] | null = null,
): MobileDashboardModel {
  const period = overview?.latest_period ?? fallbackPeriod ?? "待确认";
  const risk = overview?.risk_signals[0] ?? null;
  const byKey = new Map((overview?.kpis ?? []).map((item) => [item.key, item]));
  const kpisVerified = KPI_ORDER.every((key) => byKey.get(key)?.value != null);
  const riskState: MobileDashboardModel["riskState"] = risk
    ? "risk"
    : overview?.latest_period && kpisVerified
      ? "none"
      : "unavailable";
  const firstAction = actions ? orderMobileActions(actions)[0] : null;
  const action: MobileDashboardModel["action"] = !actions
    ? {
        kind: "unavailable",
        priority: null,
        title: "行动数据暂不可用",
        detail: "尚未取得可核验的负责人动作。",
        meta: "进入行动中心重新读取",
      }
    : firstAction
      ? {
          kind: "populated",
          priority: firstAction.priority,
          title: firstAction.title,
          detail: firstAction.next_action,
          meta: `${firstAction.owner ?? firstAction.owner_suggestion} · ${firstAction.due_date ? `截止 ${firstAction.due_date}` : firstAction.due_label || `状态 ${firstAction.status}`}`,
        }
      : {
          kind: "empty",
          priority: null,
          title: "当前没有待跟进的行动项",
          detail: "行动中心已返回空队列。",
          meta: "进入行动中心查看最新状态",
        };
  return {
    period,
    headline: risk
      ? `${period} 先处理「${risk.title}」`
      : riskState === "none"
        ? `${period} 未生成需优先处置的风险信号`
        : "经营判断待数据刷新",
    summary: risk
      ? risk.detail
      : riskState === "none"
        ? (overview?.management_summary[0] ?? "核心指标已核验，继续关注月度变化。")
        : "核心指标尚不可用，请刷新指标快照后再判断风险与动作。",
    kpis: KPI_ORDER.map((key) => byKey.get(key) ?? KPI_FALLBACKS[key]),
    kpisVerified,
    risk,
    riskState,
    action,
  };
}
