import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bot,
  BrainCircuit,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleHelp,
  ClipboardList,
  Copy,
  Edit3,
  CornerDownLeft,
  Database,
  FileSearch,
  Gauge,
  History,
  KeyRound,
  Layers,
  LineChart,
  LogOut,
  Maximize2,
  Mic,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  PanelTopOpen,
  Percent,
  PieChart,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  StopCircle,
  Target,
  TrendingUp,
  Trash2,
  WalletCards,
  X,
} from "lucide-react";
import type { EChartsOption } from "echarts";
import { createPortal } from "react-dom";
import type { FormEvent, KeyboardEvent as ReactKeyboardEvent } from "react";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import type { Dispatch, ReactNode, SetStateAction } from "react";

import {
  AuditEvent,
  createActionItem,
  AiConversationMessage,
  AiDiagnosisResponse,
  AiRuntimeConfigSummary,
  DashboardOverviewResponse,
  DataQualityIssue,
  ExportAuditEntry,
  exportManagementReport,
  exportManagementReportFile,
  fetchAiDiagnosis,
  fetchActionCenter,
  fetchAuditEvents,
  fetchDashboardOverview,
  fetchExportAudit,
  fetchLatestMetricSnapshot,
  getAiRuntimeConfigSummary,
  fetchManagementSettings,
  fetchMetricLayer,
  fetchMetricSnapshots,
  fetchReports,
  fetchStatementTableLens,
  fetchSystemHealth,
  FinancialPeriodMetric,
  KpiCard,
  login,
  ManagementReportFileFormat,
  ManagementReportExportResponse,
  ManagementSettings,
  MetricLayerResponse,
  MetricSnapshotSummary,
  ReportFile,
  ReportScanResponse,
  rescanReports,
  RiskSignal,
  StatementTableLensResponse,
  StatementTableRow,
  refreshMetricSnapshot,
  setAuthToken,
  setAiRuntimeConfig,
  streamAiDiagnosis,
  SystemHealthResponse,
  TrendSeries,
  updateActionItem,
  updateManagementSettings,
  ActionCenterResponse,
  ActionItemCreate,
  ActionItemUpdate,
} from "./api";
import { AiConfigDialog } from "./features/ai/AiConfigDialog";
import { isAiScrollerNearBottom } from "./features/ai/stickyScroll";
import { acceptLocalRules, hasAcceptedLocalRules, resetLocalRulesAcceptance, useAiRuntimeConfig } from "./features/ai/useAiRuntimeConfig";
import { resolvePublicDemoLoginDefaults, type PublicDemoLoginDefaults } from "./features/auth/publicDemoLogin";
import { MiniTrendChart } from "./features/charts/MiniTrendChart";
import { ProductTour } from "./features/onboarding/ProductTour";
import { hasSeenProductTour } from "./features/onboarding/tourStorage";
import type { TourViewKey } from "./features/onboarding/tourSteps";
import { MobileAnalytics } from "./features/mobile/MobileAnalytics";
import { MobileAppShell } from "./features/mobile/MobileAppShell";
import { MobileBottomSheet } from "./features/mobile/MobileBottomSheet";
import { MobileDashboard, MobileDashboardSkeleton } from "./features/mobile/MobileDashboard";
import { openMobileLayer, type MobileLayer } from "./features/mobile/layerState";
import { buildMobileActionViewState, type ViewKey } from "./features/mobile/model";
import { usePhoneLayout } from "./features/mobile/usePhoneLayout";
import { useMobileSheetHistory } from "./features/mobile/useMobileSheetHistory";
import { INITIAL_OPERATION_ERRORS, operationErrorReducer } from "./features/mobile/operationErrors";
import { UploadReviewCenter } from "./features/settings/UploadReviewCenter";
import { scheduleAutoDismiss } from "./features/ui/layout";
import "./features/mobile/mobile.css";

const AI_ASSISTANT_NAME = "经营助手";
const publicDemoLoginDefaults = resolvePublicDemoLoginDefaults(import.meta.env);
type AiContextMetricFormat = "money" | "percent" | "number";
type AiContextMetricDefinition = { key: keyof FinancialPeriodMetric; label: string; format: AiContextMetricFormat };
type AiContextMetric = { key: keyof FinancialPeriodMetric; label: string; value: number; display: string };
type AiContextViewState = { isAvailable: boolean; period: string | null; metrics: AiContextMetric[] };

const AI_CONTEXT_METRIC_DEFINITIONS: AiContextMetricDefinition[] = [
  { key: "revenue", label: "营收", format: "money" },
  { key: "profit_total", label: "利润", format: "money" },
  { key: "cash", label: "现金", format: "money" },
  { key: "debt_ratio", label: "负债率", format: "percent" },
  { key: "inventory", label: "库存", format: "money" },
  { key: "accounts_receivable", label: "应收账款", format: "money" },
  { key: "revenue_ytd", label: "累计营收", format: "money" },
  { key: "cost", label: "营业成本", format: "money" },
  { key: "cost_ytd", label: "累计成本", format: "money" },
  { key: "gross_profit", label: "毛利", format: "money" },
  { key: "gross_margin", label: "毛利率", format: "percent" },
  { key: "operating_profit", label: "营业利润", format: "money" },
  { key: "profit_total_ytd", label: "累计利润", format: "money" },
  { key: "net_profit", label: "净利润", format: "money" },
  { key: "profit_margin", label: "利润率", format: "percent" },
  { key: "selling_expense", label: "销售费用", format: "money" },
  { key: "admin_expense", label: "管理费用", format: "money" },
  { key: "rd_expense", label: "研发费用", format: "money" },
  { key: "finance_expense", label: "财务费用", format: "money" },
  { key: "selling_expense_ratio", label: "销售费用率", format: "percent" },
  { key: "admin_expense_ratio", label: "管理费用率", format: "percent" },
  { key: "rd_expense_ratio", label: "研发费用率", format: "percent" },
  { key: "finance_expense_ratio", label: "财务费用率", format: "percent" },
  { key: "total_expense_ratio", label: "期间费用率", format: "percent" },
  { key: "total_assets", label: "总资产", format: "money" },
  { key: "current_assets", label: "流动资产", format: "money" },
  { key: "total_liabilities", label: "总负债", format: "money" },
  { key: "current_liabilities", label: "流动负债", format: "money" },
  { key: "short_term_debt", label: "短期借款", format: "money" },
  { key: "accounts_payable", label: "应付账款", format: "money" },
  { key: "equity", label: "所有者权益", format: "money" },
  { key: "current_ratio", label: "流动比率", format: "number" },
  { key: "equity_ratio", label: "权益比率", format: "percent" },
  { key: "inventory_to_assets", label: "库存资产占比", format: "percent" },
  { key: "cash_to_current_liabilities", label: "现金短债覆盖", format: "percent" },
  { key: "asset_turnover", label: "资产周转率", format: "number" },
  { key: "equity_multiplier", label: "权益乘数", format: "number" },
  { key: "roe", label: "净资产收益率", format: "percent" },
];

function buildAiContextMetrics(metric: FinancialPeriodMetric | null | undefined): AiContextMetric[] {
  if (!metric) return [];
  return AI_CONTEXT_METRIC_DEFINITIONS.flatMap((definition) => {
    const value = metric[definition.key];
    if (typeof value !== "number" || !Number.isFinite(value)) return [];
    const display = definition.format === "money"
      ? formatMoney(value)
      : definition.format === "percent"
        ? formatPercent(value)
        : formatNumber(value);
    return [{ key: definition.key, label: definition.label, value, display }];
  });
}

function buildAiContextViewState(overview: DashboardOverviewResponse | null | undefined): AiContextViewState {
  const period = overview?.latest_period ?? null;
  const availableMetrics = buildAiContextMetrics(overview?.latest_metric);
  const isAvailable = Boolean(period && availableMetrics.length);
  return { isAvailable, period, metrics: isAvailable ? availableMetrics : [] };
}

function hasUsableAiContext(overview: DashboardOverviewResponse | null | undefined) {
  return buildAiContextViewState(overview).isAvailable;
}

function isAbortError(error: unknown) {
  return error instanceof Error && error.name === "AbortError";
}

type AccountAsyncBoundary = {
  accountEpoch: number;
  isAccountEpochCurrent: (accountEpoch: number) => boolean;
  registerAccountAbort: (controller: AbortController) => () => void;
};

/** What to show on the model pill: the model that actually answered, else the configured one. */
function describeDiagnosisModel(
  diagnosis: AiDiagnosisResponse | null,
  runtime: AiRuntimeConfigSummary | null,
): string {
  if (diagnosis) {
    if (diagnosis.mode === "external_model") return diagnosis.model ?? "外部模型";
    return runtime ? `${runtime.model} 未响应 · 本地规则` : "本地规则";
  }
  return runtime ? runtime.model : "未配置模型 · 本地规则";
}

type FilterKey = "all" | "complete" | "partial" | "failed";
type UserRole = "owner_admin" | "finance" | "department_manager" | "readonly_advisor";
type EChartsCore = typeof import("echarts/core");

let echartsLoader: Promise<EChartsCore> | null = null;

function loadECharts() {
  if (!echartsLoader) {
    echartsLoader = Promise.all([
      import("echarts/core"),
      import("echarts/charts"),
      import("echarts/components"),
      import("echarts/renderers"),
    ]).then(([core, charts, components, renderers]) => {
      core.use([
        charts.BarChart,
        charts.HeatmapChart,
        charts.LineChart,
        charts.PieChart,
        charts.RadarChart,
        charts.ScatterChart,
        components.DataZoomComponent,
        components.GridComponent,
        components.LegendComponent,
        components.MarkLineComponent,
        components.TooltipComponent,
        components.VisualMapComponent,
        renderers.CanvasRenderer,
      ]);
      return core;
    });
  }
  return echartsLoader;
}

interface SessionUser {
  name: string;
  role: UserRole;
  roleLabel: string;
}

type ChatRole = "user" | "assistant" | "system";

interface UiChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  diagnosis?: AiDiagnosisResponse;
  animate?: boolean;
  process?: string[];
  processElapsedSeconds?: number;
  streaming?: boolean;
}

interface AiChatConversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: UiChatMessage[];
  input: string;
  initializedPeriod: string | null;
}

export interface AiChatSessionState {
  activeConversationId: string;
  conversations: AiChatConversation[];
}

const aiQuickPrompts = [
  "本月最该先处理哪个风险？",
  "库存为什么会压现金？",
  "负债率现在危险吗？",
  "给我一版经营会汇报口径。",
];

const filterLabels: Record<FilterKey, string> = {
  all: "全部",
  complete: "完整",
  partial: "部分可用",
  failed: "读取失败",
};

const issueLabels: Record<string, string> = {
  missing_balance_sheet: "缺资产负债表",
  missing_profit_sheet: "缺利润表",
  missing_period: "缺年月",
  invalid_period: "月份异常",
  parse_failed: "读取失败",
  duplicate_period: "重复月份",
  oversized_sheet_range: "异常大表",
};

const ignoreReasonLabels: Record<string, string> = {
  backup_dir: "恢复备份目录",
  hidden_path: "隐藏文件",
  temporary_file: "临时文件",
  unsupported_suffix: "非报表格式",
  non_report_name: "非报表命名",
};

const primaryNavItems: Array<{ key: ViewKey; label: string; helper: string; icon: typeof Gauge }> = [
  { key: "dashboard", label: "经营首页", helper: "状态与风险", icon: Gauge },
  { key: "analytics", label: "经营分析", helper: "专题拆解", icon: PieChart },
  { key: "action-center", label: "行动中心", helper: "责任与复盘", icon: ClipboardList },
  { key: "ai-diagnosis", label: "AI 分析师", helper: "对话与月报", icon: Bot },
  { key: "data-center", label: "数据中心", helper: "上传/透视/证据", icon: Database },
  { key: "settings", label: "系统管理", helper: "目标/权限/审计", icon: Settings },
];

const architectureLayers = [
  {
    key: "data-source",
    title: "数据源层",
    status: "可用",
    detail: "扫描报表目录，识别文件、年月、哈希、读取状态和工作表角色。",
    proof: "GET /api/data-sources/reports",
  },
  {
    key: "metric-layer",
    title: "统一指标层",
    status: "可用",
    detail: "利润表、资产负债表和衍生指标统一输出，页面、AI、导出共用同一口径。",
    proof: "GET /api/metrics/periods",
  },
  {
    key: "analytics",
    title: "经营分析层",
    status: "可用",
    detail: "营收、利润、费用、现金、资产负债、杜邦分析已进入专题视图。",
    proof: "GET /api/dashboard/overview",
  },
  {
    key: "ai",
    title: "AI 诊断层",
    status: "可用",
    detail: "后端统一构造经营上下文，支持自带密钥调用任意 OpenAI 兼容模型，并保留本地规则兜底。",
    proof: "POST /api/ai/diagnosis",
  },
  {
    key: "auth",
    title: "权限安全层",
    status: "已接入",
    detail: "SQLite 会话、Bearer token、角色权限和敏感接口校验已经落地。",
    proof: "POST /api/auth/login",
  },
  {
    key: "export",
    title: "报告导出层",
    status: "已接入",
    detail: "经营报告生成、导出权限和审计记录已接入，适合经营会前快速形成汇报底稿。",
    proof: "POST /api/exports/management-report",
  },
];

const operatingLoops = [
  ["采集", "自动扫描报表，识别月份和读取状态。"],
  ["校验", "缺失、重复、异常月份进入数据质量中心。"],
  ["计算", "统一指标层生成经营指标和证据链。"],
  ["诊断", "风险灯和 AI 基于结构化指标输出结论。"],
  ["行动", "管理动作、目标线和导出报告形成经营会闭环。"],
];

export function App() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [data, setData] = useState<ReportScanResponse | null>(null);
  const [overview, setOverview] = useState<DashboardOverviewResponse | null>(null);
  const [metricLayer, setMetricLayer] = useState<MetricLayerResponse | null>(null);
  const [metricSnapshots, setMetricSnapshots] = useState<MetricSnapshotSummary[]>([]);
  const [tableLens, setTableLens] = useState<StatementTableLensResponse | null>(null);
  const [mobileActions, setMobileActions] = useState<ActionCenterResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [operationErrors, dispatchOperationError] = useReducer(operationErrorReducer, INITIAL_OPERATION_ERRORS);
  const [isLoading, setIsLoading] = useState(true);
  const [isRescanning, setIsRescanning] = useState(false);
  const [isRefreshingSnapshot, setIsRefreshingSnapshot] = useState(false);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [view, setView] = useState<ViewKey>("dashboard");
  const [aiChatSession, setAiChatSession] = useState<AiChatSessionState>({ activeConversationId: "", conversations: [] });
  const [isTourOpen, setIsTourOpen] = useState(false);
  const accountEpochRef = useRef(0);
  const accountAbortControllersRef = useRef(new Set<AbortController>());
  const activeDashboardMutationRef = useRef<AbortController | null>(null);
  const appMountedRef = useRef(true);
  const aiStreamAbortRef = useRef<(() => void) | null>(null);
  const isPhoneLayout = usePhoneLayout();

  useEffect(() => {
    appMountedRef.current = true;
    return () => {
      appMountedRef.current = false;
      accountAbortControllersRef.current.forEach((controller) => controller.abort());
      accountAbortControllersRef.current.clear();
    };
  }, []);

  useEffect(() => {
    if (user) void loadReports();
  }, [user]);

  useEffect(() => {
    if (!user || isLoading || !data || hasSeenProductTour()) return;
    const timer = window.setTimeout(() => setIsTourOpen(true), 450);
    return () => window.clearTimeout(timer);
  }, [user, isLoading, data]);

  const handleTourNavigate = useCallback((next: TourViewKey) => {
    setView(next);
  }, []);
  const registerAiStreamAbort = useCallback((handler: (() => void) | null) => {
    aiStreamAbortRef.current = handler;
  }, []);
  const isAccountEpochCurrent = useCallback((accountEpoch: number) => accountEpochRef.current === accountEpoch, []);
  const registerAccountAbort = useCallback((controller: AbortController) => {
    accountAbortControllersRef.current.add(controller);
    const unregister = () => accountAbortControllersRef.current.delete(controller);
    controller.signal.addEventListener("abort", unregister, { once: true });
    return () => {
      controller.signal.removeEventListener("abort", unregister);
      unregister();
    };
  }, []);

  async function loadReports() {
    const accountEpoch = accountEpochRef.current;
    setIsLoading(true);
    setError(null);
    try {
      const [reports, dashboard, metrics, snapshots, lens, actions] = await Promise.all([
        fetchReports(),
        fetchDashboardOverview(),
        fetchMetricLayer(),
        fetchMetricSnapshots(),
        fetchStatementTableLens(),
        fetchActionCenter().catch(() => null),
      ]);
      if (accountEpoch !== accountEpochRef.current) return;
      setData(reports);
      setOverview(dashboard);
      setMetricLayer(metrics);
      setMetricSnapshots(snapshots);
      setTableLens(lens);
      setMobileActions(actions);
    } catch (err) {
      if (accountEpoch === accountEpochRef.current) setError(err instanceof Error ? err.message : "报表扫描接口暂时不可用。");
    } finally {
      if (accountEpoch === accountEpochRef.current) setIsLoading(false);
    }
  }

  async function handleRescan() {
    const accountEpoch = accountEpochRef.current;
    activeDashboardMutationRef.current?.abort();
    const controller = new AbortController();
    activeDashboardMutationRef.current = controller;
    const unregisterAbort = registerAccountAbort(controller);
    const isCurrent = () => appMountedRef.current
      && accountEpoch === accountEpochRef.current
      && activeDashboardMutationRef.current === controller
      && !controller.signal.aborted;
    setIsRefreshingSnapshot(false);
    setIsRescanning(true);
    dispatchOperationError({ type: "rescan-started" });
    try {
      const reports = await rescanReports(controller.signal);
      if (!isCurrent()) return;
      const [dashboard, metrics, snapshots, lens, actions] = await Promise.all([
        fetchDashboardOverview(controller.signal),
        fetchMetricLayer(controller.signal),
        fetchMetricSnapshots(controller.signal),
        fetchStatementTableLens(controller.signal),
        fetchActionCenter(controller.signal).catch((error) => {
          if (controller.signal.aborted) throw error;
          return null;
        }),
      ]);
      if (!isCurrent()) return;
      setData(reports);
      setOverview(dashboard);
      setMetricLayer(metrics);
      setMetricSnapshots(snapshots);
      setTableLens(lens);
      setMobileActions(actions);
      dispatchOperationError({ type: "rescan-succeeded" });
    } catch (err) {
      if (isCurrent() && !isAbortError(err)) dispatchOperationError({ type: "rescan-failed", message: err instanceof Error ? err.message : "重新扫描失败，请检查后端服务。" });
    } finally {
      unregisterAbort();
      if (isCurrent()) {
        activeDashboardMutationRef.current = null;
        setIsRescanning(false);
      }
    }
  }

  async function handleRefreshMetricSnapshot() {
    const accountEpoch = accountEpochRef.current;
    activeDashboardMutationRef.current?.abort();
    const controller = new AbortController();
    activeDashboardMutationRef.current = controller;
    const unregisterAbort = registerAccountAbort(controller);
    const isCurrent = () => appMountedRef.current
      && accountEpoch === accountEpochRef.current
      && activeDashboardMutationRef.current === controller
      && !controller.signal.aborted;
    setIsRescanning(false);
    setIsRefreshingSnapshot(true);
    dispatchOperationError({ type: "refresh-started" });
    try {
      await refreshMetricSnapshot(controller.signal);
      if (!isCurrent()) return;
      const [dashboard, latestSnapshot, snapshots] = await Promise.all([
        fetchDashboardOverview(controller.signal),
        fetchLatestMetricSnapshot(controller.signal),
        fetchMetricSnapshots(controller.signal),
      ]);
      if (!isCurrent()) return;
      setOverview(dashboard);
      setMetricLayer(latestSnapshot);
      setMetricSnapshots(snapshots);
      dispatchOperationError({ type: "refresh-succeeded" });
    } catch (err) {
      if (isCurrent() && !isAbortError(err)) dispatchOperationError({ type: "refresh-failed", message: err instanceof Error ? err.message : "指标快照刷新失败，请稍后重试。" });
    } finally {
      unregisterAbort();
      if (isCurrent()) {
        activeDashboardMutationRef.current = null;
        setIsRefreshingSnapshot(false);
      }
    }
  }

  const reports = useMemo(() => filterReports(data?.reports ?? [], filter), [data, filter]);
  const filterCounts = useMemo(() => buildFilterCounts(data?.reports ?? []), [data]);
  const accountBoundary: AccountAsyncBoundary = {
    accountEpoch: accountEpochRef.current,
    isAccountEpochCurrent,
    registerAccountAbort,
  };

  async function handleLogin(credentials: LoginCredentials) {
    const response = await login(credentials.username, credentials.password);
    setAuthToken(response.token);
    accountEpochRef.current += 1;
    setUser({ name: response.user.name, role: response.user.role as UserRole, roleLabel: response.user.role_label });
  }

  function handleLogout() {
    aiStreamAbortRef.current?.();
    aiStreamAbortRef.current = null;
    accountAbortControllersRef.current.forEach((controller) => controller.abort());
    accountAbortControllersRef.current.clear();
    accountEpochRef.current += 1;
    setAiRuntimeConfig(null);
    resetLocalRulesAcceptance();
    setAuthToken(null);
    setUser(null);
    setAiChatSession({ activeConversationId: "", conversations: [] });
    setIsTourOpen(false);
    setView("dashboard");
    setFilter("all");
    setData(null);
    setOverview(null);
    setMetricLayer(null);
    setMetricSnapshots([]);
    setTableLens(null);
    setMobileActions(null);
    setError(null);
    dispatchOperationError({ type: "reset" });
    setIsLoading(true);
    setIsRescanning(false);
    setIsRefreshingSnapshot(false);
  }

  if (!user) {
    return <LoginView onLogin={handleLogin} />;
  }

  const desktopActiveContent = !isLoading && data && (
    <>
      {view === "dashboard" && (
        <DashboardView
          data={data}
          overview={overview}
          onOpenDataCenter={() => setView("data-center")}
          onOpenAi={() => setView("ai-diagnosis")}
          onOpenSettings={() => setView("settings")}
          {...accountBoundary}
        />
      )}
      {view === "analytics" && <AnalyticsCenterView overview={overview} onOpenAi={() => setView("ai-diagnosis")} />}
      {view === "action-center" && (
        <ActionCenterView
          onOpenAi={() => setView("ai-diagnosis")}
          onOpenDataCenter={() => setView("data-center")}
          {...accountBoundary}
        />
      )}
      {view === "table-lens" && <StatementTableLensView lens={tableLens} />}
      {view === "data-center" && (
        <DataCenterView
          data={data}
          reports={reports}
          filter={filter}
          filterCounts={filterCounts}
          onFilterChange={setFilter}
          metricLayer={metricLayer}
          lens={tableLens}
        />
      )}
      {view === "ai-diagnosis" && <AiDiagnosisView data={data} overview={overview} session={aiChatSession} onSessionChange={setAiChatSession} onStreamAbortReady={registerAiStreamAbort} />}
      {view === "settings" && <SettingsView data={data} user={user} {...accountBoundary} />}
      {view === "architecture" && <ArchitectureView data={data} overview={overview} metricLayer={metricLayer} />}
    </>
  );

  if (isPhoneLayout) {
    const mobileActiveContent = !isLoading && data && (
      <>
        {view === "dashboard" && (
          <MobileDashboard
            overview={overview}
            fallbackPeriod={data.summary.latest_period}
            actions={mobileActions?.items ?? null}
            onOpenAnalytics={() => setView("analytics")}
            onOpenActionCenter={() => setView("action-center")}
          />
        )}
        {view === "analytics" && <MobileAnalytics overview={overview} onOpenAi={() => setView("ai-diagnosis")} />}
        {view === "action-center" && (
          <ActionCenterView
            onOpenAi={() => setView("ai-diagnosis")}
            onOpenDataCenter={() => setView("data-center")}
            variant="mobile"
            onActionsChange={setMobileActions}
            {...accountBoundary}
          />
        )}
        {view === "table-lens" && (
          <div className="mobile-secondary-page">
            <StatementTableLensView lens={tableLens} variant="mobile" />
          </div>
        )}
        {view === "data-center" && (
          <div className="mobile-secondary-page">
            <DataCenterView
              data={data}
              reports={reports}
              filter={filter}
              filterCounts={filterCounts}
              onFilterChange={setFilter}
              metricLayer={metricLayer}
              lens={tableLens}
              variant="mobile"
            />
          </div>
        )}
        {view === "ai-diagnosis" && (
          <AiChatWorkspace
            data={data}
            overview={overview}
            variant="mobile"
            session={aiChatSession}
            onSessionChange={setAiChatSession}
            onNavigateDataCenter={() => setView("data-center")}
            onStreamAbortReady={registerAiStreamAbort}
          />
        )}
        {view === "settings" && (
          <div className="mobile-secondary-page">
            <SettingsView data={data} user={user} {...accountBoundary} />
          </div>
        )}
        {view === "architecture" && (
          <div className="mobile-secondary-page">
            <ArchitectureView data={data} overview={overview} metricLayer={metricLayer} />
          </div>
        )}
      </>
    );
    return (
      <>
        <MobileAppShell
          view={view}
          period={overview?.latest_period ?? data?.summary.latest_period ?? null}
          roleLabel={user.roleLabel}
          userName={user.name}
          isLoading={isLoading}
          isRescanning={isRescanning}
          isRefreshingSnapshot={isRefreshingSnapshot}
          rescanError={operationErrors.rescan}
          refreshSnapshotError={operationErrors.refresh}
          loadError={error}
          onRetryLoad={loadReports}
          onNavigate={setView}
          onRescan={handleRescan}
          onRefreshSnapshot={handleRefreshMetricSnapshot}
          onOpenHelp={() => setIsTourOpen(true)}
          onLogout={handleLogout}
        >
          {isLoading && <MobileDashboardSkeleton />}
          {mobileActiveContent}
        </MobileAppShell>
        <ProductTour open={isTourOpen} mobile onClose={() => setIsTourOpen(false)} onNavigate={handleTourNavigate} />
      </>
    );
  }

  return (
    <main className="app-frame">
      <aside className="sidebar">
        <div className="brand-block">
          <div className="brand-mark">YR</div>
          <div>
            <strong>昱辰精密经营智能驾驶舱</strong>
            <span>Executive Intelligence</span>
          </div>
        </div>
        <nav className="side-nav" aria-label="主导航">
          {primaryNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                className={view === item.key ? "nav-item active" : "nav-item"}
                key={item.key}
                data-tour={`nav-${item.key}`}
                onClick={() => setView(item.key)}
              >
                <Icon size={18} />
                <span>
                  <strong>{item.label}</strong>
                  <small>{item.helper}</small>
                </span>
              </button>
            );
          })}
        </nav>
        <SidebarOperatorPanel
          isLoading={isLoading}
          isRescanning={isRescanning}
          isRefreshingSnapshot={isRefreshingSnapshot}
          user={user}
          onRescan={handleRescan}
          onRefreshSnapshot={handleRefreshMetricSnapshot}
          onLogout={handleLogout}
          onOpenHelp={() => setIsTourOpen(true)}
        />
      </aside>

      <section className="content-shell">
        <DesktopOperationErrors initialError={error} rescanError={operationErrors.rescan} refreshError={operationErrors.refresh} />
        {isLoading && <LoadingPanel />}
        {desktopActiveContent}
      </section>
      {!isLoading && data && view !== "ai-diagnosis" && (
        <FloatingAiAssistant data={data} overview={overview} session={aiChatSession} onSessionChange={setAiChatSession} onStreamAbortReady={registerAiStreamAbort} />
      )}
      <ProductTour open={isTourOpen} onClose={() => setIsTourOpen(false)} onNavigate={handleTourNavigate} />
    </main>
  );
}

interface LoginCredentials {
  username: string;
  password: string;
}

