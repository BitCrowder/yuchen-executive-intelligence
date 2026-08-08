export type TourViewKey =
  | "dashboard"
  | "analytics"
  | "action-center"
  | "ai-diagnosis"
  | "data-center"
  | "settings";

export type TourStep = {
  id: string;
  target: string;
  title: string;
  body: string;
  /** 高亮前先切到这个视图，保证目标节点在 DOM 里。 */
  view?: TourViewKey;
};

export const PRODUCT_TOUR_STEPS: TourStep[] = [
  {
    id: "nav-dashboard",
    target: "nav-dashboard",
    title: "经营首页",
    body: "每天先看这里：首要风险、核心指标和该拍板的下一步，都压在第一屏。",
    view: "dashboard",
  },
  {
    id: "home-focus",
    target: "home-focus",
    title: "老板今天先看这个",
    body: "系统把本月最该处理的一件事放到这里，并可直接追问 AI 或导出经营会报告。",
    view: "dashboard",
  },
  {
    id: "nav-analytics",
    target: "nav-analytics",
    title: "经营分析",
    body: "把增长、利润、费用、现金和负债拆开看，避免只盯一个总数。",
    view: "analytics",
  },
  {
    id: "nav-action-center",
    target: "nav-action-center",
    title: "行动中心",
    body: "风险和洞察会落成有负责人、截止时间和证据的行动，方便复盘跟进。",
    view: "action-center",
  },
  {
    id: "nav-ai-diagnosis",
    target: "nav-ai-diagnosis",
    title: "AI 分析师",
    body: "用 BYOK 自带模型密钥提问，或先走本地规则诊断；结论都能回到指标证据。",
    view: "ai-diagnosis",
  },
  {
    id: "nav-data-center",
    target: "nav-data-center",
    title: "数据中心",
    body: "上传、读取、报表透视和指标证据在这里闭环，数字都能追到单元格。",
    view: "data-center",
  },
  {
    id: "nav-settings",
    target: "nav-settings",
    title: "系统管理",
    body: "设置经营目标、安全线、上传复核和权限审计，保证决策边界可管理。",
    view: "settings",
  },
  {
    id: "floating-ai",
    target: "floating-ai",
    title: "问 AI 经营助手",
    body: "任意页面都能点这里快速追问。可拖动位置；首次未配置模型时会引导本地规则或 BYOK。",
    view: "dashboard",
  },
];

export const MOBILE_PRODUCT_TOUR_STEPS: TourStep[] = [
  { id: "mobile-dashboard-summary", target: "mobile-dashboard-summary", title: "先看本月经营判断", body: "经营日报先给出本月最需要关注的判断，再连接指标、风险和行动。", view: "dashboard" },
  { id: "mobile-nav-analytics", target: "mobile-nav-analytics", title: "展开经营分析", body: "从分析页查看增长、利润、费用、现金与负债的真实指标证据。", view: "analytics" },
  { id: "mobile-nav-action-center", target: "mobile-nav-action-center", title: "跟进负责人动作", body: "行动中心按优先级展示负责人、截止时间、证据和下一步动作。", view: "action-center" },
  { id: "mobile-data-center", target: "mobile-data-center", title: "核对数据证据", body: "数据中心保留报表读取、财务透视和指标证据，缺失数据也会如实展示。", view: "data-center" },
  { id: "mobile-nav-ai-diagnosis", target: "mobile-nav-ai-diagnosis", title: "追问经营助手", body: "AI 问答只使用可核验的经营上下文；缺少数据时会明确提示。", view: "ai-diagnosis" },
  { id: "mobile-more", target: "mobile-more", title: "更多管理功能", body: "数据中心、系统管理、指标刷新、报表重扫和帮助入口都在这里。" },
];