export function LoginView({
  onLogin,
  demoLogin = publicDemoLoginDefaults,
}: {
  onLogin: (credentials: LoginCredentials) => Promise<void>;
  demoLogin?: PublicDemoLoginDefaults;
}) {
  const [username, setUsername] = useState(demoLogin.username);
  const [password, setPassword] = useState(demoLogin.password);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!username.trim() || !password) {
      setLoginError("请输入账号和密码。");
      return;
    }
    setIsLoggingIn(true);
    setLoginError(null);
    try {
      await onLogin({ username: username.trim(), password });
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : "登录失败，请检查后端服务。");
    } finally {
      setIsLoggingIn(false);
    }
  }
  return (
    <main className="login-screen">
      <div className="login-orb login-orb-a" />
      <div className="login-orb login-orb-b" />
      <section className="login-panel">
        <div className="brand-block login-brand">
          <div className="brand-mark">YR</div>
          <div>
            <strong>昱辰精密经营智能驾驶舱</strong>
            <span>开源经营分析驾驶舱</span>
          </div>
        </div>
        <div className="login-copy">
          <p className="panel-kicker">安全入口</p>
          <h1>进入昱辰精密经营智能驾驶舱。</h1>
          <p>报表、AI 诊断、行动跟进和导出报告都接入权限与审计。先确认身份，再进入经营数据。</p>
        </div>
        <div className="login-signal-row" aria-label="核心能力">
          <span>指标快照</span>
          <span>AI 诊断</span>
          <span>行动闭环</span>
          <span>审计留痕</span>
        </div>
        {demoLogin.enabled && (
          <p className="login-demo-note">
            <strong>公开演示账号已预填</strong>
            点击“进入系统”即可体验完整功能。
          </p>
        )}
        <form className="login-form" onSubmit={submitLogin}>
          <label>
            <span>账号</span>
            <input autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} placeholder="请输入账号" />
          </label>
          <label>
            <span>密码</span>
            <input autoComplete="current-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="请输入密码" />
          </label>
          {loginError && <div className="login-error">{loginError}</div>}
          <button className="primary-button login-button" type="submit" disabled={isLoggingIn}>
            {isLoggingIn ? "登录中" : "进入系统"}
          </button>
        </form>
      </section>
      <section className="login-evidence">
        <div className="login-evidence-head">
          <p className="panel-kicker">Executive Intelligence</p>
          <h2>从报表到经营动作，一屏闭环。</h2>
          <p>上传、快照、AI、行动、导出和审计都能被追踪，每个结论都能回到报表单元格。</p>
        </div>
        <div className="login-kpi-stack">
          <article>
            <span>演示数据</span>
            <strong>42 个月</strong>
            <small>2023-01 至 2026-06 合成报表</small>
          </article>
          <article>
            <span>AI 模式</span>
            <strong>BYOK</strong>
            <small>自带密钥，服务端不留存</small>
          </article>
        </div>
        <div className="permission-preview">
          <span>老板 / 管理员：全量经营数据</span>
          <span>报表透视：利润表与资产负债表</span>
          <span>AI 经营诊断：可追问、可复盘</span>
          <span>导出审计：报告生成留痕</span>
        </div>
        <div className="login-flow-preview">
          {["报表进入", "指标快照", "AI 解释", "行动复盘"].map((item, index) => (
            <div key={item}>
              <i>{String(index + 1).padStart(2, "0")}</i>
              <span>{item}</span>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

function SidebarOperatorPanel({
  isLoading,
  isRescanning,
  isRefreshingSnapshot,
  user,
  onRescan,
  onRefreshSnapshot,
  onLogout,
  onOpenHelp,
}: {
  isLoading: boolean;
  isRescanning: boolean;
  isRefreshingSnapshot: boolean;
  user: SessionUser;
  onRescan: () => void;
  onRefreshSnapshot: () => void;
  onLogout: () => void;
  onOpenHelp: () => void;
}) {
  const [isPanelCollapsed, setIsPanelCollapsed] = useState(true);

  useEffect(() => {
    setIsPanelCollapsed(false);
    const timer = window.setTimeout(() => setIsPanelCollapsed(true), 2800);
    return () => window.clearTimeout(timer);
  }, [user.roleLabel, user.name]);

  return (
    <div className={isPanelCollapsed ? "side-operator-panel collapsed" : "side-operator-panel"} aria-label="身份与系统操作" data-tour="help-dock">
      <div className="operator-identity">
        <ShieldCheck size={18} />
        <span>
          <strong>{user.roleLabel}</strong>
          <small>{user.name}</small>
        </span>
        <button className="operator-help-button compact" type="button" onClick={onOpenHelp} data-tour="help" title="打开产品导引">
          <CircleHelp size={15} />
          <span>帮助</span>
        </button>
      </div>
      {isPanelCollapsed ? (
        <button className="operator-expand-chip full" type="button" onClick={() => setIsPanelCollapsed(false)} aria-label="展开系统操作">
          更多操作
        </button>
      ) : (
        <>
          <div className="operator-actions">
            <button
              className="operator-action primary"
              onClick={onRefreshSnapshot}
              disabled={isLoading || isRefreshingSnapshot}
              title="刷新指标快照并让首页优先读取快照"
              aria-label="刷新指标快照"
            >
              <RefreshCw size={17} />
              <span>{isRefreshingSnapshot ? "快照中" : "刷快照"}</span>
            </button>
            <button className="operator-action primary" onClick={onRescan} disabled={isLoading || isRescanning} title="重新扫描报表目录" aria-label="重新扫描报表目录">
              <RefreshCw size={17} />
              <span>{isRescanning ? "扫描中" : "重扫"}</span>
            </button>
            <button className="operator-action" onClick={onLogout} title="退出登录" aria-label="退出登录">
              <LogOut size={17} />
              <span>退出</span>
            </button>
          </div>
          <button className="operator-expand-chip full" type="button" onClick={() => setIsPanelCollapsed(true)} aria-label="收起系统操作">
            收起
          </button>
        </>
      )}
    </div>
  );
}

/** 后端一律返回 ISO 时间戳，落到界面上必须换成本地时区的人话。 */
function formatTimestamp(value: string | null | undefined) {
  if (!value) return "待确认";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function ErrorNotice({ message, title = "接口未连通" }: { message: string; title?: string }) {
  return (
    <section className="notice error" role="alert">
      <AlertTriangle size={18} />
      <strong>{title}</strong>
      <span>{message}</span>
    </section>
  );
}

export function DesktopOperationErrors({
  initialError,
  rescanError,
  refreshError,
}: {
  initialError: string | null;
  rescanError: string | null;
  refreshError: string | null;
}) {
  return (
    <>
      {initialError && <ErrorNotice message={initialError} />}
      {rescanError && <ErrorNotice title="重新扫描失败" message={rescanError} />}
      {refreshError && <ErrorNotice title="指标刷新失败" message={refreshError} />}
    </>
  );
}

function LoadingPanel() {
  return (
    <section className="loading-panel">
      <div className="loader" />
      <div>
        <strong>正在读取报表目录</strong>
        <p>系统会识别文件年月、读取状态、利润表和资产负债表命中情况。</p>
      </div>
    </section>
  );
}

function DashboardView({
  data,
  overview,
  onOpenDataCenter,
  onOpenAi,
  onOpenSettings,
  accountEpoch,
  isAccountEpochCurrent,
  registerAccountAbort,
}: {
  data: ReportScanResponse;
  overview: DashboardOverviewResponse | null;
  onOpenDataCenter: () => void;
  onOpenAi: () => void;
  onOpenSettings: () => void;
} & AccountAsyncBoundary) {
  const latest = overview?.latest_metric;
  const canAskAi = hasUsableAiContext(overview);
  const [settings, setSettings] = useState<ManagementSettings | null>(null);
  const [exportAudit, setExportAudit] = useState<ExportAuditEntry[]>([]);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [chartInsight, setChartInsight] = useState<AiDiagnosisResponse | null>(null);
  const [chartInsightTitle, setChartInsightTitle] = useState<string | null>(null);
  const [isChartInsightLoading, setIsChartInsightLoading] = useState(false);
  const [isAiConfigOpen, setIsAiConfigOpen] = useState(false);
  const pendingInsightRef = useRef<{ title: string; question: string } | null>(null);
  const mountedRef = useRef(false);
  const exportAbortRef = useRef<AbortController | null>(null);
  const insightAbortRef = useRef<AbortController | null>(null);
  const primaryRisk = overview?.risk_signals[0] ?? null;
  const headline =
    overview?.latest_period && primaryRisk
      ? `${overview.latest_period} 先处理「${primaryRisk.title}」。`
      : overview?.latest_period && latest
        ? `${overview.latest_period} 先看利润、现金、库存和负债四件事。`
      : "数据底座已可用，等待指标层接入。";

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      exportAbortRef.current?.abort();
      insightAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchManagementSettings(), fetchExportAudit()])
      .then(([settingsResponse, auditResponse]) => {
        if (cancelled) return;
        setSettings(settingsResponse);
        setExportAudit(auditResponse);
      })
      .catch(() => {
        if (!cancelled) setExportAudit([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function refreshAudit(signal?: AbortSignal) {
    try {
      const response = await fetchExportAudit(signal);
      if (mountedRef.current && isAccountEpochCurrent(accountEpoch) && !signal?.aborted) setExportAudit(response);
    } catch {
      if (mountedRef.current && isAccountEpochCurrent(accountEpoch) && !signal?.aborted) setExportAudit([]);
    }
  }

  async function handleExportReport() {
    exportAbortRef.current?.abort();
    const controller = new AbortController();
    exportAbortRef.current = controller;
    const unregisterAbort = registerAccountAbort(controller);
    setIsExporting(true);
    setExportMessage(null);
    try {
      const response = await exportManagementReport(overview?.latest_period ?? data.summary.latest_period, controller.signal);
      if (!mountedRef.current || !isAccountEpochCurrent(accountEpoch) || controller.signal.aborted) return;
      downloadTextFile(response.file_name, response.content, response.content_type);
      setExportMessage(`已生成 ${response.file_name}，审计编号 #${response.audit_id}。`);
      await refreshAudit(controller.signal);
    } catch (error) {
      if (mountedRef.current && isAccountEpochCurrent(accountEpoch) && !controller.signal.aborted && !isAbortError(error)) {
        setExportMessage(error instanceof Error ? `导出失败：${error.message}` : "导出失败。");
      }
    } finally {
      unregisterAbort();
      if (exportAbortRef.current === controller) exportAbortRef.current = null;
      if (mountedRef.current && isAccountEpochCurrent(accountEpoch)) setIsExporting(false);
    }
  }

  async function handleChartInsight(title: string, question: string) {
    if (!canAskAi) {
      pendingInsightRef.current = null;
      setChartInsightTitle(title);
      setChartInsight({
        mode: "local_rules",
        provider: "local",
        model: null,
        period_key: overview?.latest_period ?? data.summary.latest_period,
        conclusion: "最新期间暂无可用于 AI 解读的经营指标。",
        confidence: 0,
        evidence: [],
        actions: ["先到数据中心补齐并确认至少一项本期经营指标，再发起图表追问。"],
        gaps: ["当前只有期间或质量元数据，没有已观测经营数值。"],
        raw_text: null,
      });
      return;
    }
    if (!getAiRuntimeConfigSummary() && !hasAcceptedLocalRules()) {
      pendingInsightRef.current = { title, question };
      setIsAiConfigOpen(true);
      return;
    }
    setIsChartInsightLoading(true);
    setChartInsightTitle(title);
    setChartInsight(null);
    insightAbortRef.current?.abort();
    const controller = new AbortController();
    insightAbortRef.current = controller;
    const unregisterAbort = registerAccountAbort(controller);
    try {
      const response = await fetchAiDiagnosis(question, overview?.latest_period ?? data.summary.latest_period, [], controller.signal);
      if (!mountedRef.current || !isAccountEpochCurrent(accountEpoch) || controller.signal.aborted) return;
      setChartInsight(response);
    } catch (error) {
      if (mountedRef.current && isAccountEpochCurrent(accountEpoch) && !controller.signal.aborted && !isAbortError(error)) setChartInsight({
        mode: "local_rules",
        provider: "local",
        model: null,
        period_key: overview?.latest_period ?? data.summary.latest_period,
        conclusion: error instanceof Error ? `图表解读失败：${error.message}` : "图表解读失败。",
        confidence: 0,
        evidence: [],
        actions: ["稍后重试，或进入 AI 诊断页手动追问。"],
        gaps: ["AI 图表解读接口暂不可用。"],
        raw_text: null,
      });
    } finally {
      unregisterAbort();
      if (insightAbortRef.current === controller) {
        insightAbortRef.current = null;
        if (mountedRef.current && isAccountEpochCurrent(accountEpoch)) setIsChartInsightLoading(false);
      }
    }
  }

  return (
    <div className="page-stack dashboard-home">
      <section className="executive-focus-hero" data-tour="home-focus">
        <div className="focus-atmosphere" aria-hidden="true" />
        <div className="focus-topbar">
          <p className="panel-kicker">老板今天先看这个</p>
          <span className="focus-period-chip">{overview?.latest_period ?? data.summary.latest_period ?? "待确认"}</span>
        </div>
        <div className="focus-main">
          <div className="focus-copy">
            <h2>{headline}</h2>
            <p>{primaryRisk?.detail ?? overview?.management_summary[0] ?? "系统会把经营结果、风险和行动压缩到首页第一屏，报表缺口放到数据中心处理。"}</p>
            <div className="focus-actions">
              <button className="primary-button icon-button" onClick={onOpenAi}>
                <Bot size={17} />
                <span>让 AI 给处理顺序</span>
              </button>
              <button className="secondary-button icon-button" onClick={handleExportReport} disabled={isExporting}>
                <FileSearch size={17} />
                <span>{isExporting ? "生成中" : "导出经营会报告"}</span>
              </button>
            </div>
          </div>
          <aside className="focus-risk-card">
            <span>首要风险</span>
            <strong>{primaryRisk?.title ?? "暂无严重风险"}</strong>
            <p>{primaryRisk?.action ?? "保持利润质量、现金安全线和库存周转的月度复盘。"}</p>
            <button type="button" onClick={onOpenAi}>追问原因</button>
          </aside>
        </div>
      </section>

      <section className="boss-kpi-strip" aria-label="老板核心指标">
        <BossKpi label="本月营收" value={formatMoney(latest?.revenue)} helper="看规模" icon={BarChart3} />
        <BossKpi label="利润总额" value={formatMoney(latest?.profit_total)} helper="看赚钱能力" icon={Target} tone={(latest?.profit_total ?? 0) > 0 ? "good" : "warn"} />
        <BossKpi label="现金余额" value={formatMoney(latest?.cash)} helper="看安全垫" icon={WalletCards} />
        <BossKpi label="库存余额" value={formatMoney(latest?.inventory)} helper="看资金占用" icon={Package} tone="warn" />
        <BossKpi label="负债率" value={formatPercent(latest?.debt_ratio)} helper="看杠杆压力" icon={Percent} tone={(latest?.debt_ratio ?? 0) > 0.55 ? "warn" : "good"} />
      </section>

      <BossActionLane
        risk={primaryRisk}
        overview={overview}
        onOpenDataCenter={onOpenDataCenter}
        onOpenSettings={onOpenSettings}
      />

      {overview ? <ExecutivePanorama overview={overview} settings={settings} onChartInsight={handleChartInsight} canAskAi={canAskAi} /> : null}

      {(chartInsightTitle || isChartInsightLoading) && (
        <ChartInsightPanel title={chartInsightTitle ?? "图表解读"} diagnosis={chartInsight} isLoading={isChartInsightLoading} />
      )}

      {overview?.trends.length ? <TrendBoard trends={overview.trends} /> : null}

      <section className="insight-grid executive-insights compact-insights">
        <RiskPanel risks={overview?.risk_signals ?? []} overview={overview} />
        <ManagementSummaryPanel overview={overview} />
        {(exportMessage || exportAudit.length > 0) && <ExportCloseLoop message={exportMessage} audit={exportAudit} />}
      </section>

      <AiConfigDialog
        open={isAiConfigOpen}
        onClose={() => {
          pendingInsightRef.current = null;
          setIsAiConfigOpen(false);
        }}
        onUseLocalRules={() => {
          acceptLocalRules();
          setIsAiConfigOpen(false);
          resumePendingInsight();
        }}
        onSaved={(model) => {
          if (model === "本地规则") acceptLocalRules();
          resumePendingInsight();
        }}
      />
    </div>
  );

  function resumePendingInsight() {
    const pending = pendingInsightRef.current;
    pendingInsightRef.current = null;
    if (pending) void handleChartInsight(pending.title, pending.question);
  }
}

function ActionCenterView({
  onOpenAi,
  onOpenDataCenter,
  variant = "desktop",
  onActionsChange,
  accountEpoch,
  isAccountEpochCurrent,
  registerAccountAbort,
}: {
  onOpenAi: () => void;
  onOpenDataCenter: () => void;
  variant?: "desktop" | "mobile";
  onActionsChange?: (response: ActionCenterResponse) => void;
} & AccountAsyncBoundary) {
  const [actionCenter, setActionCenter] = useState<ActionCenterResponse | null>(null);
  const [isLoadingActions, setIsLoadingActions] = useState(true);
  const [actionFetchError, setActionFetchError] = useState<string | null>(null);
  const [actionMutationError, setActionMutationError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [updatingActionId, setUpdatingActionId] = useState<string | null>(null);
  const [isManualFormOpen, setIsManualFormOpen] = useState(false);
  const [manualActionErrors, setManualActionErrors] = useState<Partial<Record<"title" | "evidence" | "next_action" | "due_date", string>>>({});
  const [manualAction, setManualAction] = useState<ActionItemCreate>({
    title: "",
    period_key: "",
    priority: "P1",
    owner: "",
    due_date: "",
    evidence: "",
    next_action: "",
  });
  const mountedRef = useRef(false);
  const loadGenerationRef = useRef(0);
  const loadAbortRef = useRef<AbortController | null>(null);
  const mutationAbortControllersRef = useRef(new Set<AbortController>());
  const manualActionFormRef = useRef<HTMLFormElement | null>(null);

  const loadActionCenter = useCallback(
    () => {
      loadAbortRef.current?.abort();
      const controller = new AbortController();
      loadAbortRef.current = controller;
      const generation = ++loadGenerationRef.current;
      const unregisterAbort = registerAccountAbort(controller);
      setIsLoadingActions(true);
      setActionFetchError(null);
      fetchActionCenter(controller.signal)
        .then((response) => {
          if (mountedRef.current && generation === loadGenerationRef.current && isAccountEpochCurrent(accountEpoch) && !controller.signal.aborted) {
            setActionCenter(response);
            onActionsChange?.(response);
            setActionFetchError(null);
          }
        })
        .catch((error: Error) => {
          if (mountedRef.current && generation === loadGenerationRef.current && isAccountEpochCurrent(accountEpoch) && !controller.signal.aborted && !isAbortError(error)) {
            setActionFetchError(`行动中心读取失败：${error.message}`);
          }
        })
        .finally(() => {
          unregisterAbort();
          if (loadAbortRef.current === controller) loadAbortRef.current = null;
          if (mountedRef.current && generation === loadGenerationRef.current && isAccountEpochCurrent(accountEpoch)) setIsLoadingActions(false);
        });
    },
    [accountEpoch, isAccountEpochCurrent, onActionsChange, registerAccountAbort],
  );

  useEffect(() => {
    mountedRef.current = true;
    loadActionCenter();
    return () => {
      mountedRef.current = false;
      loadGenerationRef.current += 1;
      loadAbortRef.current?.abort();
      mutationAbortControllersRef.current.forEach((controller) => controller.abort());
      mutationAbortControllersRef.current.clear();
    };
  }, [loadActionCenter]);

  async function handleUpdateAction(actionId: string, payload: ActionItemUpdate) {
    const controller = new AbortController();
    mutationAbortControllersRef.current.add(controller);
    const unregisterAbort = registerAccountAbort(controller);
    setUpdatingActionId(actionId);
    setActionMessage(null);
    setActionMutationError(null);
    try {
      await updateActionItem(actionId, payload, controller.signal);
      if (!mountedRef.current || !isAccountEpochCurrent(accountEpoch) || controller.signal.aborted) return;
      setActionMessage("行动状态已保存，并写入审计记录。");
      loadActionCenter();
    } catch (error) {
      if (mountedRef.current && isAccountEpochCurrent(accountEpoch) && !controller.signal.aborted && !isAbortError(error)) {
        setActionMutationError(error instanceof Error ? `行动更新失败：${error.message}` : "行动更新失败。");
      }
    } finally {
      unregisterAbort();
      mutationAbortControllersRef.current.delete(controller);
      if (mountedRef.current && isAccountEpochCurrent(accountEpoch)) setUpdatingActionId(null);
    }
  }

  async function handleCreateAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validationErrors: typeof manualActionErrors = {};
    if (!manualAction.title.trim()) validationErrors.title = "请填写行动标题。";
    if (!manualAction.evidence.trim()) validationErrors.evidence = "请填写行动证据。";
    if (!manualAction.next_action.trim()) validationErrors.next_action = "请填写下一步动作。";
    if (manualAction.due_date && !/^\d{4}-\d{2}-\d{2}$/.test(manualAction.due_date)) validationErrors.due_date = "请使用有效日期。";
    if (Object.keys(validationErrors).length) {
      setManualActionErrors(validationErrors);
      window.requestAnimationFrame(() => {
        if (!mountedRef.current) return;
        manualActionFormRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      });
      return;
    }
    const controller = new AbortController();
    mutationAbortControllersRef.current.add(controller);
    const unregisterAbort = registerAccountAbort(controller);
    setUpdatingActionId("manual-new");
    setActionMutationError(null);
    setActionMessage(null);
    try {
      await createActionItem({
        ...manualAction,
        title: manualAction.title.trim(),
        period_key: manualAction.period_key?.trim() || actionCenter?.period_key || null,
        owner: manualAction.owner?.trim() || null,
        due_date: manualAction.due_date?.trim() || null,
        evidence: manualAction.evidence.trim(),
        next_action: manualAction.next_action.trim(),
      }, controller.signal);
      if (!mountedRef.current || !isAccountEpochCurrent(accountEpoch) || controller.signal.aborted) return;
      setManualAction({ title: "", period_key: "", priority: "P1", owner: "", due_date: "", evidence: "", next_action: "" });
      setManualActionErrors({});
      setIsManualFormOpen(false);
      setActionMessage("人工行动项已创建，并进入行动中心跟进队列。");
      loadActionCenter();
    } catch (error) {
      if (mountedRef.current && isAccountEpochCurrent(accountEpoch) && !controller.signal.aborted && !isAbortError(error)) {
        setActionMutationError(error instanceof Error ? `行动创建失败：${error.message}` : "行动创建失败。");
      }
    } finally {
      unregisterAbort();
      mutationAbortControllersRef.current.delete(controller);
      if (mountedRef.current && isAccountEpochCurrent(accountEpoch)) setUpdatingActionId(null);
    }
  }

  const items = actionCenter?.items ?? [];
  const mobileActionState = buildMobileActionViewState(actionCenter, isLoadingActions, actionFetchError);
  const p0Items = items.filter((item) => item.priority === "P0");
  const firstAction = items[0];
  const manualActionErrorCount = Object.values(manualActionErrors).filter(Boolean).length;
  const manualActionForm = (
    <form className="manual-action-form" ref={manualActionFormRef} onSubmit={handleCreateAction} noValidate>
      {manualActionErrorCount > 0 && (
        <div className="manual-action-error-summary" role="alert" aria-live="assertive">
          请检查 {manualActionErrorCount} 个必填项或格式问题后再保存。
        </div>
      )}
      <label className="manual-action-field" htmlFor="manual-action-title">
        <span>行动标题 <b aria-hidden="true">*</b></span>
        <input
          id="manual-action-title"
          value={manualAction.title}
          onChange={(event) => {
            setManualAction((current) => ({ ...current, title: event.target.value }));
            setManualActionErrors((current) => ({ ...current, title: undefined }));
          }}
          placeholder="例如：复盘现金回款节奏"
          required
          aria-invalid={Boolean(manualActionErrors.title)}
          aria-describedby={manualActionErrors.title ? "manual-action-title-error" : undefined}
        />
        {manualActionErrors.title && <small id="manual-action-title-error" className="manual-action-field-error">{manualActionErrors.title}</small>}
      </label>
      <div className="manual-action-row">
        <label className="manual-action-field" htmlFor="manual-action-priority">
          <span>优先级</span>
          <select id="manual-action-priority" value={manualAction.priority} onChange={(event) => setManualAction((current) => ({ ...current, priority: event.target.value as "P0" | "P1" | "P2" }))}>
            <option value="P0">P0 今日优先</option>
            <option value="P1">P1 本周推进</option>
            <option value="P2">P2 数据补齐</option>
          </select>
        </label>
        <label className="manual-action-field" htmlFor="manual-action-owner">
          <span>负责人</span>
          <input id="manual-action-owner" value={manualAction.owner ?? ""} onChange={(event) => setManualAction((current) => ({ ...current, owner: event.target.value }))} placeholder="例如：财务负责人" />
        </label>
        <label className="manual-action-field" htmlFor="manual-action-due-date">
          <span>截止日期</span>
          <input
            id="manual-action-due-date"
            type="date"
            value={manualAction.due_date ?? ""}
            onChange={(event) => {
              setManualAction((current) => ({ ...current, due_date: event.target.value }));
              setManualActionErrors((current) => ({ ...current, due_date: undefined }));
            }}
            aria-invalid={Boolean(manualActionErrors.due_date)}
            aria-describedby={manualActionErrors.due_date ? "manual-action-due-date-error" : undefined}
          />
          {manualActionErrors.due_date && <small id="manual-action-due-date-error" className="manual-action-field-error">{manualActionErrors.due_date}</small>}
        </label>
      </div>
      <label className="manual-action-field" htmlFor="manual-action-evidence">
        <span>行动证据 <b aria-hidden="true">*</b></span>
        <textarea id="manual-action-evidence" value={manualAction.evidence} onChange={(event) => {
          setManualAction((current) => ({ ...current, evidence: event.target.value }));
          setManualActionErrors((current) => ({ ...current, evidence: undefined }));
        }} placeholder="为什么要做这件事？" required aria-invalid={Boolean(manualActionErrors.evidence)} aria-describedby={manualActionErrors.evidence ? "manual-action-evidence-error" : undefined} />
        {manualActionErrors.evidence && <small id="manual-action-evidence-error" className="manual-action-field-error">{manualActionErrors.evidence}</small>}
      </label>
      <label className="manual-action-field" htmlFor="manual-action-next-action">
        <span>下一步动作 <b aria-hidden="true">*</b></span>
        <textarea id="manual-action-next-action" value={manualAction.next_action} onChange={(event) => {
          setManualAction((current) => ({ ...current, next_action: event.target.value }));
          setManualActionErrors((current) => ({ ...current, next_action: undefined }));
        }} placeholder="谁先做什么？" required aria-invalid={Boolean(manualActionErrors.next_action)} aria-describedby={manualActionErrors.next_action ? "manual-action-next-action-error" : undefined} />
        {manualActionErrors.next_action && <small id="manual-action-next-action-error" className="manual-action-field-error">{manualActionErrors.next_action}</small>}
      </label>
      <button className="primary-button icon-button" type="submit" disabled={updatingActionId === "manual-new"}>
        <Plus size={17} />
        <span>{updatingActionId === "manual-new" ? "创建中" : "保存行动项"}</span>
      </button>
    </form>
  );

  if (variant === "mobile") {
    return (
      <div className="page-stack mobile-action-page">
        <section className="mobile-action-conclusion">
          <p className="panel-kicker">行动中心</p>
          <h2>{mobileActionState.headline}</h2>
          <p>{mobileActionState.detail}</p>
          {actionMutationError && <div className="chat-error">{actionMutationError}</div>}
          {mobileActionState.canRetry && (
            <button className="secondary-button icon-button" type="button" onClick={() => loadActionCenter()}>
              <RefreshCw size={17} />
              <span>重新读取行动项</span>
            </button>
          )}
          {actionMessage && <div className="success-note">{actionMessage}</div>}
        </section>

        <section className="mobile-action-summary" aria-label="行动优先级汇总">
          <MetricMini label="行动总数" value={mobileActionState.summary.total} />
          <MetricMini label="P0 今日优先" value={mobileActionState.summary.p0} tone={mobileActionState.p0Tone} />
          <MetricMini label="P1 本周推进" value={mobileActionState.summary.p1} />
          <MetricMini label="P2 数据补齐" value={mobileActionState.summary.p2} />
        </section>

        <section className={`manual-action-panel mobile-action-create${isManualFormOpen ? "" : " collapsed"}`}>
          <button
            className="secondary-button icon-button"
            type="button"
            onClick={() => setIsManualFormOpen((open) => !open)}
            aria-expanded={isManualFormOpen}
          >
            {isManualFormOpen ? <ChevronUp size={17} /> : <Plus size={17} />}
            <span>{isManualFormOpen ? "收起表单" : "新增行动项"}</span>
          </button>
          {isManualFormOpen && <div className="mobile-action-form">{manualActionForm}</div>}
        </section>

        <section className="mobile-action-list" aria-label="按优先级排列的行动项">
          {mobileActionState.orderedItems.map((item) => (
            <ActionCard item={item} key={item.id} onUpdate={handleUpdateAction} isUpdating={updatingActionId === item.id} />
          ))}
          {mobileActionState.kind === "empty" && <p className="empty-note">当前没有待跟进的行动项。</p>}
        </section>

        <div className="mobile-action-actions">
          <button className="primary-button icon-button" onClick={onOpenAi}>
            <Bot size={17} />
            <span>让 AI 细化动作</span>
          </button>
          <button className="secondary-button icon-button" onClick={onOpenDataCenter}>
            <Database size={17} />
            <span>核对证据</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page-stack">
      <section className="hero-panel action-hero">
        <div>
          <p className="panel-kicker">行动中心</p>
          <h2>{firstAction ? `先处理：${firstAction.title}` : "把经营风险变成有人负责的动作。"}</h2>
          <p>
            行动中心不新增噪音页面，只把风险、洞察和数据缺口整理成“谁负责、何时看、看什么证据、下一步做什么”。
          </p>
        </div>
        <div className="settings-actions">
          <button className="primary-button icon-button" onClick={onOpenAi}>
            <Bot size={17} />
            <span>让 AI 细化动作</span>
          </button>
          <button className="secondary-button icon-button" onClick={onOpenDataCenter}>
            <Database size={17} />
            <span>核对证据</span>
          </button>
        </div>
      </section>

      {actionFetchError && <div className="chat-error">{actionFetchError}</div>}
      {actionMutationError && <div className="chat-error">{actionMutationError}</div>}
      {actionMessage && <div className="success-note">{actionMessage}</div>}
      <section className="architecture-scoreboard">
        <MetricMini label="行动总数" value={isLoadingActions ? "读取中" : actionCenter?.summary.total ?? 0} />
        <MetricMini label="P0 今日优先" value={actionCenter?.summary.p0_count ?? 0} tone={(actionCenter?.summary.p0_count ?? 0) > 0 ? "warn" : "good"} />
        <MetricMini label="P1 本周推进" value={actionCenter?.summary.p1_count ?? 0} />
        <MetricMini label="P2 数据补齐" value={actionCenter?.summary.p2_count ?? 0} />
      </section>

      <section className={`manual-action-panel${isManualFormOpen ? "" : " collapsed"}`}>
        <div className="manual-action-intro">
          <div>
            <p className="panel-kicker">人工补充</p>
            <h2>把会上的临时决策也纳入跟进。</h2>
            <p>系统自动生成风险动作；需要时再展开，手动补一条关键行动。</p>
          </div>
          <button
            className="secondary-button icon-button"
            type="button"
            onClick={() => setIsManualFormOpen((open) => !open)}
            aria-expanded={isManualFormOpen}
          >
            {isManualFormOpen ? <ChevronUp size={17} /> : <Plus size={17} />}
            <span>{isManualFormOpen ? "收起表单" : "新增行动项"}</span>
          </button>
        </div>
        {isManualFormOpen && manualActionForm}
      </section>

      <section className="action-board">
        <div className="action-column priority">
          <div className="section-head compact">
            <div>
              <h2>P0 今日先处理</h2>
              <p>只放最影响经营判断的事项，避免老板被任务淹没。</p>
            </div>
          </div>
          {(p0Items.length ? p0Items : items.slice(0, 2)).map((item) => (
            <ActionCard item={item} key={item.id} onUpdate={handleUpdateAction} isUpdating={updatingActionId === item.id} />
          ))}
        </div>
        <div className="action-column">
          <div className="section-head compact">
            <div>
              <h2>本周跟进队列</h2>
              <p>由经营洞察和数据质量自动生成，后续可升级为负责人流转。</p>
            </div>
          </div>
          {items.filter((item) => item.priority !== "P0").map((item) => (
            <ActionCard item={item} key={item.id} onUpdate={handleUpdateAction} isUpdating={updatingActionId === item.id} />
          ))}
          {!items.length && <p className="empty-note">{isLoadingActions ? "正在生成行动候选。" : "暂无行动候选，当前经营信号较平稳。"}</p>}
        </div>
      </section>
    </div>
  );
}

function ActionCard({
  item,
  onUpdate,
  isUpdating,
}: {
  item: ActionCenterResponse["items"][number];
  onUpdate: (actionId: string, payload: ActionItemUpdate) => void;
  isUpdating: boolean;
}) {
  const owner = item.owner ?? item.owner_suggestion;
  const [reviewNote, setReviewNote] = useState(item.review_note ?? "");
  const statusOptions = [
    ["suggested", "待确认"],
    ["in_progress", "跟进中"],
    ["done", "已完成"],
    ["reviewed", "已复盘"],
  ];
  return (
    <article className={`action-card ${item.priority.toLowerCase()}`}>
      <div className="action-card-head">
        <span>{item.priority}</span>
        <small>{actionSourceLabel(item.source)} · {item.period_key ?? "当前"}</small>
      </div>
      <h3>{item.title}</h3>
      <p>{item.next_action}</p>
      <div className="action-evidence">证据：{item.evidence}</div>
      <div className="action-meta">
        <span>负责人：{owner}</span>
        <span>截止：{item.due_date ?? item.due_label}</span>
      </div>
      {item.review_note && <div className="action-review-note">复盘：{item.review_note}</div>}
      <div className="action-review-editor">
        <input value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} placeholder="补充复盘备注，例如：已安排财务本周排现金表" />
        <button className="secondary-button" onClick={() => onUpdate(item.id, { review_note: reviewNote })} disabled={isUpdating}>
          保存复盘
        </button>
      </div>
      <div className="action-workflow" aria-label="行动状态流转">
        {statusOptions.map(([status, label]) => (
          <button
            key={status}
            className={`action-status-button ${item.status === status ? "active" : ""}`}
            onClick={() => onUpdate(item.id, { status })}
            disabled={isUpdating}
          >
            {isUpdating && item.status === status ? "保存中" : label}
          </button>
        ))}
      </div>
    </article>
  );
}

function ExportCloseLoop({ message, audit }: { message: string | null; audit: ExportAuditEntry[] }) {
  const latest = audit[0];
  return (
    <section className="export-loop-panel">
      <div>
        <p className="panel-kicker">报告闭环</p>
        <h3>{message ?? "最近经营报告已纳入导出审计。"}</h3>
        <p>{latest ? `最近导出：${latest.file_name} · ${formatTimestamp(latest.created_at)}` : "生成经营报告后，系统会记录导出用户、月份、文件和时间。"}</p>
      </div>
      <div className="export-audit-strip">
        {audit.slice(0, 3).map((item) => (
          <span key={item.id}>#{item.id} {item.period_key ?? "全部"} · {item.export_type}</span>
        ))}
      </div>
    </section>
  );
}

function ChartInsightPanel({
  title,
  diagnosis,
  isLoading,
}: {
  title: string;
  diagnosis: AiDiagnosisResponse | null;
  isLoading: boolean;
}) {
  return (
    <section className="chart-insight-panel">
      <div>
        <p className="panel-kicker">图表 AI 解读</p>
        <h3>{isLoading ? `正在解读「${title}」` : `「${title}」解读结果`}</h3>
      </div>
      {isLoading ? (
        <div className="inline-loading"><span /> 正在读取指标、风险和目标线...</div>
      ) : (
        diagnosis && (
          <div className="chart-insight-content">
            <strong>{diagnosis.conclusion}</strong>
            <div>
              {diagnosis.actions.slice(0, 3).map((action) => (
                <span key={action}>{action}</span>
              ))}
            </div>
            {diagnosis.gaps.length > 0 && <small>缺口：{diagnosis.gaps.join("；")}</small>}
          </div>
        )
      )}
    </section>
  );
}

function BossKpi({
  label,
  value,
  helper,
  icon: Icon,
  tone = "neutral",
}: {
  label: string;
  value: string;
  helper: string;
  icon: typeof Gauge;
  tone?: "neutral" | "good" | "warn";
}) {
  return (
    <article className={`boss-kpi ${tone}`}>
      <div>
        <Icon size={18} />
        <span>{label}</span>
      </div>
      <strong>{value}</strong>
      <small>{helper}</small>
    </article>
  );
}

function BossActionLane({
  risk,
  overview,
  onOpenDataCenter,
  onOpenSettings,
}: {
  risk: RiskSignal | null;
  overview: DashboardOverviewResponse | null;
  onOpenDataCenter: () => void;
  onOpenSettings: () => void;
}) {
  const latest = overview?.latest_metric;
  const actions = risk
    ? [
        ["今天先做", risk.action],
        ["经营会追问", "为什么这个风险会发生，责任部门和复盘时间是什么？"],
        ["需要校准", "检查目标线、安全线是否贴合当前现金、库存和负债状态。"],
      ]
    : [
        ["今天先做", "复核利润、现金、库存、负债四个核心指标。"],
        ["经营会追问", "增长是否带来现金和利润，而不是只带来库存。"],
        ["需要校准", "把年度目标和安全线补齐，避免看板只看结果。"],
      ];
  return (
    <section className="boss-action-lane">
      <div className="boss-action-head">
        <p className="panel-kicker">下一步动作</p>
        <h3>不要停在看板，直接进入经营处理。</h3>
      </div>
      <div className="boss-action-list">
        {actions.map(([title, detail], index) => (
          <article key={title}>
            <span>{index + 1}</span>
            <div>
              <strong>{title}</strong>
              <p>{detail}</p>
            </div>
          </article>
        ))}
      </div>
      <div className="boss-action-side">
        <span>本月毛利率 {formatPercent(latest?.gross_margin)}</span>
        <span>负债率 {formatPercent(latest?.debt_ratio)}</span>
        <button onClick={onOpenDataCenter}>查原始证据</button>
        <button onClick={onOpenSettings}>调目标线</button>
      </div>
    </section>
  );
}

function ExecutiveHealthSummary({
  readiness,
  data,
  overview,
}: {
  readiness: number;
  data: ReportScanResponse;
  overview: DashboardOverviewResponse | null;
}) {
  const latest = overview?.latest_metric;
  return (
    <aside className="executive-health-card" aria-label="经营健康摘要">
      <div>
        <span>数据可信</span>
        <strong>{readiness}%</strong>
        <small>完整报表占比</small>
      </div>
      <div className="health-lines">
        <span>利润 {formatMoney(latest?.profit_total)}</span>
        <span>现金 {formatMoney(latest?.cash)}</span>
        <span>库存 {formatMoney(latest?.inventory)}</span>
        <span>待复核 {data.summary.partial_files} 份</span>
      </div>
    </aside>
  );
}

function DecisionWorkflow({
  onOpenDataCenter,
  onOpenAi,
  onOpenSettings,
}: {
  onOpenDataCenter: () => void;
  onOpenAi: () => void;
  onOpenSettings: () => void;
}) {
  const steps = [
    { step: "01", title: "确认数据", detail: "先看缺口和证据", action: "数据中心", onClick: onOpenDataCenter, icon: Database },
    { step: "02", title: "判断风险", detail: "看利润、现金、库存", action: "留在首页", onClick: undefined, icon: Gauge },
    { step: "03", title: "形成建议", detail: "让 AI 给经营动作", action: "AI 诊断", onClick: onOpenAi, icon: Bot },
    { step: "04", title: "校准目标", detail: "目标线和安全线", action: "目标设置", onClick: onOpenSettings, icon: Settings },
  ];
  return (
    <section className="decision-workflow" aria-label="经营会工作流">
      {steps.map((item) => {
        const Icon = item.icon;
        return (
          <article key={item.step}>
            <span>{item.step}</span>
            <Icon size={18} />
            <div>
              <strong>{item.title}</strong>
              <small>{item.detail}</small>
            </div>
            {item.onClick ? (
              <button onClick={item.onClick}>{item.action}</button>
            ) : (
              <em>{item.action}</em>
            )}
          </article>
        );
      })}
    </section>
  );
}

function ExecutiveCommandCenter({ data, overview }: { data: ReportScanResponse; overview: DashboardOverviewResponse | null }) {
  const latest = overview?.latest_metric;
  const primaryRisk = overview?.risk_signals[0];
  const issueTotal = Object.values(data.summary.issue_counts).reduce((total, count) => total + count, 0);
  const confidence = latest ? Math.round(latest.metric_confidence * 100) : 0;
  const commandConclusion = primaryRisk
    ? `${overview?.latest_period ?? "当前月份"} 先处理“${primaryRisk.title}”，不要只盯收入。`
    : latest
      ? `${latest.period_key} 没有触发严重风险，重点保持现金、利润和库存的平衡。`
      : "指标层还没有形成完整诊断，先处理数据读取和关键指标缺口。";
  const commandActions = primaryRisk
    ? [primaryRisk.action, "把相关月份、指标口径和原始报表证据一起带进经营会。", "设定责任人和复盘时间，避免风险只停留在看板提示。"]
    : ["复核最新月份关键指标。", "把目标线和安全线补齐。", "生成经营会报告草稿。"];

  return (
    <section className="command-center">
      <div className="command-primary">
        <p className="panel-kicker">经营指挥中心</p>
        <h2>{commandConclusion}</h2>
        <p>{primaryRisk?.detail ?? overview?.data_quality_summary ?? "系统会把数据可信、经营风险和管理动作放到同一条链路里。"}</p>
        <div className="command-metrics">
          <MetricMini label="指标置信度" value={`${confidence}%`} tone={confidence >= 90 ? "good" : "warn"} />
          <MetricMini label="风险信号" value={`${overview?.risk_signals.length ?? 0} 条`} tone={overview?.risk_signals.length ? "warn" : "good"} />
          <MetricMini label="质量提示" value={`${issueTotal} 个`} tone={issueTotal ? "warn" : "good"} />
        </div>
      </div>
      <div className="command-queue">
        <div className="panel-title">
          <Target size={18} />
          <h3>本周管理动作</h3>
        </div>
        {commandActions.map((action, index) => (
          <div className="command-action" key={action}>
            <span>{index + 1}</span>
            <p>{action}</p>
          </div>
        ))}
      </div>
      <div className="command-evidence">
        <div className="panel-title">
          <ShieldCheck size={18} />
          <h3>证据链</h3>
        </div>
        <span>最新期间：{overview?.latest_period ?? "待确认"}</span>
        <span>营收证据：{latest?.evidence.revenue ? evidenceText(latest.evidence.revenue) : "待确认"}</span>
        <span>利润证据：{latest?.evidence.profit_total ? evidenceText(latest.evidence.profit_total) : "待确认"}</span>
        <span>数据质量：{overview?.data_quality_summary ?? "待确认"}</span>
      </div>
    </section>
  );
}

function StatementTableLensView({
  lens,
  variant = "desktop",
}: {
  lens: StatementTableLensResponse | null;
  variant?: "desktop" | "mobile";
}) {
  const [statementType, setStatementType] = useState<"all" | "profit" | "balance_sheet">("all");
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [periodFilter, setPeriodFilter] = useState<string>("all");
  const [statementPeriod, setStatementPeriod] = useState("");
  const [search, setSearch] = useState("");
  const rows = lens?.rows ?? [];
  const latestPeriod = lens?.summary.latest_period ?? "";
  useEffect(() => {
    if (!statementPeriod && latestPeriod) setStatementPeriod(latestPeriod);
  }, [latestPeriod, statementPeriod]);
  const filteredRows = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (statementType !== "all" && row.statement_type !== statementType) return false;
      if (yearFilter !== "all" && String(row.year) !== yearFilter) return false;
      if (periodFilter !== "all" && row.period_key !== periodFilter) return false;
      if (!keyword) return true;
      return [row.item_label, row.sheet_name, row.file_name, row.side ?? ""].some((value) => value.toLowerCase().includes(keyword));
    });
  }, [periodFilter, rows, search, statementType, yearFilter]);
  const topLabels = useMemo(() => topStatementLabels(filteredRows, latestPeriod), [filteredRows, latestPeriod]);
  const visibleRows = filteredRows.slice(0, 220);
  const trendOption = useMemo(() => buildStatementTrendOption(filteredRows, topLabels), [filteredRows, topLabels]);
  const heatmapOption = useMemo(() => buildStatementHeatmapOption(filteredRows, lens?.summary.years ?? []), [filteredRows, lens?.summary.years]);
  const latestRows = latestPeriod ? filteredRows.filter((row) => row.period_key === latestPeriod) : [];
  const latestAmount = latestRows.reduce((total, row) => total + Math.abs(row.amount ?? 0), 0);
  const activeStatementPeriod = statementPeriod || latestPeriod || lens?.summary.periods[(lens?.summary.periods.length ?? 1) - 1] || "";

  if (!lens) {
    return (
      <section className="loading-panel">
        <div className="loader" />
        <div>
          <strong>正在整理原始报表明细</strong>
          <p>系统会把利润表和资产负债表拆成科目行，用于横向、纵向和年度对比。</p>
        </div>
      </section>
    );
  }

  return (
    <div className="page-stack">
      <section className="hero-panel table-lens-hero">
        <div>
          <p className="panel-kicker">报表透视</p>
          <h2>按正式财报格式看清利润表和资产负债表。</h2>
          <p>
            当前已整理 {lens.summary.total_rows} 条有效科目行，覆盖 {lens.summary.total_periods} 个期间。先按权威列报口径看报表，再用趋势图和追踪明细复核异常科目。
          </p>
        </div>
        <div className="table-lens-kpis">
          <MetricMini label="利润表行" value={lens.summary.profit_rows} tone="good" />
          <MetricMini label="资产负债行" value={lens.summary.balance_rows} />
          <MetricMini label="最新月金额规模" value={formatMoneyCompact(latestAmount)} tone="warn" />
        </div>
      </section>

      <section className="table-lens-controls">
        <div>
          <span>报表类型</span>
          <select value={statementType} onChange={(event) => setStatementType(event.target.value as "all" | "profit" | "balance_sheet")}>
            <option value="all">全部报表</option>
            <option value="profit">利润表</option>
            <option value="balance_sheet">资产负债表</option>
          </select>
        </div>
        <div>
          <span>年份</span>
          <select value={yearFilter} onChange={(event) => setYearFilter(event.target.value)}>
            <option value="all">全部年份</option>
            {lens.summary.years.map((year) => (
              <option value={year} key={year}>{year}</option>
            ))}
          </select>
        </div>
        <div>
          <span>月份</span>
          <select value={periodFilter} onChange={(event) => setPeriodFilter(event.target.value)}>
            <option value="all">全部月份</option>
            {lens.summary.periods.map((period) => (
              <option value={period} key={period}>{period}</option>
            ))}
          </select>
        </div>
        <label>
          <span>搜索科目</span>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="例如 营业收入、货币资金、应付账款" />
        </label>
      </section>

      <FormalStatementBook lens={lens} period={activeStatementPeriod} onPeriodChange={setStatementPeriod} variant={variant} />

      <section className="table-lens-chart-grid">
        <ChartCard title="重点科目横向趋势" helper="默认取当前筛选下最新月份金额最大的科目，按月份横向比较。">
          {topLabels.length ? <EChart option={trendOption} /> : <div className="empty-chart">暂无可对比科目</div>}
        </ChartCard>
        <ChartCard title="年度月份金额热力" helper="按当前筛选结果汇总金额绝对值，用于定位金额波动集中的年份和月份。">
          {filteredRows.length ? <EChart option={heatmapOption} /> : <div className="empty-chart">暂无热力数据</div>}
        </ChartCard>
      </section>

      <section className="statement-table-panel">
        <div className="section-head compact">
          <div>
            <h2>科目追踪明细</h2>
            <p>正式报表用于看整体列报，追踪明细用于搜索单科目、跨月份复核和回到原始 Excel 证据。</p>
          </div>
          <span className="table-count">匹配 {filteredRows.length} 行</span>
        </div>
        {variant === "mobile" && <p className="mobile-table-scroll-hint">左右滑动查看完整表格</p>}
        <div
          className="statement-table-wrap"
          aria-label={variant === "mobile" ? "完整财务报表，可左右滑动" : undefined}
          role={variant === "mobile" ? "region" : undefined}
          tabIndex={variant === "mobile" ? 0 : undefined}
        >
          <table className="statement-table">
            <thead>
              <tr>
                <th>年份</th>
                <th>月份</th>
                <th>报表</th>
                <th>科目</th>
                <th>当前金额</th>
                <th>累计 / 期初</th>
                <th>上期</th>
                <th>来源</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => (
                <tr key={row.id}>
                  <td>{row.year}</td>
                  <td>{row.period_key}</td>
                  <td>
                    <strong>{row.statement_label}</strong>
                    <small>{row.side ?? row.sheet_name}</small>
                  </td>
                  <td>{row.item_label}</td>
                  <td className="numeric">{formatMoney(row.amount)}</td>
                  <td className="numeric">{formatMoney(row.ytd_amount ?? row.opening_amount)}</td>
                  <td className="numeric">{formatMoney(row.prior_amount)}</td>
                  <td className="source-cell">{row.source_ref}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="table-lens-notes">
          {lens.summary.notes.map((note) => (
            <span key={note}>{note}</span>
          ))}
        </div>
      </section>
    </div>
  );
}

function FormalStatementBook({
  lens,
  period,
  onPeriodChange,
  variant,
}: {
  lens: StatementTableLensResponse;
  period: string;
  onPeriodChange: (period: string) => void;
  variant: "desktop" | "mobile";
}) {
  const [expandedStatement, setExpandedStatement] = useState<"profit" | "balance" | null>(null);
  const periodRows = lens.rows.filter((row) => row.period_key === period);
  const profitRows = periodRows.filter((row) => row.statement_type === "profit");
  const assetRows = periodRows.filter((row) => row.statement_type === "balance_sheet" && row.side === "资产");
  const liabilityRows = periodRows.filter((row) => row.statement_type === "balance_sheet" && row.side !== "资产");

  return (
    <section className="financial-statement-book">
      <div className="statement-toolbar">
        <div>
          <p className="panel-kicker">正式报表视图</p>
          <h2>先看标准列报，再判断经营问题。</h2>
          <p>金额按 Excel 原始元展示，行次保留原表来源行，便于和原始报表逐项核对。</p>
        </div>
        <label>
          <span>报表期间</span>
          <select value={period} onChange={(event) => onPeriodChange(event.target.value)}>
            {lens.summary.periods.map((item) => (
              <option value={item} key={item}>{item}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="formal-statement-grid">
        <ProfitStatementPanel
          entity={lens.summary.entity_name}
          period={period}
          rows={profitRows}
          onExpand={() => setExpandedStatement("profit")}
          variant={variant}
        />
        <BalanceStatementPanel
          entity={lens.summary.entity_name}
          period={period}
          assetRows={assetRows}
          liabilityRows={liabilityRows}
          onExpand={() => setExpandedStatement("balance")}
          variant={variant}
        />
      </div>
      {expandedStatement === "profit" && (
        <StatementFullscreenModal
          title="利润表"
          period={period}
          description="金额按 Excel 原始元展示，保留本期、本年累计、上期金额和来源单元格。"
          onClose={() => setExpandedStatement(null)}
        >
          <ProfitStatementTable rows={profitRows} expanded variant={variant} />
        </StatementFullscreenModal>
      )}
      {expandedStatement === "balance" && (
        <StatementFullscreenModal
          title="资产负债表"
          period={period}
          description="左右两栏按权威资产负债表格式列报，便于同时看资产结构和资金来源。"
          onClose={() => setExpandedStatement(null)}
        >
          <BalanceStatementTable assetRows={assetRows} liabilityRows={liabilityRows} expanded variant={variant} />
        </StatementFullscreenModal>
      )}
    </section>
  );
}

function ProfitStatementPanel({
  entity,
  period,
  rows,
  onExpand,
  variant,
}: {
  entity: string | null;
  period: string;
  rows: StatementTableRow[];
  onExpand: () => void;
  variant: "desktop" | "mobile";
}) {
  return (
    <article className="formal-statement-card profit-card">
      <div className="formal-statement-title">
        <div className="formal-statement-heading">
          <span aria-hidden="true" />
          <h3>利润表</h3>
          <button className="statement-expand-button" type="button" onClick={onExpand} aria-label="放大利润表">
            <Maximize2 size={16} />
            <span>放大</span>
          </button>
        </div>
        <div className="formal-statement-meta">
          <span>编制单位：{entity ?? "报表未标注"}</span>
          <span>期间：{period}</span>
          <span>单位：元</span>
        </div>
      </div>
      <ProfitStatementTable rows={rows} variant={variant} />
    </article>
  );
}

function BalanceStatementPanel({
  entity,
  period,
  assetRows,
  liabilityRows,
  onExpand,
  variant,
}: {
  entity: string | null;
  period: string;
  assetRows: StatementTableRow[];
  liabilityRows: StatementTableRow[];
  onExpand: () => void;
  variant: "desktop" | "mobile";
}) {
  return (
    <article className="formal-statement-card balance-card">
      <div className="formal-statement-title">
        <div className="formal-statement-heading">
          <span aria-hidden="true" />
          <h3>资产负债表</h3>
          <button className="statement-expand-button" type="button" onClick={onExpand} aria-label="放大资产负债表">
            <Maximize2 size={16} />
            <span>放大</span>
          </button>
        </div>
        <div className="formal-statement-meta">
          <span>编制单位：{entity ?? "报表未标注"}</span>
          <span>期间：{period}</span>
          <span>单位：元</span>
        </div>
      </div>
      <BalanceStatementTable assetRows={assetRows} liabilityRows={liabilityRows} variant={variant} />
    </article>
  );
}

function ProfitStatementTable({
  rows,
  expanded = false,
  variant,
}: {
  rows: StatementTableRow[];
  expanded?: boolean;
  variant: "desktop" | "mobile";
}) {
  return (
    <>
      {variant === "mobile" && <p className="mobile-table-scroll-hint">左右滑动查看完整表格</p>}
      <div
        className={`formal-table-wrap${expanded ? " statement-modal-table-wrap" : ""}`}
        aria-label={variant === "mobile" ? "完整财务报表，可左右滑动" : undefined}
        role={variant === "mobile" ? "region" : undefined}
        tabIndex={variant === "mobile" ? 0 : undefined}
      >
        <table className="formal-statement-table">
        <thead>
          <tr>
            <th>项目</th>
            <th>行次</th>
            <th>本期金额</th>
            <th>本年累计</th>
            <th>上期金额</th>
            <th>来源</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr className={statementRowClass(row.item_label)} key={row.id}>
              <td className="account-cell">{row.item_label}</td>
              <td>{row.row_index}</td>
              <td className="amount-cell">{formatYuan(row.amount)}</td>
              <td className="amount-cell">{formatYuan(row.ytd_amount)}</td>
              <td className="amount-cell">{formatYuan(row.prior_amount)}</td>
              <td className="statement-source">{row.source_ref}</td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={6} className="empty-statement-row">当前期间未识别到利润表明细。</td>
            </tr>
          )}
        </tbody>
        </table>
      </div>
    </>
  );
}

function BalanceStatementTable({
  assetRows,
  liabilityRows,
  expanded = false,
  variant,
}: {
  assetRows: StatementTableRow[];
  liabilityRows: StatementTableRow[];
  expanded?: boolean;
  variant: "desktop" | "mobile";
}) {
  const rowCount = Math.max(assetRows.length, liabilityRows.length);
  const pairedRows = Array.from({ length: rowCount }, (_, index) => ({
    asset: assetRows[index],
    liability: liabilityRows[index],
  }));

  return (
    <>
      {variant === "mobile" && <p className="mobile-table-scroll-hint">左右滑动查看完整表格</p>}
      <div
        className={`formal-table-wrap${expanded ? " statement-modal-table-wrap" : ""}`}
        aria-label={variant === "mobile" ? "完整财务报表，可左右滑动" : undefined}
        role={variant === "mobile" ? "region" : undefined}
        tabIndex={variant === "mobile" ? 0 : undefined}
      >
        <table className="formal-statement-table formal-balance-table">
        <thead>
          <tr>
            <th>资产</th>
            <th>行次</th>
            <th>期末余额</th>
            <th>年初余额</th>
            <th>负债和所有者权益</th>
            <th>行次</th>
            <th>期末余额</th>
            <th>年初余额</th>
          </tr>
        </thead>
        <tbody>
          {pairedRows.map(({ asset, liability }, index) => (
            <tr
              className={`${asset ? statementRowClass(asset.item_label) : ""} ${liability ? statementRowClass(liability.item_label) : ""}`}
              key={`${asset?.id ?? "asset-empty"}-${liability?.id ?? "liability-empty"}-${index}`}
            >
              <td className="account-cell">{asset ? <StatementAccount row={asset} /> : null}</td>
              <td>{asset?.row_index ?? ""}</td>
              <td className="amount-cell">{formatYuan(asset?.amount)}</td>
              <td className="amount-cell">{formatYuan(asset?.opening_amount)}</td>
              <td className="account-cell">{liability ? <StatementAccount row={liability} /> : null}</td>
              <td>{liability?.row_index ?? ""}</td>
              <td className="amount-cell">{formatYuan(liability?.amount)}</td>
              <td className="amount-cell">{formatYuan(liability?.opening_amount)}</td>
            </tr>
          ))}
          {pairedRows.length === 0 && (
            <tr>
              <td colSpan={8} className="empty-statement-row">当前期间未识别到资产负债表明细。</td>
            </tr>
          )}
        </tbody>
        </table>
      </div>
    </>
  );
}

function StatementFullscreenModal({
  title,
  period,
  description,
  children,
  onClose,
}: {
  title: string;
  period: string;
  description: string;
  children: ReactNode;
  onClose: () => void;
}) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.body.classList.add("statement-modal-open");
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.classList.remove("statement-modal-open");
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  return createPortal(
    <div className="statement-modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="statement-modal-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={`${title}放大查看`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="statement-modal-header">
          <div>
            <p className="panel-kicker">放大查看</p>
            <h2>{title}</h2>
            <p>{description}</p>
          </div>
          <div className="statement-modal-meta">
            <span>期间：{period}</span>
            <span>单位：元</span>
          </div>
          <button className="statement-modal-close" type="button" onClick={onClose} aria-label="关闭放大报表">
            <X size={22} />
          </button>
        </div>
        <div className="statement-modal-body">{children}</div>
      </section>
    </div>,
    document.body,
  );
}

function StatementAccount({ row }: { row: StatementTableRow }) {
  return (
    <>
      <strong>{row.item_label}</strong>
      <small>{row.source_ref}</small>
    </>
  );
}

function chartQuestion(title: string, latest: FinancialPeriodMetric | null | undefined, focus: string) {
  const period = latest?.period_key ?? "最新期间";
  return [
    `请解读「${title}」图，期间 ${period}。`,
    `当前关键指标：营收 ${formatMoney(latest?.revenue)}，利润总额 ${formatMoney(latest?.profit_total)}，毛利率 ${formatPercent(latest?.gross_margin)}，现金 ${formatMoney(latest?.cash)}，库存 ${formatMoney(latest?.inventory)}，负债率 ${formatPercent(latest?.debt_ratio)}。`,
    `请按老板口吻回答：先给结论，再给 3 条以内证据，再给具体管理动作。${focus}`,
  ].join("\n");
}

export type DataCenterTabKey = "reports" | "lens" | "metrics";

const dataCenterTabs: Array<{ key: DataCenterTabKey; label: string; helper: string }> = [
  { key: "reports", label: "报表状态", helper: "读取、质量和待处理" },
  { key: "lens", label: "报表透视", helper: "利润表与资产负债表" },
  { key: "metrics", label: "指标证据", helper: "口径、快照和治理链路" },
];

export function DataCenterTabs({
  activeTab,
  tabBadges,
  onActiveTabChange,
  children,
}: {
  activeTab: DataCenterTabKey;
  tabBadges: Record<DataCenterTabKey, string | number>;
  onActiveTabChange: (tab: DataCenterTabKey) => void;
  children: ReactNode;
}) {
  function handleTabKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>, tabKey: DataCenterTabKey) {
    const currentIndex = dataCenterTabs.findIndex((tab) => tab.key === tabKey);
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % dataCenterTabs.length;
    if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + dataCenterTabs.length) % dataCenterTabs.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = dataCenterTabs.length - 1;
    if (nextIndex === null) return;

    event.preventDefault();
    const nextTab = dataCenterTabs[nextIndex];
    onActiveTabChange(nextTab.key);
    event.currentTarget.parentElement
      ?.querySelector<HTMLButtonElement>(`#data-center-tab-${nextTab.key}`)
      ?.focus();
  }

  return (
    <>
      <section className="data-center-tabs" aria-label="数据中心模块切换" data-tour="mobile-data-center">
        <div>
          <p className="panel-kicker">数据中心</p>
          <h2>上传、读取、透视和证据都在这里闭环。</h2>
        </div>
        <div className="data-center-tab-list" role="tablist" aria-label="数据中心">
          {dataCenterTabs.map((tab) => (
            <button
              aria-controls={activeTab === tab.key ? `data-center-${tab.key}` : undefined}
              aria-selected={activeTab === tab.key}
              className={activeTab === tab.key ? "data-center-tab active" : "data-center-tab"}
              id={`data-center-tab-${tab.key}`}
              key={tab.key}
              onKeyDown={(event) => handleTabKeyDown(event, tab.key)}
              onClick={() => onActiveTabChange(tab.key)}
              role="tab"
              tabIndex={activeTab === tab.key ? 0 : -1}
              type="button"
            >
              <span>{tab.label}</span>
              <small>{tab.helper}</small>
              <em>{tabBadges[tab.key]}</em>
            </button>
          ))}
        </div>
      </section>
      <div
        className={`data-center-tab-panel${activeTab === "lens" ? " data-center-lens-panel" : ""}`}
        id={`data-center-${activeTab}`}
        aria-labelledby={`data-center-tab-${activeTab}`}
        role="tabpanel"
      >
        {children}
      </div>
    </>
  );
}

function DataCenterView({
  data,
  reports,
  filter,
  filterCounts,
  onFilterChange,
  metricLayer,
  lens,
  variant = "desktop",
}: {
  data: ReportScanResponse;
  reports: ReportFile[];
  filter: FilterKey;
  filterCounts: Record<FilterKey, number>;
  onFilterChange: (filter: FilterKey) => void;
  metricLayer: MetricLayerResponse | null;
  lens: StatementTableLensResponse | null;
  variant?: "desktop" | "mobile";
}) {
  const [activeTab, setActiveTab] = useState<DataCenterTabKey>("reports");
  const tabBadges: Record<DataCenterTabKey, string | number> = {
    reports: filterCounts.all,
    lens: lens?.summary.total_periods ?? "整理中",
    metrics: metricLayer?.summary.total_periods ?? "准备中",
  };

  return (
    <div className="page-stack">
      <DataCenterTabs activeTab={activeTab} tabBadges={tabBadges} onActiveTabChange={setActiveTab}>
        {activeTab === "reports" && (
          <>
            <ReportWorkspace
              data={data}
              reports={reports}
              filter={filter}
              filterCounts={filterCounts}
              onFilterChange={onFilterChange}
            />
            <QualityPanel data={data} />
          </>
        )}

        {activeTab === "lens" && (
          <StatementTableLensView lens={lens} variant={variant} />
        )}

        {activeTab === "metrics" && (
          <>
            <MetricLayerPanel metricLayer={metricLayer} />
            <DataGovernancePanel data={data} metricLayer={metricLayer} />
          </>
        )}
      </DataCenterTabs>
    </div>
  );
}

function DataGovernancePanel({ data, metricLayer }: { data: ReportScanResponse; metricLayer: MetricLayerResponse | null }) {
  const latest = metricLayer?.periods.find((period) => period.period_key === metricLayer.summary.latest_period);
  const unresolved = data.reports.filter((report) => report.quality_issues.length > 0).length;
  return (
    <section className="governance-panel">
      <div>
        <p className="panel-kicker">数据治理链路</p>
        <h2>每个经营判断都要能回到报表证据。</h2>
        <p>系统不会把缺失指标填成看似完整的数据。未确认、缺失、需复核的地方会继续暴露给数据中心和 AI 诊断。</p>
      </div>
      <div className="governance-flow">
        <span>文件扫描</span>
        <span>工作表识别</span>
        <span>指标命中</span>
        <span>质量标记</span>
        <span>AI / 导出引用</span>
      </div>
      <div className="governance-metrics">
        <MetricMini label="待复核文件" value={`${unresolved} 个`} tone={unresolved ? "warn" : "good"} />
        <MetricMini label="最新月" value={latest?.period_key ?? "待确认"} />
        <MetricMini label="最新置信度" value={latest ? `${Math.round(latest.metric_confidence * 100)}%` : "待确认"} tone={latest && latest.metric_confidence >= 0.9 ? "good" : "warn"} />
      </div>
    </section>
  );
}

function MetricLayerPanel({ metricLayer }: { metricLayer: MetricLayerResponse | null }) {
  if (!metricLayer) {
    return (
      <section className="quality-panel">
        <div>
          <p className="panel-kicker">指标口径</p>
          <h2>指标层正在准备。</h2>
          <p>系统会读取利润表和资产负债表，生成标准指标、证据链和缺失项。</p>
        </div>
      </section>
    );
  }
  const latest = metricLayer.periods.find((period) => period.period_key === metricLayer.summary.latest_period);
  const requiredLabels = metricLayer.catalog.filter((item) => item.required).map((item) => item.label);
  const explanationItems = metricLayer.catalog.filter((item) => item.required || item.category === "derived").slice(0, 8);
  return (
    <section className="metric-layer-panel">
      <div className="metric-layer-head">
        <div>
          <p className="panel-kicker">指标口径</p>
          <h2>已形成 {metricLayer.summary.catalog_count} 个标准指标，{metricLayer.summary.complete_periods} 个期间完整。</h2>
          <p>
            必需指标：{requiredLabels.join("、")}。完整度低的月份会保留缺口，不填假数据。
          </p>
        </div>
        <div className="metric-confidence">
          <strong>{latest ? `${Math.round(latest.metric_confidence * 100)}%` : "待确认"}</strong>
          <span>最新月置信度</span>
        </div>
      </div>
      <div className="metric-layer-grid">
        <MetricMini label="解析期间" value={metricLayer.summary.total_periods} />
        <MetricMini label="完整期间" value={metricLayer.summary.complete_periods} tone="good" />
        <MetricMini label="部分期间" value={metricLayer.summary.partial_periods} tone="warn" />
        <MetricMini label="必需指标" value={metricLayer.summary.required_metric_count} />
      </div>
      {latest && (
        <div className="evidence-strip">
          <span>最新期间：{latest.period_key}</span>
          <span>确认指标：{latest.confirmed_metric_count}</span>
          <span>缺失必需项：{latest.missing_required_metrics.length ? latest.missing_required_metrics.join("、") : "无"}</span>
          <span>营收证据：{evidenceText(latest.evidence.revenue)}</span>
        </div>
      )}
      <div className="metric-explain-grid" aria-label="指标解释">
        {explanationItems.map((item) => (
          <article className="metric-explain-card" key={item.key}>
            <div>
              <strong>{item.label}</strong>
              <span>{item.required ? "必需指标" : item.category === "derived" ? "衍生指标" : "观察指标"}</span>
            </div>
            <p>{item.business_meaning ?? item.source}</p>
            <small>口径：{item.formula ?? item.source}</small>
            <em>{item.watch_rule ?? "异常时回到来源报表和单元格复核。"}</em>
          </article>
        ))}
      </div>
    </section>
  );
}

function MetricMini({ label, value, tone = "neutral" }: { label: string; value: number | string; tone?: "neutral" | "good" | "warn" }) {
  return (
    <div className={`metric-mini ${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function AnalyticsCenterView({
  overview,
  onOpenAi,
}: {
  overview: DashboardOverviewResponse | null;
  onOpenAi: () => void;
}) {
  const latest = overview?.latest_metric ?? null;
  const metrics = overview?.period_metrics ?? [];
  const completeMetrics = metrics.filter((metric) => metric.is_complete);
  const revenueTrend = toSeries("revenue", "营收", "万元", metrics);
  const profitTrend = toSeries("profit_total", "利润", "万元", metrics);
  const grossMarginTrend = toSeries("gross_margin", "毛利率", "%", completeMetrics);
  const debtTrend = toSeries("debt_ratio", "负债率", "%", completeMetrics);

  return (
    <div className="page-stack">
      <section className="hero-panel">
        <div>
          <p className="panel-kicker">专业分析中心</p>
          <h2>把增长、利润、费用、现金和负债拆开看，别只盯一个总数。</h2>
          <p>
            当前分析基于统一指标层，最新完整月份为 {overview?.latest_period ?? "待确认"}。每个专题都保留口径说明，后续 PDF、Excel 和 AI 解读会复用同一份数据。
          </p>
        </div>
        <button className="secondary-button icon-button" onClick={onOpenAi}>
          <Bot size={17} />
          <span>让 AI 解读</span>
        </button>
      </section>

      <section className="analysis-grid">
        <AnalysisCard
          title="营收与增长"
          icon={TrendingUp}
          conclusion={latest ? `本月营收 ${formatMoney(latest.revenue)}，累计营收 ${formatMoney(latest.revenue_ytd)}。` : "营收指标待确认。"}
          evidence="利润表：营业收入本期金额 / 本年金额"
          action="重点看增长是否能转成毛利，不要只看收入变大。"
        >
          <TrendCard trend={revenueTrend} compact />
        </AnalysisCard>

        <AnalysisCard
          title="利润与毛利"
          icon={Target}
          conclusion={latest ? `本月利润 ${formatMoney(latest.profit_total)}，毛利率 ${formatPercent(latest.gross_margin)}。` : "利润指标待确认。"}
          evidence="营业收入、营业成本、利润总额"
          action="毛利率贴近警戒区时，先复盘价格、材料和制造成本。"
        >
          <div className="split-chart">
            <MiniBar label="收入" value={toWan(latest?.revenue)} tone="good" />
            <MiniBar label="成本" value={toWan(latest?.cost)} tone="warn" />
            <MiniBar label="毛利" value={toWan(latest?.gross_profit)} tone="neutral" />
          </div>
        </AnalysisCard>

        <AnalysisCard
          title="费用结构"
          icon={ClipboardList}
          conclusion={latest ? `期间费用率 ${formatPercent(latest.total_expense_ratio)}，管理费用是最大费用项。` : "费用指标待确认。"}
          evidence="销售费用、管理费用、研发费用、财务费用 / 营业收入"
          action="费用不是越低越好，关键看是否支持增长、是否挤压利润。"
        >
          <StructureBars
            items={[
              ["销售", latest?.selling_expense_ratio],
              ["管理", latest?.admin_expense_ratio],
              ["研发", latest?.rd_expense_ratio],
              ["财务", latest?.finance_expense_ratio],
            ]}
          />
        </AnalysisCard>

        <AnalysisCard
          title="现金、库存与营运资金"
          icon={WalletCards}
          conclusion={latest ? `现金 ${formatMoney(latest.cash)}，库存 ${formatMoney(latest.inventory)}，流动比率 ${formatNumber(latest.current_ratio)} 倍。` : "营运资金指标待确认。"}
          evidence="货币资金、存货、流动资产、流动负债"
          action="现金改善是好事，但库存同步上升会继续占用周转资金。"
        >
          <div className="paired-metrics">
            <MetricBadge label="现金短债覆盖" value={formatPercent(latest?.cash_to_current_liabilities)} />
            <MetricBadge label="库存占资产" value={formatPercent(latest?.inventory_to_assets)} />
          </div>
        </AnalysisCard>

        <AnalysisCard
          title="资产负债与风险"
          icon={Layers}
          conclusion={latest ? `总资产 ${formatMoney(latest.total_assets)}，负债率 ${formatPercent(latest.debt_ratio)}。` : "资产负债指标待确认。"}
          evidence="总资产、总负债、所有者权益"
          action="负债率已经偏高，新增负债要和现金回款、订单质量一起看。"
        >
          <BalanceStructure metric={latest} />
        </AnalysisCard>

        <AnalysisCard
          title="杜邦分析"
          icon={PieChart}
          conclusion={latest ? `ROE ${formatPercent(latest.roe)}，权益乘数 ${formatNumber(latest.equity_multiplier)}。` : "杜邦指标待确认。"}
          evidence="累计利润 / 权益，累计收入 / 总资产，总资产 / 权益"
          action="ROE 后续要拆成利润率、周转率、杠杆三段，避免只靠加杠杆变好看。"
        >
          <DupontPanel metric={latest} />
        </AnalysisCard>
      </section>

      <section className="trend-board">
        <div className="section-head compact">
          <div>
            <h2>专题趋势复核</h2>
            <p>用完整月份看毛利率和负债率，用全量可读月份看收入与利润。</p>
          </div>
        </div>
        <div className="ratio-grid">
          <TrendCard trend={profitTrend} compact />
          <TrendCard trend={grossMarginTrend} compact />
          <TrendCard trend={debtTrend} compact />
        </div>
      </section>
    </div>
  );
}

function AiDiagnosisView({
  data,
  overview,
  session,
  onSessionChange,
  onStreamAbortReady,
}: {
  data: ReportScanResponse;
  overview: DashboardOverviewResponse | null;
  session: AiChatSessionState;
  onSessionChange: Dispatch<SetStateAction<AiChatSessionState>>;
  onStreamAbortReady: (handler: (() => void) | null) => void;
}) {
  return (
    <AiChatWorkspace data={data} overview={overview} variant="page" session={session} onSessionChange={onSessionChange} onStreamAbortReady={onStreamAbortReady} />
  );
}

export function AiChatWorkspace({
  data,
  overview,
  variant = "page",
  onClose,
  session,
  onSessionChange,
  onNavigateDataCenter,
  onStreamAbortReady,
}: {
  data: ReportScanResponse | null;
  overview: DashboardOverviewResponse | null;
  variant?: "page" | "drawer" | "mobile";
  onClose?: () => void;
  session?: AiChatSessionState;
  onSessionChange?: Dispatch<SetStateAction<AiChatSessionState>>;
  onNavigateDataCenter?: () => void;
  onStreamAbortReady?: (handler: (() => void) | null) => void;
}) {
  const [localSession, setLocalSession] = useState<AiChatSessionState>({ activeConversationId: "", conversations: [] });
  const activeSession = session ?? localSession;
  const updateSession = onSessionChange ?? setLocalSession;
  const activeConversation =
    activeSession.conversations.find((conversation) => conversation.id === activeSession.activeConversationId) ??
    activeSession.conversations[0] ??
    null;
  const messages = activeConversation?.messages ?? [];
  const input = activeConversation?.input ?? "";
  const updateConversationMessages = (conversationId: string, next: SetStateAction<UiChatMessage[]>) => {
    updateSession((current) => {
      return {
        ...current,
        conversations: current.conversations.map((conversation) => {
          if (conversation.id !== conversationId) return conversation;
          const nextMessages = typeof next === "function" ? next(conversation.messages) : next;
          return {
            ...conversation,
            messages: nextMessages,
            title: buildConversationTitle(nextMessages, overview),
            updatedAt: new Date().toISOString(),
          };
        }),
      };
    });
  };
  const setMessages = (next: SetStateAction<UiChatMessage[]>) => {
    const activeId = activeSession.activeConversationId || activeSession.conversations[0]?.id;
    if (activeId) updateConversationMessages(activeId, next);
  };
  const setInput = (next: SetStateAction<string>) => {
    updateSession((current) => {
      const activeId = current.activeConversationId || current.conversations[0]?.id;
      if (!activeId) return current;
      return {
        ...current,
        activeConversationId: activeId,
        conversations: current.conversations.map((conversation) =>
          conversation.id === activeId
            ? {
                ...conversation,
                input: typeof next === "function" ? next(conversation.input) : next,
                updatedAt: new Date().toISOString(),
              }
            : conversation,
        ),
      };
    });
  };
  const setInitializedPeriod = (period: string | null) => {
    updateSession((current) => {
      const activeId = current.activeConversationId || current.conversations[0]?.id;
      if (!activeId) return current;
      return {
        ...current,
        activeConversationId: activeId,
        conversations: current.conversations.map((conversation) =>
          conversation.id === activeId ? { ...conversation, initializedPeriod: period, updatedAt: new Date().toISOString() } : conversation,
        ),
      };
    });
  };
  const [isThinking, setIsThinking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState("");
  const [isContextCollapsed, setIsContextCollapsed] = useState(false);
  const [isHistoryCollapsed, setIsHistoryCollapsed] = useState(false);
  const isMobile = variant === "mobile";
  const [mobileLayer, setMobileLayer] = useState<MobileLayer>("none");
  const dismissMobileLayer = useMobileSheetHistory(
    mobileLayer !== "none",
    () => setMobileLayer("none"),
  );
  const [showMobileContextToast, setShowMobileContextToast] = useState(false);
  const [isAiConfigOpen, setIsAiConfigOpen] = useState(false);
  const aiRuntime = useAiRuntimeConfig();
  const pendingQuestionRef = useRef<string | null>(null);
  const messageListRef = useRef<HTMLDivElement | null>(null);
  const stickyBottomRef = useRef(true);
  const userScrollIntentRef = useRef(false);
  const programmaticFollowRef = useRef(false);
  const programmaticFollowTimerRef = useRef<number | null>(null);
  const composerRef = useRef<HTMLDivElement | null>(null);
  const composerTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const requestSeqRef = useRef(0);
  const activeStreamRef = useRef<{
    requestId: number;
    conversationId: string;
    assistantId: string;
    controller: AbortController;
  } | null>(null);
  const [streamTick, setStreamTick] = useState(0);
  const [showNewResponse, setShowNewResponse] = useState(false);
  const latest = overview?.latest_metric;
  const aiContext = buildAiContextViewState(overview);
  const contextMetrics = aiContext.metrics;
  const latestDiagnosis = [...messages].reverse().find((message) => message.diagnosis)?.diagnosis ?? null;
  const issueTotal = data ? Object.values(data.summary.issue_counts).reduce((total, count) => total + count, 0) : 0;
  const canAskAi = aiContext.isAvailable;
  const historyItems = activeSession.conversations.map((conversation) => ({
    conversation,
    title: buildConversationTitle(conversation.messages, overview),
    preview: buildConversationPreview(conversation.messages, overview),
    meta: buildConversationMeta(conversation),
  }));

  function guardCanAskAi() {
    if (canAskAi) return true;
    setError("暂无可用经营上下文。请先到数据中心核对最新期间和指标，再发起 AI 诊断。");
    return false;
  }

  function abortActiveStream() {
    const active = activeStreamRef.current;
    if (!active) return;
    activeStreamRef.current = null;
    requestSeqRef.current += 1;
    active.controller.abort();
    updateConversationMessages(active.conversationId, (current) => current
      .map((message) => message.id === active.assistantId ? { ...message, streaming: false } : message)
      .filter((message) => message.id !== active.assistantId || Boolean(message.content.trim())));
    setIsThinking(false);
  }

  const abortActiveStreamRef = useRef(abortActiveStream);
  abortActiveStreamRef.current = abortActiveStream;
  useEffect(() => {
    const abort = () => abortActiveStreamRef.current();
    onStreamAbortReady?.(abort);
    return () => {
      abort();
      onStreamAbortReady?.(null);
    };
  }, [onStreamAbortReady]);

  useEffect(() => {
    if (activeSession.conversations.length) return;
    const firstConversation = createAiConversation(overview, data);
    updateSession((current) => ({
      ...current,
      activeConversationId: firstConversation.id,
      conversations: [firstConversation],
    }));
  }, [activeSession.conversations.length, overview?.latest_period]);

  useEffect(() => {
    if (!activeConversation) return;
    const period = overview?.latest_period ?? "pending";
    if (activeConversation.initializedPeriod === period) return;
    const hasUserMessage = activeConversation.messages.some((message) => message.role === "user");
    if (activeConversation.initializedPeriod && hasUserMessage) return;
    setInitializedPeriod(period);
    const initialMessages = buildInitialAiMessages(overview, data);
    setMessages(initialMessages);
    setError(null);
  }, [overview?.latest_period, variant, activeConversation?.id, activeConversation?.initializedPeriod]);

  useEffect(() => {
    if (variant !== "page") return;
    setIsContextCollapsed(false);
  }, [variant, overview?.latest_period]);

  useEffect(() => {
    if (variant !== "page" || isContextCollapsed) return;
    return scheduleAutoDismiss(() => setIsContextCollapsed(true));
  }, [variant, overview?.latest_period, isContextCollapsed]);

  useEffect(() => {
    if (variant !== "page" || isContextCollapsed) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsContextCollapsed(true);
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [variant, isContextCollapsed]);

  useEffect(() => {
    if (!isMobile) return;
    setShowMobileContextToast(true);
    return scheduleAutoDismiss(() => setShowMobileContextToast(false), 2000);
  }, [isMobile, overview?.latest_period]);

  useEffect(() => {
    if (!isMobile || !window.visualViewport) return;
    const viewport = window.visualViewport;
    const update = () => document.documentElement.style.setProperty("--mobile-visual-height", `${Math.round(viewport.height)}px`);
    update();
    viewport.addEventListener("resize", update);
    return () => {
      viewport.removeEventListener("resize", update);
      document.documentElement.style.removeProperty("--mobile-visual-height");
    };
  }, [isMobile]);

  // First visit to any AI surface without a key: ask once, and let the user opt into local rules.
  useEffect(() => {
    if (getAiRuntimeConfigSummary() || hasAcceptedLocalRules()) return;
    setIsAiConfigOpen(true);
  }, []);

  const scrollToLatest = useCallback((smooth: boolean) => {
    const scroller = messageListRef.current;
    if (!scroller) return;
    programmaticFollowRef.current = true;
    if (programmaticFollowTimerRef.current !== null) window.clearTimeout(programmaticFollowTimerRef.current);
    programmaticFollowTimerRef.current = window.setTimeout(() => {
      programmaticFollowRef.current = false;
      programmaticFollowTimerRef.current = null;
    }, smooth ? 750 : 150);
    const reducedMotion = typeof window.matchMedia === "function"
      && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const behavior: ScrollBehavior = smooth && !reducedMotion ? "smooth" : "auto";
    if (typeof scroller.scrollTo === "function") {
      scroller.scrollTo({ top: scroller.scrollHeight, behavior });
    } else {
      scroller.scrollTop = scroller.scrollHeight;
    }
  }, []);

  const followLatest = useCallback((smooth = true) => {
    userScrollIntentRef.current = false;
    stickyBottomRef.current = true;
    setShowNewResponse(false);
    scrollToLatest(smooth);
  }, [scrollToLatest]);

  useEffect(() => {
    const scroller = messageListRef.current;
    if (!scroller) return;
    const chatMain = scroller.parentElement;
    let keyboardNavigationIntent = false;
    let keyboardIntentTimer: number | null = null;
    let focusCheckFrame: number | null = null;
    let directManipulationPending = false;
    let directManipulationActivated = false;
    const stopProgrammaticFollow = () => {
      programmaticFollowRef.current = false;
      if (programmaticFollowTimerRef.current !== null) window.clearTimeout(programmaticFollowTimerRef.current);
      programmaticFollowTimerRef.current = null;
    };
    const cancelProgrammaticFollow = () => {
      const wasFollowing = programmaticFollowRef.current;
      const currentTop = scroller.scrollTop;
      stopProgrammaticFollow();
      if (!wasFollowing) return;
      if (typeof scroller.scrollTo === "function") {
        scroller.scrollTo({ top: currentTop, behavior: "auto" });
      } else {
        scroller.scrollTop = currentTop;
      }
    };
    const syncStickyFromScroller = () => {
      if (!userScrollIntentRef.current) return;
      const nearBottom = isAiScrollerNearBottom(scroller);
      stickyBottomRef.current = nearBottom;
      if (nearBottom) {
        userScrollIntentRef.current = false;
        setShowNewResponse(false);
      }
    };
    const handleScroll = () => {
      if (directManipulationActivated) {
        userScrollIntentRef.current = true;
      }
      if (!userScrollIntentRef.current) return;
      const nearBottom = isAiScrollerNearBottom(scroller);
      stickyBottomRef.current = nearBottom;
      if (nearBottom && !directManipulationActivated) {
        userScrollIntentRef.current = false;
        setShowNewResponse(false);
      }
    };
    const beginUserScrollIntent = () => {
      userScrollIntentRef.current = true;
      cancelProgrammaticFollow();
    };
    const handleWheelIntent = () => beginUserScrollIntent();
    const handleDirectManipulationStart = () => {
      if (directManipulationPending) return;
      directManipulationPending = true;
      directManipulationActivated = false;
    };
    const handleDirectManipulationMove = () => {
      if (!directManipulationPending || directManipulationActivated) return;
      directManipulationActivated = true;
      cancelProgrammaticFollow();
    };
    const handleDirectManipulationEnd = () => {
      directManipulationPending = false;
      directManipulationActivated = false;
      if (userScrollIntentRef.current && isAiScrollerNearBottom(scroller)) {
        userScrollIntentRef.current = false;
        stickyBottomRef.current = true;
        setShowNewResponse(false);
      }
    };
    const handlePointerCancel = (event: PointerEvent) => {
      if (event.pointerType === "touch") {
        directManipulationPending = false;
        return;
      }
      handleDirectManipulationEnd();
    };
    const handleKeyboardNavigation = (event: KeyboardEvent) => {
      if (!["Tab", "ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"].includes(event.key)) return;
      const targetIsInMessageList = event.target instanceof Node && scroller.contains(event.target);
      if (!targetIsInMessageList && event.key !== "Tab") return;
      keyboardNavigationIntent = true;
      if (targetIsInMessageList) beginUserScrollIntent();
      if (keyboardIntentTimer !== null) window.clearTimeout(keyboardIntentTimer);
      keyboardIntentTimer = window.setTimeout(() => {
        keyboardNavigationIntent = false;
        keyboardIntentTimer = null;
      }, 250);
      if (targetIsInMessageList) {
        if (focusCheckFrame !== null) window.cancelAnimationFrame(focusCheckFrame);
        focusCheckFrame = window.requestAnimationFrame(() => {
          focusCheckFrame = null;
          syncStickyFromScroller();
        });
      }
    };
    const handleFocusIn = (event: FocusEvent) => {
      if (!keyboardNavigationIntent || !(event.target instanceof Node) || !scroller.contains(event.target)) return;
      beginUserScrollIntent();
      if (focusCheckFrame !== null) window.cancelAnimationFrame(focusCheckFrame);
      focusCheckFrame = window.requestAnimationFrame(() => {
        focusCheckFrame = null;
        syncStickyFromScroller();
        keyboardNavigationIntent = false;
      });
    };
    scroller.addEventListener("scroll", handleScroll, { passive: true });
    scroller.addEventListener("wheel", handleWheelIntent, { passive: true });
    scroller.addEventListener("touchstart", handleDirectManipulationStart, { passive: true });
    scroller.addEventListener("touchmove", handleDirectManipulationMove, { passive: true });
    scroller.addEventListener("touchend", handleDirectManipulationEnd, { passive: true });
    scroller.addEventListener("touchcancel", handleDirectManipulationEnd, { passive: true });
    scroller.addEventListener("pointerdown", handleDirectManipulationStart, { passive: true });
    scroller.addEventListener("pointermove", handleDirectManipulationMove, { passive: true });
    scroller.addEventListener("pointerup", handleDirectManipulationEnd, { passive: true });
    scroller.addEventListener("pointercancel", handlePointerCancel, { passive: true });
    scroller.addEventListener("focusin", handleFocusIn);
    chatMain?.addEventListener("keydown", handleKeyboardNavigation);
    return () => {
      scroller.removeEventListener("scroll", handleScroll);
      scroller.removeEventListener("wheel", handleWheelIntent);
      scroller.removeEventListener("touchstart", handleDirectManipulationStart);
      scroller.removeEventListener("touchmove", handleDirectManipulationMove);
      scroller.removeEventListener("touchend", handleDirectManipulationEnd);
      scroller.removeEventListener("touchcancel", handleDirectManipulationEnd);
      scroller.removeEventListener("pointerdown", handleDirectManipulationStart);
      scroller.removeEventListener("pointermove", handleDirectManipulationMove);
      scroller.removeEventListener("pointerup", handleDirectManipulationEnd);
      scroller.removeEventListener("pointercancel", handlePointerCancel);
      scroller.removeEventListener("focusin", handleFocusIn);
      chatMain?.removeEventListener("keydown", handleKeyboardNavigation);
      if (keyboardIntentTimer !== null) window.clearTimeout(keyboardIntentTimer);
      if (focusCheckFrame !== null) window.cancelAnimationFrame(focusCheckFrame);
      userScrollIntentRef.current = false;
      stopProgrammaticFollow();
    };
  }, [activeConversation?.id]);

  useEffect(() => {
    followLatest(false);
  }, [activeConversation?.id, followLatest]);

  useEffect(() => {
    if (stickyBottomRef.current) {
      scrollToLatest(true);
    } else {
      setShowNewResponse(true);
    }
  }, [messages.length, isThinking, error, streamTick, scrollToLatest]);

  useEffect(() => {
    const textarea = composerTextareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    const minHeight = isMobile ? 64 : variant === "drawer" ? 84 : 96;
    const maxHeight = isMobile ? 132 : variant === "drawer" ? 172 : 220;
    const contentHeight = isMobile && !input ? minHeight : textarea.scrollHeight;
    const nextHeight = Math.min(Math.max(contentHeight, minHeight), maxHeight);
    textarea.style.height = `${nextHeight}px`;
  }, [input, variant]);

  useEffect(() => {
    const composer = composerRef.current;
    const chatMain = composer?.parentElement;
    if (!composer || !chatMain) return;
    const updateComposerHeight = () => {
      chatMain.style.setProperty("--ai-composer-height", `${Math.ceil(composer.getBoundingClientRect().height)}px`);
      if (stickyBottomRef.current) scrollToLatest(false);
    };
    updateComposerHeight();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateComposerHeight);
    observer.observe(composer);
    return () => observer.disconnect();
  }, [variant, scrollToLatest]);

  async function requestDiagnosis(question: string, baseMessages: UiChatMessage[], conversationId: string) {
    const trimmedQuestion = question.trim();
    if (!trimmedQuestion) {
      setError("请先输入问题，系统不会在你没问时自动生成回答。");
      return;
    }
    if (!guardCanAskAi() || !overview?.latest_period) return;
    const requestId = requestSeqRef.current + 1;
    const assistantId = makeMessageId("assistant");
    const controller = new AbortController();
    const startedAt = performance.now();
    requestSeqRef.current = requestId;
    abortActiveStream();
    activeStreamRef.current = { requestId, conversationId, assistantId, controller };
    setIsThinking(true);
    setError(null);
    updateConversationMessages(conversationId, (current) => [
      ...current,
      {
        id: assistantId,
        role: "assistant",
        content: "",
        streaming: true,
        process: ["读取经营上下文。", aiRuntime ? `连接 ${aiRuntime.model} 流式通道。` : "使用本地规则诊断通道。"],
      },
    ]);
    try {
      await streamAiDiagnosis(
        trimmedQuestion,
        overview.latest_period,
        toApiMessages(baseMessages),
        (event) => {
          const active = activeStreamRef.current;
          if (!active || active.requestId !== requestId || active.conversationId !== conversationId || active.controller !== controller) return;
          if (event.type === "status") {
            updateConversationMessages(conversationId, (current) =>
              current.map((message) =>
                message.id === assistantId
                  ? { ...message, process: [...(message.process ?? []), event.label].slice(-5) }
                  : message,
              ),
            );
            return;
          }
          if (event.type === "delta") {
            updateConversationMessages(conversationId, (current) =>
              current.map((message) =>
                message.id === assistantId
                  ? { ...message, content: `${message.content}${event.text}`, streaming: true }
                  : message,
              ),
            );
            setStreamTick((tick) => tick + 1);
            return;
          }
          if (event.type === "final") {
            const diagnosis = event.diagnosis;
            updateConversationMessages(conversationId, (current) =>
              current.map((message) =>
                message.id === assistantId
                  ? {
                      ...message,
                      content: diagnosisToMessage(diagnosis),
                      diagnosis,
                      streaming: false,
                      animate: false,
                      process: buildAssistantProcess(diagnosis),
                      processElapsedSeconds: Math.max(1, Math.round((performance.now() - startedAt) / 1000)),
                    }
                  : message,
              ),
            );
            return;
          }
          if (event.type === "error") {
            throw new Error(event.message);
          }
        },
        controller.signal,
      );
    } catch (err) {
      const active = activeStreamRef.current;
      if (!active || active.requestId !== requestId || active.conversationId !== conversationId || active.controller !== controller) return;
      if (err instanceof DOMException && err.name === "AbortError") return;
      updateConversationMessages(conversationId, (current) => current.filter((message) => message.id !== assistantId || message.content.trim()));
      updateConversationMessages(conversationId, (current) =>
        current.map((message) => (message.id === assistantId ? { ...message, streaming: false } : message)),
      );
      setError(err instanceof Error ? err.message : "AI 诊断接口暂不可用。");
    } finally {
      const active = activeStreamRef.current;
      if (active?.requestId === requestId && active.conversationId === conversationId && active.controller === controller) {
        activeStreamRef.current = null;
        setIsThinking(false);
        updateConversationMessages(conversationId, (current) =>
          current.map((message) => (message.id === assistantId ? { ...message, streaming: false } : message)),
        );
      }
    }
  }

  function sendQuestion(question: string) {
    const trimmed = question.trim();
    if (!trimmed || isThinking) return;
    if (!guardCanAskAi()) return;
    const conversationId = activeConversation?.id;
    if (!conversationId) return;
    if (!aiRuntime && !hasAcceptedLocalRules()) {
      pendingQuestionRef.current = trimmed;
      setIsAiConfigOpen(true);
      return;
    }
    followLatest();
    const userMessage: UiChatMessage = { id: makeMessageId("user"), role: "user", content: trimmed };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setInput("");
    void requestDiagnosis(trimmed, nextMessages, conversationId);
  }

  /** Resume whatever the user was doing when the first-run gate interrupted them. */
  function resumePendingQuestion() {
    const pending = pendingQuestionRef.current;
    pendingQuestionRef.current = null;
    if (!pending) return;
    if (!guardCanAskAi()) return;
    const conversationId = activeConversation?.id;
    if (!conversationId) return;
    followLatest();
    const userMessage: UiChatMessage = { id: makeMessageId("user"), role: "user", content: pending };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setInput("");
    void requestDiagnosis(pending, nextMessages, conversationId);
  }

  function regenerate() {
    if (!guardCanAskAi()) return;
    const conversationId = activeConversation?.id;
    if (!conversationId) return;
    const lastUser = [...messages].reverse().find((message) => message.role === "user");
    if (!lastUser?.content.trim()) {
      setError("请先输入问题，再重新生成回答。");
      return;
    }
    const lastDiagnosisId = latestDiagnosisMessageId(messages);
    const baseMessages = lastUser && lastDiagnosisId ? messages.filter((message) => message.id !== lastDiagnosisId) : messages;
    setMessages(baseMessages);
    void requestDiagnosis(lastUser.content, baseMessages, conversationId);
  }

  function stopGenerating() {
    abortActiveStream();
    setMessages((current) => [
      ...current,
      {
        id: makeMessageId("system"),
        role: "system",
        content: "已停止本次生成。上一轮上下文仍保留，可以继续追问或重新生成。",
      },
    ]);
  }

  function attachContextToken() {
    setInput((current) => {
      const prefix = current.trim() ? `${current.trim()} ` : "";
      return `${prefix}@经营上下文 `;
    });
  }

  function noteVoicePending() {
    if (!guardCanAskAi()) return;
    setMessages((current) => [
      ...current,
      {
        id: makeMessageId("system"),
        role: "system",
        content: "语音输入入口已预留。一期先使用文字追问，二期可接浏览器麦克风权限和语音转写服务。",
      },
    ]);
  }

  function resetChat() {
    abortActiveStream();
    followLatest(false);
    const conversation = createAiConversation(overview, data);
    updateSession((current) => ({
      activeConversationId: conversation.id,
      conversations: [conversation, ...current.conversations],
    }));
    setError(null);
    setIsThinking(false);
  }

  function startEditMessage(message: UiChatMessage) {
    if (isThinking || message.role !== "user") return;
    setEditingMessageId(message.id);
    setEditingDraft(message.content);
  }

  function cancelEditMessage() {
    setEditingMessageId(null);
    setEditingDraft("");
  }

  function saveEditedMessage(messageId: string, content: string) {
    const trimmed = content.trim();
    if (!trimmed || isThinking) return;
    if (!guardCanAskAi()) return;
    const conversationId = activeConversation?.id;
    if (!conversationId) return;
    const messageIndex = messages.findIndex((message) => message.id === messageId);
    if (messageIndex < 0) return;
    const editedMessage: UiChatMessage = { ...messages[messageIndex], content: trimmed };
    const baseMessages = [...messages.slice(0, messageIndex), editedMessage];
    setMessages(baseMessages);
    setEditingMessageId(null);
    setEditingDraft("");
    void requestDiagnosis(trimmed, baseMessages, conversationId);
  }

  function retryAssistantMessage(messageId: string) {
    if (isThinking) return;
    if (!guardCanAskAi()) return;
    const conversationId = activeConversation?.id;
    if (!conversationId) return;
    const messageIndex = messages.findIndex((message) => message.id === messageId);
    if (messageIndex < 0) return;
    const baseMessages = messages.slice(0, messageIndex);
    const lastUser = [...baseMessages].reverse().find((message) => message.role === "user");
    setMessages(baseMessages);
    if (!lastUser?.content.trim()) {
      setError("请先输入问题，再重试回答。");
      return;
    }
    void requestDiagnosis(lastUser.content, baseMessages, conversationId);
  }

  function deleteMessage(messageId: string) {
    if (isThinking) return;
    setMessages((current) => current.filter((message) => message.id !== messageId));
  }

  function switchConversation(conversationId: string) {
    if (conversationId === activeSession.activeConversationId) return;
    abortActiveStream();
    followLatest(false);
    setIsThinking(false);
    setError(null);
    setEditingMessageId(null);
    setEditingDraft("");
    updateSession((current) => ({ ...current, activeConversationId: conversationId }));
  }

  const shellClass = [
    "ai-chat-shell",
    variant === "drawer" ? "compact" : "",
    isMobile ? "mobile" : "",
    variant === "page" && isHistoryCollapsed ? "history-collapsed" : "",
  ].filter(Boolean).join(" ");
  return (
    <section className={shellClass}>
      {variant === "page" && !isHistoryCollapsed && (
        <aside className="ai-history-panel" aria-label="历史问答记录">
          <div className="ai-history-head">
            <div>
              <p className="panel-kicker">历史问答</p>
              <h3>会话记录</h3>
            </div>
            <button className="history-collapse-button" type="button" onClick={() => setIsHistoryCollapsed(true)} aria-label="折叠历史问答">
              <PanelLeftClose size={17} />
              <span>收起</span>
            </button>
          </div>
          <button className="new-chat-button" type="button" onClick={resetChat}>
            <Plus size={15} />
            <span>新对话</span>
          </button>
          <div className="ai-history-list">
            {historyItems.length ? (
              historyItems.map((item, index) => (
                <button
                  type="button"
                  key={item.conversation.id}
                  className={item.conversation.id === activeSession.activeConversationId ? "active" : ""}
                  onClick={() => switchConversation(item.conversation.id)}
                >
                  <span className="history-index">{index + 1}</span>
                  <span className="history-copy">
                    <strong>{item.title}</strong>
                    <small>{item.meta}</small>
                    <em>{item.preview}</em>
                  </span>
                </button>
              ))
            ) : (
              <div className="empty-history">还没有会话。可以先从下方快捷问题开始。</div>
            )}
          </div>
        </aside>
      )}
      <div className="ai-chat-main">
        {isMobile && showMobileContextToast && (
          <div className="mobile-context-toast" role="status">
            <PanelTopOpen size={18} />
            <span>
              <b>{aiContext.isAvailable ? "已接入本月经营上下文" : "暂无可用经营上下文"}</b>
              <small>{aiContext.isAvailable ? `${aiContext.period} · ${data?.summary.discovered_files ?? 0} 个报表` : "前往数据中心核对报表与指标"}</small>
            </span>
          </div>
        )}
        {variant === "drawer" && (
          <div className="ai-drawer-merged-head">
            <div>
              <p className="panel-kicker">AI {AI_ASSISTANT_NAME}</p>
              <h3>{overview?.latest_period ?? "当前月份"} · {aiRuntime ? aiRuntime.model : "本地规则"}</h3>
              <span>直白老板口吻，引用指标证据，不确定会明说。</span>
            </div>
            <AiChatToolbar
              latestDiagnosis={latestDiagnosis}
              isThinking={isThinking}
              canAskAi={canAskAi}
              aiRuntime={aiRuntime}
              onStop={stopGenerating}
              onRegenerate={regenerate}
              onReset={resetChat}
              onConfigure={() => setIsAiConfigOpen(true)}
              onClose={onClose}
              compact
            />
          </div>
        )}
        {variant === "page" && (
          <AiChatToolbar
            latestDiagnosis={latestDiagnosis}
            isThinking={isThinking}
            canAskAi={canAskAi}
            aiRuntime={aiRuntime}
            onStop={stopGenerating}
            onRegenerate={regenerate}
            onReset={resetChat}
            onConfigure={() => setIsAiConfigOpen(true)}
            onOpenHistory={isHistoryCollapsed ? () => setIsHistoryCollapsed(false) : undefined}
          />
        )}

        {isMobile && (
          <header className="mobile-ai-toolbar">
            <div className="mobile-ai-title">
              <p className="panel-kicker">AI {AI_ASSISTANT_NAME}</p>
              <h3>经营问答</h3>
              <div className="mobile-ai-model">
                <KeyRound size={13} />
                <span>{overview?.latest_period ?? "待确认"}</span>
                <span>{describeDiagnosisModel(latestDiagnosis, aiRuntime)}</span>
              </div>
            </div>
            <div className="mobile-ai-actions">
              <button
                type="button"
                onClick={() => setMobileLayer((current) => openMobileLayer(current, "history"))}
                aria-label="打开历史问答"
                aria-pressed={mobileLayer === "history"}
              >
                <History size={18} />
              </button>
              <button
                type="button"
                onClick={() => setMobileLayer((current) => openMobileLayer(current, "context"))}
                aria-label="打开经营上下文"
                aria-pressed={mobileLayer === "context"}
              >
                <PanelTopOpen size={18} />
              </button>
              {isThinking ? (
                <button type="button" onClick={stopGenerating} aria-label="停止生成">
                  <StopCircle size={18} />
                </button>
              ) : (
                <button type="button" onClick={resetChat} aria-label="新建对话">
                  <Plus size={18} />
                </button>
              )}
            </div>
          </header>
        )}

        {!isMobile && <div className="chat-context-strip">
          <span>月份 {overview?.latest_period ?? "待确认"}</span>
          <span>模型 {aiRuntime ? aiRuntime.model : "本地规则"}</span>
          <span>协议 {aiRuntime ? aiRuntime.wire_api : "内置"}</span>
          <span>置信度 {latestDiagnosis ? formatPercent(latestDiagnosis.confidence) : latest ? formatPercent(latest.metric_confidence) : "待确认"}</span>
          <span>质量提示 {issueTotal} 个</span>
          {variant === "page" && isContextCollapsed && (
            <button className="ai-context-peek" type="button" onClick={() => setIsContextCollapsed(false)} aria-label="展开本轮对话上下文">
              <span>上下文</span>
              <strong>{overview?.latest_period ?? "待确认"}</strong>
            </button>
          )}
        </div>}

        {variant === "page" && !isContextCollapsed && (
          <aside className="ai-context-panel ai-context-overlay" aria-label="本轮对话上下文">
            <div className="context-panel-head">
              <div>
                <p className="panel-kicker">上下文</p>
                <h3>本轮对话读取的经营事实</h3>
              </div>
              <button type="button" onClick={() => setIsContextCollapsed(true)}>
                关闭
              </button>
            </div>
            {aiContext.isAvailable ? (
              <>
                <div className="context-metric-grid">
                  {contextMetrics.map((item) => <MetricBadge key={item.key} label={item.label} value={item.display} />)}
                </div>
                <div className="context-section">
                  <strong>证据</strong>
                  {(latestDiagnosis?.evidence ?? []).length ? (
                    latestDiagnosis?.evidence.map((item) => (
                      <span key={`${item.label}-${item.source}`}>{item.label} {item.value}｜{item.source}</span>
                    ))
                  ) : (
                    <span>生成诊断后展示引用指标。</span>
                  )}
                </div>
                <div className="context-section">
                  <strong>缺口</strong>
                  {!latestDiagnosis ? (
                    <span>尚未生成诊断，数据缺口待确认。</span>
                  ) : latestDiagnosis.gaps.length ? (
                    latestDiagnosis.gaps.map((gap) => <span key={gap}>{gap}</span>)
                  ) : (
                    <span>本轮诊断未发现关键数据缺口。</span>
                  )}
                </div>
              </>
            ) : (
              <div className="mobile-context-empty">
                <strong>暂无可用经营上下文</strong>
                <p>请先到数据中心核对报表与指标状态。</p>
                {onNavigateDataCenter && <button type="button" className="secondary-button" onClick={onNavigateDataCenter}>前往数据中心</button>}
              </div>
            )}
          </aside>
        )}

        <div ref={messageListRef} className="ai-message-list" aria-live="polite">
          {messages.map((message) => (
            <ChatMessageView
              message={message}
              key={message.id}
              isEditing={editingMessageId === message.id}
              editingDraft={editingDraft}
              isThinking={isThinking}
              onStartEdit={() => startEditMessage(message)}
              onDraftChange={setEditingDraft}
              onCancelEdit={cancelEditMessage}
              onSaveEdit={(content) => saveEditedMessage(message.id, content)}
              onRetry={() => retryAssistantMessage(message.id)}
              onDelete={() => deleteMessage(message.id)}
              onTypingFrame={() => setStreamTick((tick) => tick + 1)}
            />
          ))}
          {isThinking && !messages.some((message) => message.streaming) && (
            <div className="chat-row assistant">
              <div className="chat-avatar assistant-avatar"><BrainCircuit size={17} /></div>
              <div className="chat-message-body">
                <div className="chat-bubble thinking">
                  <div className="thinking-head">
                    <strong>{AI_ASSISTANT_NAME}正在诊断</strong>
                    <span className="typing-dots" aria-hidden="true"><i /><i /><i /></span>
                  </div>
                  <p className="thinking-steps">正在读取统一指标层与最新月份报表，核对风险信号、缺口和证据链，并组织老板口径的结论、证据和动作。</p>
                </div>
                <div className="chat-meta">
                  <span>正在读取指标层</span>
                  <span>核对风险信号</span>
                  <span>生成老板口径</span>
                </div>
              </div>
            </div>
          )}
          {error && <div className="chat-error">AI 诊断接口暂不可用：{error}</div>}
          {isMobile && (
            <div className="quick-prompts" aria-label="AI 快捷问题">
              {aiQuickPrompts.map((prompt) => (
                <button key={prompt} onClick={() => sendQuestion(prompt)} disabled={isThinking || !canAskAi}>
                  <Sparkles size={14} />
                  <span>{prompt}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {showNewResponse && (
          <div className="ai-new-response" role="status" aria-live="polite">
            <button type="button" onClick={() => followLatest()} aria-label="有新回复，回到最新消息">
              <span>有新回复</span>
              <strong>回到最新</strong>
              <ChevronDown size={15} aria-hidden="true" />
            </button>
          </div>
        )}

        {!isMobile && (
          <div className="quick-prompts" aria-label="AI 快捷问题">
            {aiQuickPrompts.map((prompt) => (
              <button key={prompt} onClick={() => sendQuestion(prompt)} disabled={isThinking || !canAskAi}>
                <Sparkles size={14} />
                <span>{prompt}</span>
              </button>
            ))}
          </div>
        )}

        {!canAskAi && (
          <div className="ai-context-unavailable" id="ai-context-unavailable" role="status" aria-live="polite">
            <span>暂无可用经营上下文。请先核对最新期间和指标，再发起 AI 诊断。</span>
            {onNavigateDataCenter && (
              <button type="button" className="secondary-button" onClick={onNavigateDataCenter}>前往数据中心</button>
            )}
          </div>
        )}

        <div className="chat-composer" ref={composerRef}>
          <textarea
            ref={composerTextareaRef}
            value={input}
            placeholder="发消息或输入 @ 关联上下文，例如：本月最该先处理哪个风险？"
            rows={1}
            aria-describedby={!canAskAi ? "ai-context-unavailable" : undefined}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) {
                event.preventDefault();
                sendQuestion(input);
              }
            }}
          />
          <button className="attach-button" title="关联更多上下文" type="button" onClick={attachContextToken} disabled={isThinking || !canAskAi}>
            <Plus size={22} />
          </button>
          <button className="voice-button" title="语音输入状态" type="button" onClick={noteVoicePending} disabled={isThinking || !canAskAi}>
            <Mic size={18} />
          </button>
          <button className="send-button" onClick={() => sendQuestion(input)} disabled={!input.trim() || isThinking || !canAskAi} title="发送" type="button">
            <Send size={19} />
          </button>
          <div className="composer-hint">
            <CornerDownLeft size={14} />
            <span>Enter 发送，Shift + Enter 换行。内容由 AI 生成，经营结论以指标证据为准。</span>
          </div>
        </div>
      </div>

      {isMobile && (
        <>
          <MobileBottomSheet
            open={mobileLayer === "history"}
            title="历史问答"
            onClose={dismissMobileLayer}
            className="mobile-ai-sheet"
          >
            <button
              className="mobile-ai-new-chat"
              type="button"
              onClick={() => {
                resetChat();
                dismissMobileLayer();
              }}
            >
              <Plus size={17} />
              <span>新对话</span>
            </button>
            <div className="mobile-ai-history-list">
              {historyItems.length ? (
                historyItems.map((item, index) => (
                  <button
                    type="button"
                    key={item.conversation.id}
                    className={item.conversation.id === activeSession.activeConversationId ? "active" : ""}
                    onClick={() => {
                      switchConversation(item.conversation.id);
                      dismissMobileLayer();
                    }}
                  >
                    <span className="history-index">{index + 1}</span>
                    <span className="history-copy">
                      <strong>{item.title}</strong>
                      <small>{item.meta}</small>
                      <em>{item.preview}</em>
                    </span>
                  </button>
                ))
              ) : (
                <div className="empty-history">还没有会话。可以先从下方快捷问题开始。</div>
              )}
            </div>
          </MobileBottomSheet>
          <MobileBottomSheet
            open={mobileLayer === "context"}
            title="本轮经营上下文"
            onClose={dismissMobileLayer}
            className="mobile-ai-sheet"
          >
            {aiContext.isAvailable ? (
              <>
                <div className="context-metric-grid">
                  {contextMetrics.map((item) => <MetricBadge key={item.key} label={item.label} value={item.display} />)}
                </div>
                <div className="context-section">
                  <strong>证据</strong>
                  {(latestDiagnosis?.evidence ?? []).length ? latestDiagnosis?.evidence.map((item) => (
                    <span key={`${item.label}-${item.source}`}>{item.label} {item.value}｜{item.source}</span>
                  )) : <span>生成诊断后展示引用指标。</span>}
                </div>
                <div className="context-section">
                  <strong>缺口</strong>
                  {!latestDiagnosis ? <span>尚未生成诊断，数据缺口待确认。</span> : latestDiagnosis.gaps.length
                    ? latestDiagnosis.gaps.map((gap) => <span key={gap}>{gap}</span>)
                    : <span>本轮诊断未发现关键数据缺口。</span>}
                </div>
              </>
            ) : (
              <div className="mobile-context-empty">
                <strong>暂无可用经营上下文</strong>
                <p>请先到数据中心核对报表与指标状态。</p>
                <button type="button" className="secondary-button" onClick={() => { dismissMobileLayer(); onNavigateDataCenter?.(); }}>
                  前往数据中心
                </button>
              </div>
            )}
          </MobileBottomSheet>
        </>
      )}

      <AiConfigDialog
        open={isAiConfigOpen}
        onClose={() => {
          pendingQuestionRef.current = null;
          setIsAiConfigOpen(false);
        }}
        onUseLocalRules={
          aiRuntime
            ? undefined
            : () => {
                acceptLocalRules();
                setIsAiConfigOpen(false);
                setMessages((current) => [
                  ...current,
                  {
                    id: makeMessageId("system"),
                    role: "system",
                    content: "已选择本地规则诊断。结论仍然基于统一指标层的真实数据，随时可以在右上角配置自己的模型。",
                  },
                ]);
                resumePendingQuestion();
              }
        }
        onSaved={(model) => {
          if (model === "本地规则") acceptLocalRules();
          setMessages((current) => [
            ...current,
            {
              id: makeMessageId("system"),
              role: "system",
              content:
                model === "本地规则"
                  ? "已清除 AI 配置，后续回答改用本地规则诊断。"
                  : `已启用 ${model}。API Key 只保存在当前页面内存中，刷新后需要重新填写。`,
            },
          ]);
          resumePendingQuestion();
        }}
      />
    </section>
  );
}

function ChatMessageView({
  message,
  isEditing,
  editingDraft,
  isThinking,
  onStartEdit,
  onDraftChange,
  onCancelEdit,
  onSaveEdit,
  onRetry,
  onDelete,
  onTypingFrame,
}: {
  message: UiChatMessage;
  isEditing: boolean;
  editingDraft: string;
  isThinking: boolean;
  onStartEdit: () => void;
  onDraftChange: (value: string) => void;
  onCancelEdit: () => void;
  onSaveEdit: (value: string) => void;
  onRetry: () => void;
  onDelete: () => void;
  onTypingFrame?: () => void;
}) {
  const shouldAnimate = message.role === "assistant" && Boolean(message.animate) && !message.streaming;
  const [visibleContent, setVisibleContent] = useState(shouldAnimate ? "" : message.content);
  const renderContent = message.streaming ? message.content : visibleContent;
  const isTyping = Boolean(message.streaming) || (shouldAnimate && visibleContent.length < message.content.length);
  const separatedReply = splitAssistantReply(renderContent);
  const displayedContent = message.role === "assistant" ? separatedReply.answer : renderContent;
  const processItems = message.role === "assistant" ? uniqueProcessItems([...separatedReply.thoughts, ...(message.process ?? [])]) : [];
  const showProcess = message.role === "assistant" && processItems.length > 0;
  const processOpen = Boolean(message.streaming && !displayedContent.trim());

  useEffect(() => {
    if (!shouldAnimate) {
      setVisibleContent(message.content);
      return;
    }
    let cursor = 0;
    let frame = 0;
    setVisibleContent("");
    const timer = window.setInterval(() => {
      cursor = Math.min(message.content.length, cursor + 4);
      frame += 1;
      setVisibleContent(message.content.slice(0, cursor));
      if (frame % 3 === 0) onTypingFrame?.();
      if (cursor >= message.content.length) {
        onTypingFrame?.();
        window.clearInterval(timer);
      }
    }, 14);
    return () => window.clearInterval(timer);
  }, [message.id, message.content, shouldAnimate]);

  const copy = () => {
    if (navigator.clipboard) void navigator.clipboard.writeText(displayedContent || message.content);
  };
  if (message.role === "system") {
    return <div className="chat-system-note">{message.content}</div>;
  }
  return (
    <div className={`chat-row ${message.role}`} id={`chat-${message.id}`}>
      <div className={`chat-avatar ${message.role === "assistant" ? "assistant-avatar" : ""}`}>
        {message.role === "assistant" ? <BrainCircuit size={17} /> : "我"}
      </div>
      <div className="chat-message-body">
        {isEditing ? (
          <div className="chat-edit-card">
            <textarea value={editingDraft} rows={4} onChange={(event) => onDraftChange(event.target.value)} />
            <div>
              <button type="button" onClick={onCancelEdit}>取消</button>
              <button type="button" onClick={() => onSaveEdit(editingDraft)} disabled={!editingDraft.trim() || isThinking}>保存并重新生成</button>
            </div>
          </div>
        ) : (
          <>
            {showProcess && (
              <details className="assistant-thinking-trace" open={processOpen}>
                <summary>
                  <span>{message.streaming ? "思考中" : `已思考${message.processElapsedSeconds ? `（用时 ${message.processElapsedSeconds} 秒）` : ""}`}</span>
                  {message.streaming && <span className="typing-dots" aria-hidden="true"><i /><i /><i /></span>}
                </summary>
                <p className="thinking-prose">{formatThinkingTrace(processItems)}</p>
              </details>
            )}
            {displayedContent.trim() && (
          <div className="chat-bubble">
            {displayedContent.split("\n").map((line, index) => (
              <p key={`${message.id}-${index}`}>{line}</p>
            ))}
            {isTyping && <span className="typing-caret" aria-hidden="true" />}
          </div>
            )}
          </>
        )}
        {message.diagnosis && (
          <div className="chat-meta">
            <span>{message.diagnosis.mode === "external_model" ? message.diagnosis.model ?? "外部模型" : "本地规则"}</span>
            <span>置信度 {formatPercent(message.diagnosis.confidence)}</span>
            <span>{message.diagnosis.evidence.length} 条证据</span>
            <span>{message.diagnosis.gaps.length ? `${message.diagnosis.gaps.length} 个缺口` : "无关键缺口"}</span>
          </div>
        )}
        <div className="chat-message-tools">
          <button onClick={copy} title="复制">
            <Copy size={13} />
            <span>复制</span>
          </button>
          {message.role === "user" && (
            <button onClick={onStartEdit} title="编辑问题" disabled={isThinking}>
              <Edit3 size={13} />
              <span>编辑</span>
            </button>
          )}
          {message.role === "assistant" && (
            <button onClick={onRetry} title="重试回复" disabled={isThinking}>
              <RotateCcw size={13} />
              <span>重试</span>
            </button>
          )}
          <button onClick={onDelete} title="删除消息" disabled={isThinking}>
            <Trash2 size={13} />
            <span>删除</span>
          </button>
        </div>
      </div>
      <button className="chat-copy" onClick={copy} title="复制">
        <Copy size={14} />
      </button>
    </div>
  );
}

function AiChatToolbar({
  latestDiagnosis,
  isThinking,
  canAskAi,
  aiRuntime,
  onStop,
  onRegenerate,
  onReset,
  onConfigure,
  onOpenHistory,
  onClose,
  compact = false,
}: {
  latestDiagnosis: AiDiagnosisResponse | null;
  isThinking: boolean;
  canAskAi: boolean;
  aiRuntime: AiRuntimeConfigSummary | null;
  onStop: () => void;
  onRegenerate: () => void;
  onReset: () => void;
  onConfigure: () => void;
  onOpenHistory?: () => void;
  onClose?: () => void;
  compact?: boolean;
}) {
  return (
    <div className={compact ? "ai-chat-actions compact-actions" : "ai-chat-toolbar"}>
      {!compact && (
        <div className="ai-chat-title-group">
          {onOpenHistory && (
            <button className="history-open-button" type="button" onClick={onOpenHistory} aria-label="展开历史问答">
              <PanelLeftOpen size={17} />
              <span>历史</span>
            </button>
          )}
          <div>
            <p className="panel-kicker">AI Conversation</p>
            <h3>{aiRuntime ? `${aiRuntime.model} 经营对话` : "经营对话（本地规则）"}</h3>
          </div>
        </div>
      )}
      <div className="ai-chat-actions">
        <button className="model-pill" type="button" onClick={onConfigure} title="配置 AI 模型与 API Key">
          <KeyRound size={13} />
          <span>{describeDiagnosisModel(latestDiagnosis, aiRuntime)}</span>
        </button>
        {isThinking && (
          <button className="stop-button" onClick={onStop} title="停止生成">
            <StopCircle size={16} />
            <span>停止</span>
          </button>
        )}
        <button className="icon-only" onClick={onRegenerate} title="重新生成" disabled={isThinking || !canAskAi}>
          <RotateCcw size={16} />
        </button>
        <button className="icon-only" onClick={onReset} title="清空对话">
          <Trash2 size={16} />
        </button>
        {onClose && (
          <button className="icon-only close-button compact-close" onClick={onClose} title="关闭">
            <X size={18} />
          </button>
        )}
      </div>
    </div>
  );
}

function SettingsView({
  data,
  user,
  accountEpoch,
  isAccountEpochCurrent,
  registerAccountAbort,
}: { data: ReportScanResponse; user: SessionUser } & AccountAsyncBoundary) {
  const canManage = user.role === "owner_admin";
  const canExport = user.role === "owner_admin" || user.role === "finance";
  const canReviewReports = user.role === "owner_admin" || user.role === "finance";
  const [settings, setSettings] = useState<ManagementSettings | null>(null);
  const [settingsMessage, setSettingsMessage] = useState<string | null>(null);
  const [exportResult, setExportResult] = useState<ManagementReportExportResponse | null>(null);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [systemHealth, setSystemHealth] = useState<SystemHealthResponse | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const mountedRef = useRef(false);
  const exportAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      exportAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchManagementSettings()
      .then((settingsResponse) => {
        if (!cancelled) setSettings(settingsResponse);
      })
      .catch((error: Error) => {
        if (!cancelled) setSettingsMessage(`设置读取失败：${error.message}`);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!canExport) {
      setAuditEvents([]);
      return () => {
        cancelled = true;
      };
    }
    fetchAuditEvents()
      .then((response) => {
        if (!cancelled) setAuditEvents(response);
      })
      .catch((error: Error) => {
        if (!cancelled) setSettingsMessage(`审计事件读取失败：${error.message}`);
      });
    return () => {
      cancelled = true;
    };
  }, [canExport]);

  useEffect(() => {
    let cancelled = false;
    if (!canManage) {
      setSystemHealth(null);
      return () => {
        cancelled = true;
      };
    }
    fetchSystemHealth()
      .then((response) => {
        if (!cancelled) setSystemHealth(response);
      })
      .catch((error: Error) => {
        if (!cancelled) setSettingsMessage(`系统健康读取失败：${error.message}`);
      });
    return () => {
      cancelled = true;
    };
  }, [canManage]);

  async function saveSettings() {
    if (!settings) return;
    setIsSaving(true);
    setSettingsMessage(null);
    try {
      const response = await updateManagementSettings(settings);
      setSettings(response);
      setSettingsMessage("目标和安全线已保存，后续首页和风险灯可直接读取。");
    } catch (error) {
      setSettingsMessage(error instanceof Error ? `保存失败：${error.message}` : "保存失败。");
    } finally {
      setIsSaving(false);
    }
  }

  async function exportReport(format: "markdown" | ManagementReportFileFormat = "markdown") {
    exportAbortRef.current?.abort();
    const controller = new AbortController();
    exportAbortRef.current = controller;
    const unregisterAbort = registerAccountAbort(controller);
    setIsExporting(true);
    setSettingsMessage(null);
    try {
      if (format !== "markdown") {
        const file = await exportManagementReportFile(data.summary.latest_period, format, controller.signal);
        if (!mountedRef.current || !isAccountEpochCurrent(accountEpoch) || controller.signal.aborted) return;
        downloadBlobFile(file.file_name, file.blob, file.content_type);
        setExportResult(null);
        const auditResponse = await fetchAuditEvents(controller.signal);
        if (!mountedRef.current || !isAccountEpochCurrent(accountEpoch) || controller.signal.aborted) return;
        setAuditEvents(auditResponse);
        setSettingsMessage(`${format === "pdf" ? "PDF" : "Excel"} 报告已下载，并写入导出审计。`);
        return;
      }
      const response = await exportManagementReport(data.summary.latest_period, controller.signal);
      if (!mountedRef.current || !isAccountEpochCurrent(accountEpoch) || controller.signal.aborted) return;
      setExportResult(response);
      downloadTextFile(response.file_name, response.content, response.content_type);
      const auditResponse = await fetchAuditEvents(controller.signal);
      if (!mountedRef.current || !isAccountEpochCurrent(accountEpoch) || controller.signal.aborted) return;
      setAuditEvents(auditResponse);
      setSettingsMessage(`Markdown 报告已下载并记录审计 #${response.audit_id}。`);
    } catch (error) {
      if (mountedRef.current && isAccountEpochCurrent(accountEpoch) && !controller.signal.aborted && !isAbortError(error)) {
        setSettingsMessage(error instanceof Error ? `导出失败：${error.message}` : "导出失败。");
      }
    } finally {
      unregisterAbort();
      if (exportAbortRef.current === controller) exportAbortRef.current = null;
      if (mountedRef.current && isAccountEpochCurrent(accountEpoch)) setIsExporting(false);
    }
  }

  const targetItems = settings
    ? [
        `年度营收目标：${formatMoney(settings.targets.annual_revenue_target)}`,
        `年度利润目标：${formatMoney(settings.targets.annual_profit_target)}`,
        `毛利率目标：${formatPercent(settings.targets.gross_margin_target)}`,
        `费用率控制目标：${formatPercent(settings.targets.expense_ratio_target)}`,
      ]
    : ["年度营收目标：读取中", "年度利润目标：读取中", "毛利率目标：读取中", "费用率控制目标：读取中"];
  const safetyItems = settings
    ? [
        `现金余额安全线：${formatMoney(settings.safety.cash_floor)}`,
        `库存余额控制线：${formatMoney(settings.safety.inventory_ceiling)}`,
        `负债率警戒线：${formatPercent(settings.safety.debt_ratio_ceiling)}`,
        `流动比率安全线：${formatNumber(settings.safety.current_ratio_floor)} 倍`,
      ]
    : ["现金余额安全线：读取中", "库存余额控制线：读取中", "负债率警戒线：读取中", "流动比率安全线：读取中"];
  return (
    <div className="page-stack settings-page">
      <section className="hero-panel">
        <div>
          <p className="panel-kicker">目标与权限</p>
          <h2>{canManage ? "经营目标、安全线和权限边界集中在一个工作台。" : "当前角色只能查看配置，不能修改权限和目标。"}</h2>
          <p>统一管理目标完成率、预警线与导出边界。当前已接入 SQLite 持久化、权限校验和导出审计。</p>
        </div>
        <div className="settings-badge">
          <Settings size={26} />
          <span>{canManage ? "可管理" : "只读"}</span>
        </div>
      </section>
      <section className="settings-grid">
        <ConfigPanel title="年度目标" items={targetItems} />
        <ConfigPanel title="安全线" items={safetyItems} />
        <ConfigPanel title="导出权限" items={["老板：PDF / Excel 全部导出", "财务：Excel 明细与口径复核", "部门：授权范围摘要", "顾问：只读报告"]} />
        <ConfigPanel
          title="数据源"
          items={[displayPath(String(data.summary.reports_dir)), "上传复核中心：已接入", "二期预留多公司/多账套"]}
        />
      </section>
      <SystemHealthPanel health={systemHealth} canManage={canManage} />
      <AiRuntimePanel />
      <UploadReviewCenter
        canReviewReports={canReviewReports}
        onMessage={setSettingsMessage}
        accountEpoch={accountEpoch}
        isAccountEpochCurrent={isAccountEpochCurrent}
        registerAccountAbort={registerAccountAbort}
      />
      <section className="settings-ops-panel">
        <div>
          <p className="panel-kicker">真实后端操作</p>
          <h2>目标、安全线和导出审计已经接入后端。</h2>
          <p>{settings?.updated_at ? `上次更新：${settings.updated_by} · ${formatTimestamp(settings.updated_at)}` : "当前使用默认管理目标，可由老板角色保存为正式配置。"}</p>
          {settingsMessage && <strong>{settingsMessage}</strong>}
        </div>
        <div className="settings-actions">
          <button className="primary-button icon-button" onClick={saveSettings} disabled={!canManage || !settings || isSaving}>
            <Settings size={17} />
            <span>{isSaving ? "保存中" : "保存目标与安全线"}</span>
          </button>
          <button className="secondary-button icon-button" onClick={() => exportReport("markdown")} disabled={!canExport || isExporting}>
            <FileSearch size={17} />
            <span>{isExporting ? "生成中" : "Markdown"}</span>
          </button>
          <button className="secondary-button icon-button" onClick={() => exportReport("pdf")} disabled={!canExport || isExporting}>
            <FileSearch size={17} />
            <span>PDF</span>
          </button>
          <button className="secondary-button icon-button" onClick={() => exportReport("excel")} disabled={!canExport || isExporting}>
            <FileSearch size={17} />
            <span>Excel</span>
          </button>
        </div>
        {exportResult && (
          <div className="export-preview">
            <span>{exportResult.file_name}</span>
            <small>审计编号 #{exportResult.audit_id} · {formatTimestamp(exportResult.generated_at)}</small>
            <p>{exportResult.content.slice(0, 220)}...</p>
          </div>
        )}
      </section>
      <section className="control-room">
        <div>
          <p className="panel-kicker">经营控制台</p>
          <h2>权限、目标和导出已经形成可用的管理闭环。</h2>
          <p>这里集中呈现老板关心的系统控制能力：谁能看、谁能改、谁能导出，以及每次报告是否可追踪。</p>
        </div>
        <div className="control-steps">
          {[
            ["01", "会话与角色", "老板、财务、部门、顾问四类角色已通过 SQLite 会话管理。"],
            ["02", "Token 与接口权限", "重扫、导出、设置已经经过 Bearer token 权限判断。"],
            ["03", "目标与安全线持久化", "目标和安全线已可保存，后续首页直接读取同一配置。"],
            ["04", "导出审计", "经营报告已记录导出用户、时间、范围、类型和文件名。"],
          ].map(([step, title, detail]) => (
            <article key={step}>
              <span>{step}</span>
              <strong>{title}</strong>
              <p>{detail}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="settings-ops-panel">
        <div>
          <p className="panel-kicker">审计中心</p>
          <h2>导出、上传和版本生效记录集中留痕。</h2>
          <p>管理层可以快速确认谁生成了报告、谁登记了报表、哪个月份版本已经生效。</p>
        </div>
        <div className="audit-event-list">
          {auditEvents.length ? (
            auditEvents.slice(0, 8).map((event, index) => (
              <div className="audit-event-item" key={`${event.event_type}-${event.target}-${event.created_at}-${index}`}>
                <strong>{event.event_type === "export" ? "报告导出" : "报表版本"}</strong>
                <span>
                  {event.period_key ?? "全局"} · {event.status} · {event.actor}
                </span>
                <small>
                  {event.target} · {formatTimestamp(event.created_at)}
                </small>
              </div>
            ))
          ) : (
            <p className="empty-note">暂无审计事件。生成报告或登记报表后会自动出现。</p>
          )}
        </div>
      </section>
      <section className="permission-matrix">
        <div className="section-head compact">
          <div>
            <h2>角色权限矩阵</h2>
            <p>页面操作和后端接口共用同一套角色边界，敏感动作不再只靠前端隐藏。</p>
          </div>
        </div>
        <div className="permission-table">
          {[
            ["老板 / 管理员", "全部数据", "目标与权限", "完整导出", "用户管理"],
            ["财务人员", "财务分析", "数据中心", "Excel 复核", "无用户管理"],
            ["部门负责人", "授权指标", "费用趋势", "摘要查看", "无原始报表"],
            ["只读顾问", "指定报告", "AI 摘要", "只读访问", "无导出明细"],
          ].map((row) => (
            <div className="permission-row" key={row[0]}>
              {row.map((cell) => (
                <span key={cell}>{cell}</span>
              ))}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function ArchitectureView({
  data,
  overview,
  metricLayer,
}: {
  data: ReportScanResponse;
  overview: DashboardOverviewResponse | null;
  metricLayer: MetricLayerResponse | null;
}) {
  const latest = overview?.latest_metric;
  const completeRatio = Math.round((data.summary.complete_files / Math.max(data.summary.total_files, 1)) * 100);
  const metricCoverage = metricLayer ? Math.round((metricLayer.summary.complete_periods / Math.max(metricLayer.summary.total_periods, 1)) * 100) : 0;
  return (
    <div className="page-stack">
      <section className="hero-panel architecture-hero">
        <div>
          <p className="panel-kicker">系统架构</p>
          <h2>这不是基础看板，而是一套从报表到经营动作的智能管理系统。</h2>
          <p>
            当前系统已经形成数据源层、指标口径层、分析层、AI 诊断层和前端工作台。所有经营结论都能回到报表、月份、科目和单元格证据。
          </p>
        </div>
        <div className="readiness-gauge">
          <strong>全链路</strong>
          <span>经营闭环</span>
        </div>
      </section>

      <section className="operating-loop">
        {operatingLoops.map(([title, detail], index) => (
          <article key={title}>
            <span>{index + 1}</span>
            <strong>{title}</strong>
            <p>{detail}</p>
          </article>
        ))}
      </section>

      <section className="architecture-scoreboard">
        <MetricMini label="报表完整率" value={`${completeRatio}%`} tone={completeRatio >= 70 ? "good" : "warn"} />
        <MetricMini label="指标完整率" value={`${metricCoverage}%`} tone={metricCoverage >= 70 ? "good" : "warn"} />
        <MetricMini label="最新置信度" value={latest ? `${Math.round(latest.metric_confidence * 100)}%` : "待确认"} tone={latest && latest.metric_confidence >= 0.9 ? "good" : "warn"} />
        <MetricMini label="AI 模式" value="自带密钥 / 规则双通道" />
      </section>

      <section className="architecture-grid">
        {architectureLayers.map((layer) => (
          <article className="architecture-card" key={layer.key}>
            <div className="architecture-card-head">
              <span>{layer.status}</span>
              <Layers size={18} />
            </div>
            <h3>{layer.title}</h3>
            <p>{layer.detail}</p>
            <small>{layer.proof}</small>
          </article>
        ))}
      </section>

      <section className="system-contract">
        <div>
          <p className="panel-kicker">系统契约</p>
          <h2>所有页面、AI 和导出都必须服从统一指标层。</h2>
          <p>这条规则是项目从“好看的页面”进入“能被老板和财务复核的经营系统”的分界线。</p>
        </div>
        <div className="contract-list">
          <span>前端不保存 API Key，不直接访问外部 AI。</span>
          <span>AI 只能读取结构化指标、风险信号和质量提示。</span>
          <span>任何经营结论必须能回到月份、文件、工作表和科目。</span>
          <span>导出报告必须和页面使用同一套指标口径。</span>
        </div>
      </section>

      <section className="roadmap-columns">
        <ConfigPanel title="当前可用能力" items={["角色登录与接口权限", "目标线与安全线保存", "经营报告生成与导出审计", "AI 诊断基于结构化证据"]} />
        <ConfigPanel title="二期架构预留" items={["多公司 / 多账套目录", "上传任务队列和解析重试", "现金流量表解析模型", "PostgreSQL 与审计日志"]} />
        <ConfigPanel title="管理层体验标准" items={["30 秒看清经营状态", "3 分钟定位风险原因", "经营会前导出报告", "异常月份可追溯到报表证据"]} />
      </section>
    </div>
  );
}

function ExecutivePanorama({
  overview,
  settings,
  onChartInsight,
  canAskAi,
}: {
  overview: DashboardOverviewResponse;
  settings: ManagementSettings | null;
  onChartInsight: (title: string, question: string) => void;
  canAskAi: boolean;
}) {
  const completeMetrics = overview.period_metrics.filter((metric) => metric.is_complete);
  const timeline = (completeMetrics.length ? completeMetrics : overview.period_metrics).slice(-12);
  const latest = overview.latest_metric;
  const monthLabels = timeline.map((metric) => metric.period_key);
  const revenue = timeline.map((metric) => toWan(metric.revenue));
  const profit = timeline.map((metric) => toWan(metric.profit_total));
  const cash = timeline.map((metric) => toWan(metric.cash));
  const inventory = timeline.map((metric) => toWan(metric.inventory));
  const grossMargin = timeline.map((metric) => toPercentNumber(metric.gross_margin));
  const debtRatio = timeline.map((metric) => toPercentNumber(metric.debt_ratio));
  const monthlyRevenueTarget = settings ? toWan(settings.targets.annual_revenue_target / 12) : null;
  const grossMarginTarget = settings ? toPercentNumber(settings.targets.gross_margin_target) : null;
  const cashFloor = settings ? toWan(settings.safety.cash_floor) : null;
  const inventoryCeiling = settings ? toWan(settings.safety.inventory_ceiling) : null;
  const debtCeiling = settings ? toPercentNumber(settings.safety.debt_ratio_ceiling) : null;
  const expenseItems: Array<{ name: string; value: number }> = [
    { name: "销售费用", value: toWan(latest?.selling_expense) },
    { name: "管理费用", value: toWan(latest?.admin_expense) },
    { name: "研发费用", value: toWan(latest?.rd_expense) },
    { name: "财务费用", value: toWan(latest?.finance_expense) },
  ].filter((item): item is { name: string; value: number } => item.value !== null);
  const dupontItems = [
    { name: "净利率", value: toPercentNumber(latest?.profit_margin) },
    { name: "资产周转", value: latest?.asset_turnover ?? null },
    { name: "权益乘数", value: latest?.equity_multiplier ?? null },
    { name: "ROE", value: toPercentNumber(latest?.roe) },
  ];

  const growthOption: EChartsOption = {
    color: ["#23615a", "#b57924", "#496c81"],
    tooltip: { trigger: "axis" },
    legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 10, textStyle: { color: "#53615a" } },
    grid: { left: 42, right: 44, top: 42, bottom: 30 },
    xAxis: { type: "category", data: monthLabels, axisLabel: { color: "#647069" }, axisLine: { lineStyle: { color: "#dde2d8" } } },
    yAxis: [
      { type: "value", name: "万元", axisLabel: { color: "#647069" }, splitLine: { lineStyle: { color: "#eef1ea" } } },
      { type: "value", name: "%", axisLabel: { color: "#647069" }, splitLine: { show: false } },
    ],
    series: [
      {
        name: "营收",
        type: "bar",
        data: revenue,
        barWidth: 18,
        itemStyle: { borderRadius: [4, 4, 0, 0] },
        markLine: monthlyRevenueTarget
          ? { symbol: "none", data: [{ yAxis: monthlyRevenueTarget, name: "月均营收目标" }], label: { formatter: "月均目标" }, lineStyle: { color: "#23615a", type: "dashed" } }
          : undefined,
      },
      { name: "利润", type: "line", data: profit, smooth: true, symbolSize: 7 },
      {
        name: "毛利率",
        type: "line",
        yAxisIndex: 1,
        data: grossMargin,
        smooth: true,
        symbolSize: 7,
        markLine: grossMarginTarget
          ? { symbol: "none", data: [{ yAxis: grossMarginTarget, name: "毛利率目标" }], label: { formatter: "毛利目标" }, lineStyle: { color: "#496c81", type: "dashed" } }
          : undefined,
      },
    ],
  };

  const workingCapitalOption: EChartsOption = {
    color: ["#496c81", "#8a6b2f", "#9a4f3a"],
    tooltip: { trigger: "axis" },
    legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 10, textStyle: { color: "#53615a" } },
    grid: { left: 42, right: 44, top: 42, bottom: 30 },
    xAxis: { type: "category", data: monthLabels, axisLabel: { color: "#647069" }, axisLine: { lineStyle: { color: "#dde2d8" } } },
    yAxis: [
      { type: "value", name: "万元", axisLabel: { color: "#647069" }, splitLine: { lineStyle: { color: "#eef1ea" } } },
      { type: "value", name: "%", axisLabel: { color: "#647069" }, splitLine: { show: false } },
    ],
    series: [
      {
        name: "现金",
        type: "line",
        data: cash,
        smooth: true,
        areaStyle: { opacity: 0.08 },
        symbolSize: 6,
        markLine: cashFloor
          ? { symbol: "none", data: [{ yAxis: cashFloor, name: "现金安全线" }], label: { formatter: "现金线" }, lineStyle: { color: "#496c81", type: "dashed" } }
          : undefined,
      },
      {
        name: "库存",
        type: "bar",
        data: inventory,
        barWidth: 16,
        itemStyle: { borderRadius: [4, 4, 0, 0] },
        markLine: inventoryCeiling
          ? { symbol: "none", data: [{ yAxis: inventoryCeiling, name: "库存控制线" }], label: { formatter: "库存线" }, lineStyle: { color: "#8a6b2f", type: "dashed" } }
          : undefined,
      },
      {
        name: "负债率",
        type: "line",
        yAxisIndex: 1,
        data: debtRatio,
        smooth: true,
        symbolSize: 6,
        markLine: debtCeiling
          ? { symbol: "none", data: [{ yAxis: debtCeiling, name: "负债率警戒线" }], label: { formatter: "负债警戒" }, lineStyle: { color: "#9a4f3a", type: "dashed" } }
          : undefined,
      },
    ],
  };

  const expenseOption: EChartsOption = {
    color: ["#23615a", "#b57924", "#496c81", "#9a4f3a"],
    tooltip: { trigger: "item" },
    series: [
      {
        name: "费用结构",
        type: "pie",
        radius: ["48%", "74%"],
        avoidLabelOverlap: true,
        label: { color: "#53615a", formatter: "{b}" },
        data: expenseItems,
      },
    ],
  };
  const latestRevenue = toWan(latest?.revenue) ?? 0;
  const profitBridgeItems = [
    { name: "营业收入", value: latestRevenue },
    { name: "营业成本", value: -(toWan(latest?.cost) ?? 0) },
    { name: "销售费用", value: -(toWan(latest?.selling_expense) ?? 0) },
    { name: "管理费用", value: -(toWan(latest?.admin_expense) ?? 0) },
    { name: "研发费用", value: -(toWan(latest?.rd_expense) ?? 0) },
    { name: "财务费用", value: -(toWan(latest?.finance_expense) ?? 0) },
    { name: "利润总额", value: toWan(latest?.profit_total) ?? 0 },
  ];
  const profitBridgeOption: EChartsOption = {
    color: ["#23615a"],
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: (value) => `${Number(value || 0).toFixed(1)} 万` },
    grid: { left: 42, right: 18, top: 26, bottom: 44 },
    xAxis: { type: "category", data: profitBridgeItems.map((item) => item.name), axisLabel: { color: "#647069", interval: 0, rotate: 18 } },
    yAxis: { type: "value", name: "万元", axisLabel: { color: "#647069" }, splitLine: { lineStyle: { color: "#eef1ea" } } },
    series: [
      {
        name: "利润桥",
        type: "bar",
        data: profitBridgeItems.map((item) => ({
          value: Number(item.value.toFixed(1)),
          itemStyle: { color: item.value >= 0 ? "#23615a" : "#b57924", borderRadius: [4, 4, 0, 0] },
        })),
        barWidth: 20,
      },
    ],
  };
  const structureOption: EChartsOption = {
    color: ["#23615a", "#496c81", "#b57924", "#9a4f3a"],
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: (value) => `${Number(value || 0).toFixed(1)} 万` },
    legend: { top: 0, right: 0, textStyle: { color: "#53615a" } },
    grid: { left: 72, right: 18, top: 42, bottom: 22 },
    xAxis: { type: "value", name: "万元", axisLabel: { color: "#647069" }, splitLine: { lineStyle: { color: "#eef1ea" } } },
    yAxis: { type: "category", data: ["结构"], axisLabel: { color: "#647069" } },
    series: [
      { name: "现金", type: "bar", stack: "assets", data: [toWan(latest?.cash) ?? 0], barWidth: 24 },
      { name: "应收", type: "bar", stack: "assets", data: [toWan(latest?.accounts_receivable) ?? 0] },
      { name: "库存", type: "bar", stack: "assets", data: [toWan(latest?.inventory) ?? 0] },
      { name: "负债", type: "bar", stack: "capital", data: [toWan(latest?.total_liabilities) ?? 0], barWidth: 24 },
      { name: "权益", type: "bar", stack: "capital", data: [toWan(latest?.equity) ?? 0] },
    ],
  };
  const pressureScatterOption: EChartsOption = {
    color: ["#23615a"],
    tooltip: {
      trigger: "item",
      formatter: (params) => {
        const value = (params as { value?: Array<number | string> }).value ?? [];
        return `${value[3] ?? ""}<br/>库存占资产 ${Number(value[0] ?? 0).toFixed(1)}%<br/>负债率 ${Number(value[1] ?? 0).toFixed(1)}%<br/>现金 ${Number(value[2] ?? 0).toFixed(1)} 万`;
      },
    },
    grid: { left: 48, right: 18, top: 28, bottom: 42 },
    xAxis: { type: "value", name: "库存占资产%", axisLabel: { color: "#647069" }, splitLine: { lineStyle: { color: "#eef1ea" } } },
    yAxis: { type: "value", name: "负债率%", axisLabel: { color: "#647069" }, splitLine: { lineStyle: { color: "#eef1ea" } } },
    series: [
      {
        name: "周转压力",
        type: "scatter",
        symbolSize: (value) => Math.max(10, Math.min(34, Number((value as number[])[2] ?? 0) / 80)),
        data: timeline.map((metric) => [
          toPercentNumber(metric.inventory_to_assets) ?? 0,
          toPercentNumber(metric.debt_ratio) ?? 0,
          toWan(metric.cash) ?? 0,
          metric.period_key,
        ]),
      },
    ],
  };
  const healthDimensions = [
    {
      key: "gross",
      name: "毛利",
      raw: toPercentNumber(latest?.gross_margin) ?? 0,
      max: 40,
      display: `${(toPercentNumber(latest?.gross_margin) ?? 0).toFixed(1)}%`,
    },
    {
      key: "profit",
      name: "净利",
      raw: toPercentNumber(latest?.profit_margin) ?? 0,
      max: 15,
      display: `${(toPercentNumber(latest?.profit_margin) ?? 0).toFixed(1)}%`,
    },
    {
      key: "cash",
      name: "现金覆盖",
      raw: toPercentNumber(latest?.cash_to_current_liabilities) ?? 0,
      max: 120,
      display: `${(toPercentNumber(latest?.cash_to_current_liabilities) ?? 0).toFixed(1)}%`,
    },
    {
      key: "turnover",
      name: "资产周转",
      raw: latest?.asset_turnover ?? 0,
      max: 1.5,
      display: (latest?.asset_turnover ?? 0).toFixed(2),
    },
    {
      key: "leverage",
      name: "低负债",
      raw: Math.max(0, 100 - (toPercentNumber(latest?.debt_ratio) ?? 0)),
      max: 100,
      display: `${(toPercentNumber(latest?.debt_ratio) ?? 0).toFixed(1)}% 负债`,
    },
  ].map((item) => {
    const ratio = Math.max(0, Math.min(1, item.raw / item.max));
    const tone = ratio < 0.45 ? "weak" : ratio < 0.7 ? "warn" : "good";
    return { ...item, ratio, tone };
  });
  const weakestDimension = [...healthDimensions].sort((a, b) => a.ratio - b.ratio)[0];
  const healthRadarOption: EChartsOption = {
    color: ["#23615a"],
    tooltip: { trigger: "item" },
    radar: {
      radius: "68%",
      indicator: healthDimensions.map((item) => ({ name: item.name, max: item.max })),
      axisName: { color: "#53615a" },
      splitLine: { lineStyle: { color: "#e5ebe3" } },
      splitArea: { areaStyle: { color: ["rgba(35,97,90,0.04)", "rgba(35,97,90,0.08)"] } },
      axisLine: { lineStyle: { color: "#d8ded4" } },
    },
    series: [
      {
        type: "radar",
        areaStyle: { opacity: 0.14 },
        data: [
          {
            name: "经营健康",
            value: healthDimensions.map((item) => item.raw),
          },
        ],
      },
    ],
  };

  return (
    <section className="panorama-panel">
      <div className="section-head compact">
        <div>
          <p className="panel-kicker">经营全景</p>
          <h2>把结果、结构和风险放在一张经营画布里看。</h2>
          <p>组合图负责看趋势，结构图负责看原因。金额统一折算为万元，比率独立走右轴，避免大数吃掉小数。</p>
          {!canAskAi && <p className="chart-ai-unavailable" role="status">最新期间暂无可用于 AI 解读的经营指标，请先到数据中心补齐并确认数据。</p>}
        </div>
      </div>
      <div className="panorama-grid">
        <ChartCard
          title="增长质量"
          helper="营收、利润和毛利率必须一起看。收入上升但毛利率下滑，经营质量并不一定变好。"
          judgment="判断：收入增长必须同时带动利润和毛利率，否则只是规模变大。"
          evidence="口径：营收、利润总额、毛利率、月均营收目标。"
          className="wide"
          aiDisabled={!canAskAi}
          onAi={() => onChartInsight("增长质量", chartQuestion("增长质量", latest, "重点看营收、利润、毛利率和目标线偏离，给老板三条行动建议。"))}
        >
          <EChart option={growthOption} />
        </ChartCard>
        <ChartCard
          title="现金与压力"
          helper="现金、库存和负债率放在一起看，能更快判断周转压力是不是正在变重。"
          judgment="判断：库存和负债率同时走高时，现金再高也要追问周转质量。"
          evidence="口径：现金、库存、负债率、现金安全线、库存控制线。"
          className="wide"
          aiDisabled={!canAskAi}
          onAi={() => onChartInsight("现金与压力", chartQuestion("现金与压力", latest, "重点看现金安全线、库存控制线、负债率警戒线和周转压力。"))}
        >
          <EChart option={workingCapitalOption} />
        </ChartCard>
        <ChartCard
          title="费用结构"
          helper="费用看占比，也要看是否支撑增长。管理费用异常时优先下钻明细。"
          judgment="判断：费用不是越低越好，关键看是否换来收入、毛利或组织效率。"
          evidence="口径：销售、管理、研发、财务费用本期金额。"
          aiDisabled={!canAskAi}
          onAi={() => onChartInsight("费用结构", chartQuestion("费用结构", latest, "指出费用结构是否合理，以及下一步应优先复核哪些费用。"))}
        >
          {expenseItems.length ? <EChart option={expenseOption} compact /> : <div className="empty-chart">费用数据不足</div>}
        </ChartCard>
        <div className="dupont-ladder">
          <div>
            <p className="panel-kicker">杜邦拆解</p>
            <h3>ROE 不只看结果，要拆利润率、周转和杠杆。</h3>
          </div>
          {dupontItems.map((item) => (
            <div className="ladder-row" key={item.name}>
              <span>{item.name}</span>
              <strong>{item.value === null ? "待确认" : item.name.includes("率") || item.name === "ROE" ? `${item.value.toFixed(1)}%` : item.value.toFixed(2)}</strong>
            </div>
          ))}
        </div>
        <ChartCard
          title="利润桥"
          helper="从收入一路拆到利润总额，快速看本月利润主要被成本还是费用吃掉。"
          judgment="判断：先找最大吞噬项，再决定控成本还是控费用。"
          evidence="口径：营业收入、营业成本、四项期间费用、利润总额。"
          className="wide"
          aiDisabled={!canAskAi}
          onAi={() => onChartInsight("利润桥", chartQuestion("利润桥", latest, "说明利润从收入到利润总额的主要消耗项，并给出优先控制动作。"))}
        >
          <EChart option={profitBridgeOption} />
        </ChartCard>
        <ChartCard
          title="资产负债结构"
          helper="把资产端现金、应收、库存和资本端负债、权益放在一起看，判断结构是否偏重。"
          judgment="判断：资产端是否被应收和库存占住，资本端是否被负债推高。"
          evidence="口径：现金、应收、库存、总负债、所有者权益。"
          className="wide"
          aiDisabled={!canAskAi}
          onAi={() => onChartInsight("资产负债结构", chartQuestion("资产负债结构", latest, "重点判断现金、应收、库存、负债和权益结构是否健康。"))}
        >
          <EChart option={structureOption} />
        </ChartCard>
        <ChartCard
          title="周转压力矩阵"
          helper="横轴看库存占资产，纵轴看负债率，气泡越大代表现金越厚。右上区域要优先追问。"
          judgment="判断：右上角代表库存重、杠杆高，是经营会优先追问区。"
          evidence="口径：库存占资产、负债率、现金余额。"
          className="wide"
          aiDisabled={!canAskAi}
          onAi={() => onChartInsight("周转压力矩阵", chartQuestion("周转压力矩阵", latest, "找出库存和负债同时偏高的月份，并说明现金缓冲是否足够。"))}
        >
          <EChart option={pressureScatterOption} />
        </ChartCard>
        <ChartCard
          title="经营健康雷达"
          helper="用毛利、净利、现金覆盖、资产周转和低负债五个维度看综合经营状态。"
          judgment="判断：最短的那根轴，就是本月经营修复的优先方向。"
          evidence="口径：毛利率、利润率、现金短债覆盖、资产周转、低负债。"
          className="span-all"
          aiDisabled={!canAskAi}
          onAi={() => onChartInsight("经营健康雷达", chartQuestion("经营健康雷达", latest, "指出最弱维度和本月最应优先修复的一项。"))}
        >
          <div className="health-radar-layout">
            <EChart option={healthRadarOption} />
            <div className="health-dim-list">
              <div className="health-dim-priority">
                <span>本月优先修复</span>
                <strong>{weakestDimension?.name ?? "待确认"}</strong>
              </div>
              {healthDimensions.map((item) => (
                <div className={`health-dim-row ${item.tone}`} key={item.key}>
                  <header>
                    <span>{item.name}</span>
                    <strong>{item.display}</strong>
                  </header>
                  <div className="health-dim-track" aria-hidden="true">
                    <i style={{ width: `${Math.round(item.ratio * 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </ChartCard>
      </div>
    </section>
  );
}

function ChartCard({
  title,
  helper,
  judgment,
  evidence,
  className = "",
  onAi,
  aiDisabled = false,
  children,
}: {
  title: string;
  helper: string;
  judgment?: string;
  evidence?: string;
  className?: string;
  onAi?: () => void;
  aiDisabled?: boolean;
  children: ReactNode;
}) {
  return (
    <article className={`chart-card ${className}`}>
      <div className="chart-card-head">
        <h3>{title}</h3>
        <div>
          <span>统一指标层</span>
          {onAi && <button onClick={onAi} disabled={aiDisabled} title={aiDisabled ? "请先补齐并确认最新期间经营指标" : undefined}>AI 追问</button>}
        </div>
      </div>
      {children}
      <div className="chart-judgment">
        <strong>{judgment ?? helper}</strong>
        {evidence && <span>{evidence}</span>}
        <p>{helper}</p>
      </div>
    </article>
  );
}

function EChart({ option, compact = false }: { option: EChartsOption; compact?: boolean }) {
  const chartRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!chartRef.current) return;
    let disposed = false;
    let chart: ReturnType<EChartsCore["init"]> | null = null;
    let resizeObserver: ResizeObserver | null = null;
    const container = chartRef.current;

    loadECharts().then((echartsCore) => {
      if (disposed) return;
      chart = echartsCore.init(container, undefined, { renderer: "canvas" });
      chart.setOption(option, true);
      resizeObserver = new ResizeObserver(() => chart?.resize());
      resizeObserver.observe(container);
    });

    return () => {
      disposed = true;
      resizeObserver?.disconnect();
      chart?.dispose();
    };
  }, [option]);

  return <div className={compact ? "echart compact" : "echart"} ref={chartRef} />;
}

function QualityPanel({ data }: { data: ReportScanResponse }) {
  const summary = data.summary;
  const topIssues = Object.entries(summary.issue_counts);
  return (
    <section className="quality-panel">
      <div>
        <p className="panel-kicker">旧报表缺口说明</p>
        <h2>历史月份存在资产负债表缺口，首页不再用完整率评价经营。</h2>
        <p>
          当前能读取 {summary.ok_files} 个文件；{summary.complete_files} 个完整，{summary.partial_files} 个需要后续复核。
          这些缺口主要用于口径追踪，不再放到老板首页抢经营重点。
          {summary.duplicate_periods.length > 0 ? ` 存在重复期间：${summary.duplicate_periods.join("、")}。` : " 暂未发现重复期间。"}
        </p>
      </div>
      <div className="issue-strip" aria-label="问题分布">
        {topIssues.length === 0 ? (
          <span className="issue-chip good">未发现质量问题</span>
        ) : (
          topIssues.map(([code, count]) => (
            <span className="issue-chip" key={code}>
              {issueLabels[code] ?? code}：{count}
            </span>
          ))
        )}
      </div>
    </section>
  );
}

function ReportWorkspace({
  data,
  reports,
  filter,
  filterCounts,
  onFilterChange,
}: {
  data: ReportScanResponse;
  reports: ReportFile[];
  filter: FilterKey;
  filterCounts: Record<FilterKey, number>;
  onFilterChange: (filter: FilterKey) => void;
}) {
  return (
    <section className="workspace">
      <div className="section-head">
        <div>
          <h2>报表读取状态</h2>
          <p>优先处理“读取失败”和“需处理”，部分可用的旧报表会进入后续口径复核。</p>
          <p className="path-line" title={String(data.summary.reports_dir)}>
            目录：{displayPath(String(data.summary.reports_dir))}
          </p>
        </div>
        <div className="filters" aria-label="状态筛选">
          {(Object.keys(filterLabels) as FilterKey[]).map((key) => (
            <button className={filter === key ? "filter active" : "filter"} key={key} onClick={() => onFilterChange(key)}>
              {filterLabels[key]} <span>{filterCounts[key]}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="scan-intake-strip" aria-label="扫描纳入口径">
        <span>发现文件 {data.summary.discovered_files}</span>
        <span>纳入报表 {data.summary.total_files}</span>
        <span>忽略文件 {data.summary.ignored_files}</span>
        {Object.entries(data.summary.ignored_by_reason).map(([reason, count]) => (
          <span key={reason}>{ignoreReasonLabels[reason] ?? reason} {count}</span>
        ))}
      </div>

      {reports.length === 0 ? (
        <div className="empty-state">
          <strong>没有匹配的报表</strong>
          <p>切换筛选条件，或点击“重新扫描”刷新报表目录。</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>期间</th>
                <th>文件</th>
                <th>状态</th>
                <th>报表命中</th>
                <th>工作表</th>
                <th>质量问题</th>
                <th>下一步</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((report) => (
                <ReportRow key={report.relative_path} report={report} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function ExecutiveKpiCard({ kpi }: { kpi: KpiCard }) {
  const Icon = kpiIcon(kpi.key);
  return (
    <article className={`executive-kpi ${kpi.status}`}>
      <div className="kpi-head">
        <Icon size={18} />
        <span>{kpi.label}</span>
      </div>
      <strong>{kpi.display_value}</strong>
      <div className="kpi-meta">
        <small>{kpi.helper}</small>
        {kpi.change_label && <em>{kpi.change_label}</em>}
      </div>
    </article>
  );
}

function TrendBoard({ trends }: { trends: TrendSeries[] }) {
  const primary = trends.filter((trend) => ["revenue", "profit_total", "cash", "inventory"].includes(trend.key));
  const ratios = trends.filter((trend) => ["gross_margin", "debt_ratio"].includes(trend.key));
  return (
    <section className="trend-board">
      <div className="section-head compact">
        <div>
          <h2>经营趋势</h2>
          <p>最近 12 个有数据月份，金额单位为万元，比率单位为百分比。</p>
        </div>
      </div>
      <div className="trend-grid">
        {primary.map((trend) => (
          <TrendCard trend={trend} key={trend.key} />
        ))}
      </div>
      <div className="ratio-grid">
        {ratios.map((trend) => (
          <TrendCard trend={trend} key={trend.key} compact />
        ))}
      </div>
    </section>
  );
}

function TrendCard({ trend, compact = false }: { trend: TrendSeries; compact?: boolean }) {
  const values = trend.points.map((point) => point.value).filter((value): value is number => value !== null);
  const latest = [...trend.points].reverse().find((point) => point.value !== null);
  const peak = values.length ? Math.max(...values) : null;
  const low = values.length ? Math.min(...values) : null;
  const drawable = trend.points.filter((point) => point.value !== null);
  const first = drawable[0];
  return (
    <article className={compact ? "trend-card compact" : "trend-card"}>
      <div className="trend-card-head">
        <div>
          <span>{trend.label}</span>
          <strong>{latest ? formatTrendValue(latest.value, trend.unit) : "待确认"}</strong>
        </div>
        <LineChart size={18} />
      </div>
      <MiniTrendChart points={trend.points} unit={trend.unit} />
      <div className="trend-card-foot">
        <span>{values.length ? `${first?.period_key ?? ""} 至 ${latest?.period_key ?? ""}` : "暂无可绘制数据"}</span>
        <span>峰值 {formatTrendValue(peak, trend.unit)}</span>
        <span>低点 {formatTrendValue(low, trend.unit)}</span>
      </div>
    </article>
  );
}

function RiskPanel({ risks, overview }: { risks: RiskSignal[]; overview: DashboardOverviewResponse | null }) {
  const latest = overview?.latest_metric;
  const watchChips = [
    { label: `库存 ${formatMoney(latest?.inventory)}`, warn: true },
    { label: `现金 ${formatMoney(latest?.cash)}`, warn: false },
    { label: `负债率 ${formatPercent(latest?.debt_ratio)}`, warn: (latest?.debt_ratio ?? 0) > 0.55 },
    { label: `毛利率 ${formatPercent(latest?.gross_margin)}`, warn: (latest?.gross_margin ?? 1) < 0.28 },
  ];
  const criticalCount = risks.filter((risk) => risk.level === "critical").length;
  const warningCount = risks.filter((risk) => risk.level === "warning").length;

  return (
    <section className="risk-panel">
      <div className="panel-title">
        <AlertTriangle size={18} />
        <h3>风险灯</h3>
      </div>
      <div className="risk-panel-body">
        {risks.length === 0 ? (
          <p className="muted">当前结构化指标未触发明显风险。继续补齐目标线后，预警会更准。</p>
        ) : (
          <div className="risk-list">
            {risks.map((risk) => (
              <article className={`risk-item ${risk.level}`} key={risk.key}>
                <strong>{risk.title}</strong>
                <span>{risk.detail}</span>
                <small>证据：{risk.evidence}</small>
                <p>{risk.action}</p>
              </article>
            ))}
          </div>
        )}
        <div className="risk-panel-aside">
          <div className="risk-chip-row">
            <span className="risk-chip">{risks.length ? `${risks.length} 项信号` : "暂无信号"}</span>
            {criticalCount > 0 && <span className="risk-chip warn">严重 {criticalCount}</span>}
            {warningCount > 0 && <span className="risk-chip warn">关注 {warningCount}</span>}
          </div>
          <div className="risk-chip-row">
            {watchChips.map((chip) => (
              <span className={chip.warn ? "risk-chip warn" : "risk-chip"} key={chip.label}>
                {chip.label}
              </span>
            ))}
          </div>
          <p className="risk-focus-note">
            {risks[0]?.action ?? "把库存、现金和负债率放到同一张桌上复盘，优先处理占用现金最重的一项。"}
          </p>
        </div>
      </div>
    </section>
  );
}

function ManagementSummaryPanel({ overview }: { overview: DashboardOverviewResponse | null }) {
  const latest = overview?.latest_metric;
  const lines = overview?.management_summary ?? ["指标层暂不可用。先处理数据读取，再输出经营建议。"];
  return (
    <section className="management-summary">
      <div className="panel-title">
        <Bot size={18} />
        <h3>AI 管理摘要</h3>
      </div>
      <div className="management-summary-body">
        <div className="summary-lines">
          {lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
        <div className="summary-metric-strip" aria-label="摘要关键指标">
          <article>
            <span>本期营收</span>
            <strong>{formatMoney(latest?.revenue)}</strong>
          </article>
          <article>
            <span>利润总额</span>
            <strong>{formatMoney(latest?.profit_total)}</strong>
          </article>
          <article>
            <span>毛利率</span>
            <strong>{formatPercent(latest?.gross_margin)}</strong>
          </article>
          <article>
            <span>报告月份</span>
            <strong>{overview?.latest_period ?? "待确认"}</strong>
          </article>
        </div>
      </div>
    </section>
  );
}

function AnalysisCard({
  title,
  icon: Icon,
  conclusion,
  evidence,
  action,
  children,
}: {
  title: string;
  icon: typeof Gauge;
  conclusion: string;
  evidence: string;
  action: string;
  children: ReactNode;
}) {
  return (
    <section className="analysis-card">
      <div className="panel-title">
        <Icon size={18} />
        <h3>{title}</h3>
      </div>
      <strong className="analysis-conclusion">{conclusion}</strong>
      <div className="analysis-visual">{children}</div>
      <p>证据：{evidence}</p>
      <small>{action}</small>
    </section>
  );
}

function MiniBar({ label, value, tone }: { label: string; value: number | null; tone: "good" | "warn" | "neutral" }) {
  const safeValue = Math.max(value ?? 0, 0);
  return (
    <div className={`mini-bar ${tone}`}>
      <span>{label}</span>
      <div>
        <i style={{ width: `${Math.min(safeValue / 2500, 1) * 100}%` }} />
      </div>
      <strong>{value === null ? "待确认" : `${value.toFixed(0)}万`}</strong>
    </div>
  );
}

function StructureBars({ items }: { items: Array<[string, number | null | undefined]> }) {
  return (
    <div className="structure-bars">
      {items.map(([label, value]) => (
        <div className="structure-row" key={label}>
          <span>{label}</span>
          <div>
            <i style={{ width: `${Math.min((value ?? 0) * 500, 100)}%` }} />
          </div>
          <strong>{formatPercent(value)}</strong>
        </div>
      ))}
    </div>
  );
}

function MetricBadge({ label, value }: { label: string; value: string }) {
  return (
    <div className="metric-badge">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function BalanceStructure({ metric }: { metric: FinancialPeriodMetric | null }) {
  const liabilities = metric?.debt_ratio ?? 0;
  const equity = metric?.equity_ratio ?? Math.max(0, 1 - liabilities);
  return (
    <div className="balance-structure">
      <div className="balance-track">
        <i className="liability" style={{ width: `${Math.min(liabilities * 100, 100)}%` }} />
        <i className="equity" style={{ width: `${Math.min(equity * 100, 100)}%` }} />
      </div>
      <div className="balance-labels">
        <span>负债 {formatPercent(metric?.debt_ratio)}</span>
        <span>权益 {formatPercent(metric?.equity_ratio)}</span>
      </div>
    </div>
  );
}

function DupontPanel({ metric }: { metric: FinancialPeriodMetric | null }) {
  return (
    <div className="dupont-panel">
      <MetricBadge label="净利率" value={formatPercent(metric?.profit_margin)} />
      <MetricBadge label="资产周转" value={formatNumber(metric?.asset_turnover)} />
      <MetricBadge label="权益乘数" value={formatNumber(metric?.equity_multiplier)} />
      <MetricBadge label="ROE" value={formatPercent(metric?.roe)} />
    </div>
  );
}

function FloatingAiAssistant({
  data,
  overview,
  session,
  onSessionChange,
  onStreamAbortReady,
}: {
  data: ReportScanResponse;
  overview: DashboardOverviewResponse | null;
  session: AiChatSessionState;
  onSessionChange: Dispatch<SetStateAction<AiChatSessionState>>;
  onStreamAbortReady: (handler: (() => void) | null) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [floatingPosition, setFloatingPosition] = useState<{ left: number; top: number } | null>(null);
  const [isDraggingFloat, setIsDraggingFloat] = useState(false);
  const floatButtonRef = useRef<HTMLButtonElement | null>(null);
  const floatDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    initialLeft: number;
    initialTop: number;
    moved: boolean;
  } | null>(null);
  const floatingButtonStyle = floatingPosition
    ? { left: `${floatingPosition.left}px`, top: `${floatingPosition.top}px`, right: "auto", bottom: "auto" }
    : undefined;

  useEffect(() => {
    const button = floatButtonRef.current;
    if (!button || !floatingPosition) return;
    const rect = button.getBoundingClientRect();
    const next = clampFloatingAiPosition(floatingPosition.left, floatingPosition.top, rect.width, rect.height);
    if (next.left !== floatingPosition.left || next.top !== floatingPosition.top) setFloatingPosition(next);
  }, [floatingPosition]);

  function startFloatingDrag(event: React.PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    floatDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      initialLeft: rect.left,
      initialTop: rect.top,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function startFloatingMouseDrag(event: React.MouseEvent<HTMLButtonElement>) {
    if (event.button !== 0 || floatDragRef.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const dragState = {
      pointerId: -1,
      startX: event.clientX,
      startY: event.clientY,
      initialLeft: rect.left,
      initialTop: rect.top,
      moved: false,
    };
    floatDragRef.current = dragState;
    const move = (moveEvent: MouseEvent) => {
      const deltaX = moveEvent.clientX - dragState.startX;
      const deltaY = moveEvent.clientY - dragState.startY;
      if (Math.abs(deltaX) > 4 || Math.abs(deltaY) > 4) {
        dragState.moved = true;
        setIsDraggingFloat(true);
      }
      if (!dragState.moved || !floatButtonRef.current) return;
      const nextRect = floatButtonRef.current.getBoundingClientRect();
      setFloatingPosition(clampFloatingAiPosition(dragState.initialLeft + deltaX, dragState.initialTop + deltaY, nextRect.width, nextRect.height));
    };
    const end = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", end);
      floatDragRef.current = null;
      setIsDraggingFloat(false);
      if (!dragState.moved) setIsOpen(true);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", end);
  }

  function moveFloatingButton(event: React.PointerEvent<HTMLButtonElement>) {
    const drag = floatDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    if (Math.abs(deltaX) > 4 || Math.abs(deltaY) > 4) {
      drag.moved = true;
      setIsDraggingFloat(true);
    }
    if (!drag.moved) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setFloatingPosition(clampFloatingAiPosition(drag.initialLeft + deltaX, drag.initialTop + deltaY, rect.width, rect.height));
  }

  function endFloatingDrag(event: React.PointerEvent<HTMLButtonElement>) {
    const drag = floatDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.currentTarget.releasePointerCapture(event.pointerId);
    floatDragRef.current = null;
    setIsDraggingFloat(false);
    if (!drag.moved) setIsOpen(true);
  }

  return (
    <>
      <button
        ref={floatButtonRef}
        className={isDraggingFloat ? "floating-ai-button dragging" : "floating-ai-button"}
        style={floatingButtonStyle}
        data-tour="floating-ai"
        onPointerDown={startFloatingDrag}
        onPointerMove={moveFloatingButton}
        onPointerUp={endFloatingDrag}
        onMouseDown={startFloatingMouseDrag}
        onPointerCancel={() => {
          floatDragRef.current = null;
          setIsDraggingFloat(false);
        }}
        title="拖动位置，点击打开 AI 经营助手"
        aria-label="打开 AI 经营助手，可拖动"
      >
        <span className="ai-float-core">
          <Sparkles size={19} />
        </span>
        <span className="ai-float-copy">
          <strong>问 AI</strong>
          <small>经营助手</small>
        </span>
      </button>
      {isOpen && (
        <div className="ai-drawer-layer">
          <button className="drawer-backdrop" type="button" aria-label="关闭 AI 经营助手" onClick={() => setIsOpen(false)} />
          <aside className="ai-drawer" aria-label="AI 经营助手">
            <AiChatWorkspace data={data} overview={overview} variant="drawer" session={session} onSessionChange={onSessionChange} onClose={() => setIsOpen(false)} onStreamAbortReady={onStreamAbortReady} />
          </aside>
        </div>
      )}
    </>
  );
}

function clampFloatingAiPosition(left: number, top: number, width: number, height: number) {
  const margin = 12;
  const maxLeft = Math.max(margin, window.innerWidth - width - margin);
  const maxTop = Math.max(margin, window.innerHeight - height - margin);
  return {
    left: Math.min(Math.max(left, margin), maxLeft),
    top: Math.min(Math.max(top, margin), maxTop),
  };
}

function Metric({
  label,
  value,
  helper,
  icon: Icon,
  tone = "neutral",
  wide = false,
}: {
  label: string;
  value: number | string;
  helper: string;
  icon: typeof Gauge;
  tone?: "neutral" | "good" | "warn" | "bad";
  wide?: boolean;
}) {
  return (
    <article className={`metric ${tone} ${wide ? "wide" : ""}`}>
      <Icon size={18} />
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{helper}</small>
    </article>
  );
}

function kpiIcon(key: string) {
  if (key.includes("revenue")) return BarChart3;
  if (key.includes("profit")) return Target;
  if (key === "cash") return WalletCards;
  if (key === "inventory") return Package;
  if (key.includes("ratio")) return Percent;
  return Gauge;
}

function InsightPanel({ title, icon: Icon, items }: { title: string; icon: typeof Gauge; items: string[] }) {
  return (
    <section className="insight-panel">
      <div className="panel-title">
        <Icon size={18} />
        <h3>{title}</h3>
      </div>
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

function ConfigPanel({ title, items }: { title: string; items: string[] }) {
  return (
    <section className="config-panel">
      <h3>{title}</h3>
      <div className="config-list">
        {items.map((item) => (
          <span key={item}>{item}</span>
        ))}
      </div>
    </section>
  );
}

function SystemHealthPanel({ health, canManage }: { health: SystemHealthResponse | null; canManage: boolean }) {
  const checks = health ? Object.entries(health.checks) : [];
  const overallStatus = health?.status ?? (canManage ? "loading" : "restricted");
  const overallLabel = health ? systemHealthLabel(health.status) : canManage ? "读取中" : "不可见";
  return (
    <section className="settings-ops-panel system-health-panel">
      <header className="system-health-summary">
        <div>
          <p className="panel-kicker">系统健康</p>
          <h2>{canManage ? "运行状态与关键依赖" : "系统健康仅管理员可见"}</h2>
        </div>
        <span className={`system-health-overall ${overallStatus}`}>
          <i aria-hidden="true" />
          {overallLabel}
        </span>
        <p className="system-health-meta">
          {health
            ? `环境 ${health.environment} · 版本 ${health.version} · 检查时间 ${formatTimestamp(health.generated_at)}`
            : "部署时需要能看到数据库、报表目录、指标快照和 AI 配置是否正常。"}
        </p>
      </header>
      <div className="system-health-grid">
        {checks.length ? (
          checks.map(([key, check]) => (
            <article className={`system-health-card ${check.status}`} key={key}>
              <div className="system-health-card-head">
                <strong>{check.label}</strong>
                <span>{systemHealthLabel(check.status)}</span>
              </div>
              <p>{check.detail}</p>
            </article>
          ))
        ) : (
          <p className="empty-note">{canManage ? "系统健康读取中。" : "当前角色无权查看部署和配置状态。"}</p>
        )}
      </div>
    </section>
  );
}

function AiRuntimePanel() {
  const runtime = useAiRuntimeConfig();
  const [isOpen, setIsOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  return (
    <section className="settings-ops-panel">
      <div>
        <p className="panel-kicker">AI 模型（BYOK）</p>
        <h2>
          {runtime
            ? `当前使用 ${runtime.model}（${runtime.provider} · 密钥尾号 ${runtime.api_key_tail}）`
            : "尚未配置模型，AI 问答走本地规则诊断。"}
        </h2>
        <p>
          服务端不保存任何模型 API Key。密钥只存在于当前浏览器页面内存，随请求转发给你自己选择的服务商，刷新页面后需要重新填写。
        </p>
        {notice && <strong>{notice}</strong>}
      </div>
      <div className="settings-actions">
        <button className="primary-button icon-button" type="button" onClick={() => setIsOpen(true)}>
          <KeyRound size={17} />
          <span>{runtime ? "修改模型配置" : "配置模型与 API Key"}</span>
        </button>
      </div>
      <AiConfigDialog
        open={isOpen}
        onClose={() => setIsOpen(false)}
        onSaved={(model) =>
          setNotice(model === "本地规则" ? "已清除 AI 配置，改用本地规则诊断。" : `已启用 ${model}。`)
        }
      />
    </section>
  );
}

function ReportRow({ report }: { report: ReportFile }) {
  const nextAction = report.quality_issues[0]?.next_action ?? "可进入指标口径和科目明细复核。";
  return (
    <tr>
      <td className="period">{report.period_key ?? "待确认"}</td>
      <td>
        <div className="file-cell">
          <strong>{report.file_name}</strong>
          <span>
            {formatBytes(report.size_bytes)} · {report.suffix} · {shortHash(report.sha256)}
          </span>
        </div>
      </td>
      <td>
        <StatusPill label={report.status_label} status={report.status_label} />
      </td>
      <td>
        <div className="hit-stack">
          <span>利润表：{statusText(report.profit_sheet_status)}</span>
          <span>资产负债：{statusText(report.balance_sheet_status)}</span>
        </div>
      </td>
      <td>{sheetSummary(report)}</td>
      <td>
        <IssueList issues={report.quality_issues} />
      </td>
      <td className="next-action">{nextAction}</td>
    </tr>
  );
}

function IssueList({ issues }: { issues: DataQualityIssue[] }) {
  if (issues.length === 0) {
    return <span className="muted">无</span>;
  }
  return (
    <div className="issue-list">
      {issues.slice(0, 2).map((issue) => (
        <span className={`mini-issue ${issue.severity}`} key={issue.code}>
          {issueLabels[issue.code] ?? issue.code}
        </span>
      ))}
      {issues.length > 2 && <span className="muted">+{issues.length - 2}</span>}
    </div>
  );
}

function StatusPill({ label, status }: { label: string; status: string }) {
  const className = status === "正常" ? "pill good" : status === "读取失败" || status === "需处理" ? "pill bad" : "pill warn";
  return <span className={className}>{label}</span>;
}

function statusText(status: string) {
  if (status === "confirmed") return "已确认";
  if (status === "missing") return "缺失";
  if (status === "manual_review_required") return "需复核";
  return "候选";
}

function sheetSummary(report: ReportFile) {
  const profit = report.sheets.filter((sheet) => sheet.role === "profit").length;
  const balance = report.sheets.filter((sheet) => sheet.role === "balance_sheet").length;
  const oversized = report.sheets.filter((sheet) => sheet.is_oversized).length;
  return `${report.sheets.length} 张；利润 ${profit}，资产负债 ${balance}${oversized ? `，异常大表 ${oversized}` : ""}`;
}

function filterReports(reports: ReportFile[], filter: FilterKey) {
  return reports.filter((report) => {
    if (filter === "all") return true;
    if (filter === "complete") return report.is_complete;
    if (filter === "partial") return report.read_status === "ok" && !report.is_complete;
    return report.read_status === "parse_failed";
  });
}

function buildFilterCounts(reports: ReportFile[]): Record<FilterKey, number> {
  return {
    all: reports.length,
    complete: reports.filter((report) => report.is_complete).length,
    partial: reports.filter((report) => report.read_status === "ok" && !report.is_complete).length,
    failed: reports.filter((report) => report.read_status === "parse_failed").length,
  };
}

function makeMessageId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function buildInitialAiMessages(overview: DashboardOverviewResponse | null, data: ReportScanResponse | null): UiChatMessage[] {
  const aiContext = buildAiContextViewState(overview);
  const reportQuality = data
    ? `当前报表完整 ${data.summary.complete_files} 个，部分可用 ${data.summary.partial_files} 个，读取失败 ${data.summary.failed_files} 个。`
    : "报表读取状态待确认。";
  return [
    {
      id: makeMessageId("system"),
      role: "system",
      content: aiContext.isAvailable
        ? `我是昱辰精密经营智能驾驶舱的经营分析助手。已接入 ${aiContext.period} 经营上下文：统一指标层、风险信号、数据质量、报表月份台账和最近对话会一起参与诊断。${reportQuality} 你提问后我再回答。`
        : "我是昱辰精密经营智能驾驶舱的经营分析助手。等待经营指标上下文，当前只保留对话框架。",
    },
  ];
}

function createAiConversation(overview: DashboardOverviewResponse | null, data: ReportScanResponse | null): AiChatConversation {
  const messages = buildInitialAiMessages(overview, data);
  const now = new Date().toISOString();
  return {
    id: makeMessageId("conversation"),
    title: buildConversationTitle(messages, overview),
    createdAt: now,
    updatedAt: now,
    messages,
    input: "",
    initializedPeriod: null,
  };
}

function buildConversationTitle(messages: UiChatMessage[], overview: DashboardOverviewResponse | null) {
  const firstUser = messages.find((message) => message.role === "user")?.content.trim();
  if (firstUser) return compactText(firstUser, 22);
  return `${overview?.latest_period ?? "本轮"} 经营诊断`;
}

function buildConversationPreview(messages: UiChatMessage[], overview: DashboardOverviewResponse | null) {
  const latestVisible = [...messages].reverse().find((message) => message.role === "user" || message.role === "assistant");
  if (!latestVisible) {
    const aiContext = buildAiContextViewState(overview);
    return aiContext.isAvailable ? `已接入 ${aiContext.period} 经营上下文` : "经营上下文待确认";
  }
  return compactText(latestVisible.content.replace(/\s+/g, " "), 42);
}

function buildConversationMeta(conversation: AiChatConversation) {
  const userTurns = conversation.messages.filter((message) => message.role === "user").length;
  const updatedAt = new Date(conversation.updatedAt);
  const timeLabel = Number.isNaN(updatedAt.getTime())
    ? "刚刚"
    : updatedAt.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
  return `${userTurns} 轮 · ${timeLabel}`;
}

function compactText(text: string, maxLength: number) {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1)}…`;
}

function toApiMessages(messages: UiChatMessage[]): AiConversationMessage[] {
  return messages
    .filter((message) => message.role === "user" || message.role === "assistant")
    .slice(-8)
    .map((message) => ({
      role: message.role as "user" | "assistant",
      content: message.role === "assistant" ? splitAssistantReply(message.content).answer || message.content : message.content,
    }));
}

function diagnosisToMessage(diagnosis: AiDiagnosisResponse) {
  const parts = [diagnosis.raw_text || diagnosis.conclusion];
  if (!diagnosis.raw_text && diagnosis.evidence.length) {
    parts.push(`证据：${diagnosis.evidence.slice(0, 3).map((item) => `${item.label} ${item.value}`).join("；")}`);
  }
  if (!diagnosis.raw_text && diagnosis.actions.length) {
    parts.push(...diagnosis.actions.slice(0, 3).map((action, index) => `${index + 1}. ${action}`));
  }
  if (diagnosis.gaps.length) {
    parts.push(`数据缺口：${diagnosis.gaps.join("；")}`);
  }
  return parts.join("\n");
}

function splitAssistantReply(content: string): { answer: string; thoughts: string[] } {
  const lines = normalizeAssistantReply(content).split("\n");
  const firstContentIndex = lines.findIndex((line) => line.trim());
  if (firstContentIndex < 0) return { answer: content, thoughts: [] };
  const firstThinkingIndex = lines.findIndex((line, index) => index >= firstContentIndex && looksLikeLeakedThinking(line.trim()));
  const firstAnswerIndex = lines.findIndex((line, index) => index >= firstContentIndex && looksLikeAnswerStart(line.trim()));
  if (firstThinkingIndex < 0 || (firstAnswerIndex >= 0 && firstAnswerIndex < firstThinkingIndex)) {
    return { answer: content, thoughts: [] };
  }

  const answerStartIndex = findBestAnswerStart(lines, firstThinkingIndex + 1);
  if (answerStartIndex < 0) {
    return {
      answer: "",
      thoughts: compactThoughtLines(lines.slice(firstThinkingIndex)),
    };
  }
  return {
    answer: lines.slice(answerStartIndex).join("\n").trimStart(),
    thoughts: compactThoughtLines(lines.slice(firstThinkingIndex, answerStartIndex)),
  };
}

function normalizeAssistantReply(content: string) {
  return content
    .replace(/\r\n/g, "\n")
    .replace(/([。；;])\s*(结论[:：])/g, "$1\n$2")
    .replace(/([。；;])\s*(证据[:：])/g, "$1\n$2")
    .replace(/([。；;])\s*(动作[:：])/g, "$1\n$2")
    .replace(/([。；;])\s*(数据缺口[:：])/g, "$1\n$2");
}

function findBestAnswerStart(lines: string[], fromIndex: number) {
  const candidates = lines
    .map((line, index) => ({ index, line: line.trim() }))
    .filter((item) => item.index >= fromIndex && looksLikeAnswerStart(item.line));
  if (!candidates.length) return -1;
  const scored = candidates.map((candidate) => ({
    index: candidate.index,
    score: scoreAnswerBlock(lines.slice(candidate.index)),
  }));
  const structuredCandidates = scored.filter((candidate) => candidate.score >= 3);
  const pool = structuredCandidates.length ? structuredCandidates : scored;
  return pool.reduce((best, candidate) => {
    if (candidate.score > best.score) return candidate;
    if (candidate.score === best.score && candidate.index > best.index) return candidate;
    return best;
  }, pool[0]).index;
}

function scoreAnswerBlock(lines: string[]) {
  const sectionNames = new Set<string>();
  for (const line of lines.slice(0, 20)) {
    const match = line.trim().match(/^(结论|证据|动作|数据缺口)[:：]/);
    if (match) sectionNames.add(match[1]);
  }
  return sectionNames.size;
}

function looksLikeLeakedThinking(line: string) {
  return /^(用户问|用户要求|根据提供|查看\s*`?latest_metrics`?|查看\s*`?risk_signals`?|输出格式|先给结论|分析\s*JSON\s*数据|为什么|字数检查|合并精简|[-–]\s*latest_metrics|[-–]\s*revenue[:：]|[-–]\s*profit_total[:：]|[-–]\s*inventory[:：]|[-–]\s*cash[:：]|[-–]\s*debt_ratio[:：])/i.test(line);
}

function looksLikeAnswerStart(line: string) {
  return /^(结论|证据|动作|数据缺口|根据|以下是|核心趋势|核心判断)[:：\s]/.test(line) || /^\d+[.、]\s*\S+/.test(line);
}

function compactThoughtLines(lines: string[]) {
  return lines
    .map((line) => line.replace(/^[-–]\s*/, "").trim())
    .filter(Boolean)
    .slice(0, 8)
    .map((line) => compactText(line, 90));
}

function formatThinkingTrace(items: string[]) {
  return items
    .map((item) => item.replace(/^\d+[.、]\s*/, "").trim())
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .replace(/([。！？；])\s+/g, "$1")
    .trim();
}

function uniqueProcessItems(items: string[]) {
  const seen = new Set<string>();
  return items
    .map((item) => item.trim())
    .filter(Boolean)
    .filter((item) => {
      if (seen.has(item)) return false;
      seen.add(item);
      return true;
    });
}

function buildAssistantProcess(diagnosis: AiDiagnosisResponse) {
  const evidenceCount = diagnosis.evidence.length;
  const gapText = diagnosis.gaps.length ? `发现 ${diagnosis.gaps.length} 个需补充确认的缺口。` : "未发现关键数据缺口。";
  const modeText =
    diagnosis.mode === "external_model"
      ? `调用 ${diagnosis.model ?? "外部模型"} 结合经营上下文生成回答。`
      : "未配置模型或模型不可用时，使用本地经营规则兜底。";
  return [
    "读取最新月份、统一指标层、风险信号和最近会话上下文。",
    evidenceCount ? `选取 ${evidenceCount} 条指标证据支撑结论。` : "当前问题没有命中可引用证据，按已知经营摘要回答。",
    gapText,
    modeText,
  ];
}

function latestDiagnosisMessageId(messages: UiChatMessage[]) {
  return [...messages].reverse().find((message) => message.diagnosis)?.id;
}

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function evidenceText(evidence: FinancialPeriodMetric["evidence"][string] | undefined) {
  if (!evidence) return "待确认";
  if (evidence.formula) return evidence.formula;
  return `${evidence.sheet_name ?? "未知工作表"} 第 ${evidence.row_index ?? "?"} 行 ${evidence.value_column ?? ""} 列`;
}

function toSeries(key: keyof FinancialPeriodMetric, label: string, unit: string, metrics: FinancialPeriodMetric[]): TrendSeries {
  return {
    key: String(key),
    label,
    unit,
    points: metrics.slice(-12).map((metric) => {
      const value = metric[key];
      return {
        period_key: metric.period_key,
        value: typeof value === "number" ? displayNumber(value, unit) : null,
      };
    }),
  };
}

function displayNumber(value: number, unit: string) {
  if (unit === "万元") return Number((value / 10000).toFixed(2));
  if (unit === "%") return Number((value * 100).toFixed(2));
  return Number(value.toFixed(4));
}

function topStatementLabels(rows: StatementTableRow[], latestPeriod: string | null | undefined) {
  const targetRows = latestPeriod ? rows.filter((row) => row.period_key === latestPeriod) : rows;
  const totals = new Map<string, number>();
  targetRows.forEach((row) => {
    totals.set(row.item_label, (totals.get(row.item_label) ?? 0) + Math.abs(row.amount ?? 0));
  });
  return [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([label]) => label);
}

function buildStatementTrendOption(rows: StatementTableRow[], labels: string[]): EChartsOption {
  const periods = [...new Set(rows.map((row) => row.period_key))].sort();
  const series = labels.map((label) => {
    const amountByPeriod = new Map<string, number>();
    rows
      .filter((row) => row.item_label === label)
      .forEach((row) => {
        amountByPeriod.set(row.period_key, (amountByPeriod.get(row.period_key) ?? 0) + (row.amount ?? 0));
      });
    return {
      name: label,
      type: "line" as const,
      smooth: true,
      symbolSize: 5,
      data: periods.map((period) => toWan(amountByPeriod.get(period))),
    };
  });
  return {
    color: ["#23615a", "#a36517", "#6c7a89", "#b85d47", "#587f62", "#7c6fb0"],
    tooltip: { trigger: "axis", valueFormatter: (value) => `${Number(value || 0).toFixed(1)} 万` },
    legend: { top: 0, type: "scroll" },
    grid: { top: 48, right: 18, bottom: 32, left: 48 },
    xAxis: { type: "category", data: periods },
    yAxis: { type: "value", axisLabel: { formatter: "{value}万" } },
    series,
  };
}

function buildStatementHeatmapOption(rows: StatementTableRow[], years: number[]): EChartsOption {
  const months = Array.from({ length: 12 }, (_, index) => `${index + 1}月`);
  const amountMap = new Map<string, number>();
  rows.forEach((row) => {
    const key = `${row.year}-${row.month}`;
    amountMap.set(key, (amountMap.get(key) ?? 0) + Math.abs(row.amount ?? 0));
  });
  const values = years.flatMap((year, yearIndex) =>
    months.map((_, monthIndex) => {
      const value = toWan(amountMap.get(`${year}-${monthIndex + 1}`)) ?? 0;
      return [monthIndex, yearIndex, Number(value.toFixed(1))];
    })
  );
  const maxValue = Math.max(...values.map((item) => Number(item[2])), 1);
  return {
    tooltip: {
      position: "top",
      formatter: (params) => {
        const item = Array.isArray(params) ? params[0] : params;
        const value = Array.isArray((item as { value?: unknown }).value) ? ((item as { value: Array<number | string> }).value) : [0, 0, 0];
        return `${years[Number(value[1])]} ${months[Number(value[0])]}<br/>金额规模 ${Number(value[2]).toFixed(1)} 万`;
      },
    },
    grid: { top: 28, right: 18, bottom: 32, left: 52 },
    xAxis: { type: "category", data: months, splitArea: { show: true } },
    yAxis: { type: "category", data: years.map(String), splitArea: { show: true } },
    visualMap: {
      min: 0,
      max: maxValue,
      calculable: false,
      orient: "horizontal",
      left: "center",
      bottom: -4,
      inRange: { color: ["#edf4ef", "#9cc7b7", "#23615a"] },
    },
    series: [{ type: "heatmap", data: values, label: { show: false }, emphasis: { itemStyle: { shadowBlur: 8, shadowColor: "rgba(0,0,0,0.12)" } } }],
  };
}

function toWan(value: number | null | undefined) {
  return value === null || value === undefined ? null : value / 10000;
}

function toPercentNumber(value: number | null | undefined) {
  return value === null || value === undefined ? null : Number((value * 100).toFixed(2));
}

/** 绝对路径只留给悬停提示；界面展示收成末尾两段，避免摊开本机目录结构。 */
function displayPath(path: string) {
  const normalized = path.replace(/\\/g, "/").replace(/\/+$/, "");
  const parts = normalized.split("/").filter(Boolean);
  if (parts.length <= 2) return normalized || path;
  return `…/${parts.slice(-2).join("/")}`;
}

function formatMoney(value: number | null | undefined) {
  if (value === null || value === undefined) return "待确认";
  return `${(value / 10000).toFixed(1)} 万`;
}

/** 亿级金额继续写成“万”会挤成两行，KPI 位置只有一行的宽度。 */
function formatMoneyCompact(value: number | null | undefined) {
  if (value === null || value === undefined) return "待确认";
  if (Math.abs(value) >= 100_000_000) return `${(value / 100_000_000).toFixed(2)} 亿`;
  return formatMoney(value);
}

function formatYuan(value: number | null | undefined) {
  if (value === null || value === undefined) return "";
  return value.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function statementRowClass(label: string) {
  return /合计|总计|营业收入|营业成本|营业利润|利润总额|净利润|资产总计|负债合计|所有者权益/.test(label)
    ? "statement-strong-row"
    : "";
}

function formatPercent(value: number | null | undefined) {
  if (value === null || value === undefined) return "待确认";
  return `${(value * 100).toFixed(1)}%`;
}

function formatNumber(value: number | null | undefined) {
  if (value === null || value === undefined) return "待确认";
  return value.toFixed(2);
}

function formatTrendValue(value: number | null | undefined, unit: string) {
  if (value === null || value === undefined) return "待确认";
  if (unit === "%") return `${value.toFixed(1)}%`;
  if (unit === "万元") return `${value.toFixed(1)}万`;
  if (unit === "倍") return `${value.toFixed(2)}倍`;
  return value.toFixed(2);
}

function downloadTextFile(fileName: string, content: string, contentType: string) {
  const blob = new Blob([content], { type: contentType });
  downloadBlobFile(fileName, blob, contentType);
}

function downloadBlobFile(fileName: string, blob: Blob, contentType: string) {
  const downloadableBlob = blob.type ? blob : new Blob([blob], { type: contentType });
  const url = URL.createObjectURL(downloadableBlob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function actionSourceLabel(source: string) {
  if (source === "risk") return "风险信号";
  if (source === "insight") return "经营洞察";
  if (source === "data_quality") return "数据质量";
  if (source === "manual") return "人工创建";
  return source;
}

function systemHealthLabel(status: string) {
  if (status === "ok") return "正常";
  if (status === "warn") return "需关注";
  if (status === "degraded") return "部分降级";
  if (status === "error") return "异常";
  return status;
}

function shortHash(hash: string) {
  return hash.slice(0, 8);
}
