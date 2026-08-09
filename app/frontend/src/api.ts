const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:8000/api";

let authToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export type EvidenceStatus = "confirmed" | "candidate" | "missing" | "manual_review_required";
export type ReadStatus = "ok" | "parse_failed" | "ignored";

export interface DataQualityIssue {
  code: string;
  severity: string;
  message: string;
  next_action: string;
}

export interface SheetInfo {
  name: string;
  rows: number;
  cols: number;
  role: string;
  role_status: EvidenceStatus;
  evidence: string[];
  is_oversized: boolean;
}

export interface ReportFile {
  file_name: string;
  relative_path: string;
  absolute_path: string;
  suffix: string;
  size_bytes: number;
  modified_at: string;
  sha256: string;
  year: number | null;
  month: number | null;
  period_key: string | null;
  period_status: EvidenceStatus;
  read_status: ReadStatus;
  status_label: string;
  profit_sheet_status: EvidenceStatus;
  balance_sheet_status: EvidenceStatus;
  sheets: SheetInfo[];
  quality_issues: DataQualityIssue[];
  issue_count: number;
  is_complete: boolean;
  error: string | null;
}

export interface ReportScanSummary {
  reports_dir: string;
  data_source_status: string;
  data_source_message: string;
  discovered_files: number;
  ignored_files: number;
  ignored_by_reason: Record<string, number>;
  total_files: number;
  ok_files: number;
  failed_files: number;
  complete_files: number;
  partial_files: number;
  missing_period_files: number;
  duplicate_periods: string[];
  periods: string[];
  first_period: string | null;
  latest_period: string | null;
  issue_counts: Record<string, number>;
  scanned_at: string;
}

export interface ReportScanResponse {
  summary: ReportScanSummary;
  reports: ReportFile[];
}

export interface ReportDataSourceDiagnostics {
  reports_dir: string;
  data_source_status: string;
  data_source_message: string;
  supported_suffixes: string[];
  included_files: number;
  ignored_files: number;
  ignored_by_reason: Record<string, number>;
  scan_rules: string[];
  latest_period: string | null;
  scanned_at: string;
}

export interface ReportUploadRecord {
  id: number;
  period_key: string | null;
  file_name: string;
  stored_path: string;
  sha256: string;
  review_status: string;
  read_status: string;
  is_complete: boolean;
  issue_count: number;
  uploaded_by: string;
  uploaded_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
}

export interface FinancialPeriodMetric {
  file_name: string;
  period_key: string;
  year: number;
  month: number;
  is_complete: boolean;
  metric_status: string;
  confirmed_metric_count: number;
  required_metric_count: number;
  missing_required_metrics: string[];
  metric_confidence: number;
  data_quality: string[];
  metric_quality_issues: MetricQualityIssue[];
  evidence: Record<string, MetricEvidence>;
  revenue: number | null;
  revenue_ytd: number | null;
  cost: number | null;
  cost_ytd: number | null;
  selling_expense: number | null;
  admin_expense: number | null;
  rd_expense: number | null;
  finance_expense: number | null;
  operating_profit: number | null;
  profit_total: number | null;
  profit_total_ytd: number | null;
  net_profit: number | null;
  cash: number | null;
  accounts_receivable: number | null;
  inventory: number | null;
  current_assets: number | null;
  total_assets: number | null;
  short_term_debt: number | null;
  accounts_payable: number | null;
  current_liabilities: number | null;
  total_liabilities: number | null;
  equity: number | null;
  gross_profit: number | null;
  gross_margin: number | null;
  profit_margin: number | null;
  selling_expense_ratio: number | null;
  admin_expense_ratio: number | null;
  rd_expense_ratio: number | null;
  finance_expense_ratio: number | null;
  total_expense_ratio: number | null;
  current_ratio: number | null;
  debt_ratio: number | null;
  equity_ratio: number | null;
  inventory_to_assets: number | null;
  cash_to_current_liabilities: number | null;
  asset_turnover: number | null;
  equity_multiplier: number | null;
  roe: number | null;
}

export interface MetricEvidence {
  metric_key: string;
  status: string;
  file_name: string;
  sheet_name: string | null;
  row_index: number | null;
  source_label: string | null;
  value_column: string | null;
  formula: string | null;
}

export interface MetricQualityIssue {
  code: string;
  severity: string;
  message: string;
  next_action: string;
  metric_keys: string[];
}

export interface MetricCatalogItem {
  key: string;
  label: string;
  category: string;
  unit: string;
  source: string;
  required: boolean;
  formula: string | null;
  business_meaning: string | null;
  watch_rule: string | null;
  ai_question: string | null;
}

export interface MetricLayerSummary {
  total_periods: number;
  complete_periods: number;
  partial_periods: number;
  failed_periods: number;
  latest_period: string | null;
  required_metric_count: number;
  catalog_count: number;
}

export interface MetricLayerResponse {
  summary: MetricLayerSummary;
  catalog: MetricCatalogItem[];
  periods: FinancialPeriodMetric[];
}

export interface MetricSnapshotSummary {
  id: number;
  latest_period: string | null;
  total_periods: number;
  complete_periods: number;
  partial_periods: number;
  failed_periods: number;
  generated_at: string;
}

export interface MetricSnapshotMeta {
  source: string;
  period_key: string | null;
  metric_count: number;
  confirmed_metric_count: number;
  metric_confidence: number;
  data_quality_flags: string[];
  generated_at: string;
}

export interface HealthScore {
  score: number;
  level: string;
  summary: string;
  drivers: string[];
}

export interface BusinessInsight {
  key: string;
  level: string;
  title: string;
  conclusion: string;
  evidence: string;
  action: string;
  metric_keys: string[];
}

export interface MonthlyManagementReport {
  title: string;
  executive_summary: string[];
  key_changes: string[];
  risk_explanations: string[];
  management_actions: string[];
  data_quality_note: string;
}

export interface BusinessInsightResponse {
  period_key: string | null;
  snapshot: MetricSnapshotMeta;
  health: HealthScore;
  top_insights: BusinessInsight[];
  monthly_report: MonthlyManagementReport;
}

export interface StatementTableColumn {
  key: string;
  label: string;
  value_type: string;
}

export interface StatementTableRow {
  id: string;
  period_key: string;
  year: number;
  month: number;
  file_name: string;
  sheet_name: string;
  statement_type: "profit" | "balance_sheet";
  statement_label: string;
  side: string | null;
  row_index: number;
  item_label: string;
  amount: number | null;
  ytd_amount: number | null;
  opening_amount: number | null;
  prior_amount: number | null;
  source_ref: string;
}

export interface StatementTableSummary {
  entity_name: string | null;
  total_rows: number;
  total_periods: number;
  years: number[];
  periods: string[];
  latest_period: string | null;
  profit_rows: number;
  balance_rows: number;
  scanned_at: string;
  notes: string[];
}

export interface StatementTableLensResponse {
  summary: StatementTableSummary;
  columns: StatementTableColumn[];
  rows: StatementTableRow[];
}

export interface KpiCard {
  key: string;
  label: string;
  value: number | null;
  unit: string;
  display_value: string;
  helper: string;
  status: string;
  change_label: string | null;
}

export interface TrendPoint {
  period_key: string;
  value: number | null;
}

export interface TrendSeries {
  key: string;
  label: string;
  unit: string;
  points: TrendPoint[];
}

export interface RiskSignal {
  key: string;
  level: string;
  title: string;
  detail: string;
  evidence: string;
  action: string;
}

export interface DashboardOverviewResponse {
  latest_period: string | null;
  latest_metric: FinancialPeriodMetric | null;
  period_metrics: FinancialPeriodMetric[];
  report_periods?: string[];
  expected_report_periods?: string[];
  missing_report_periods?: string[];
  complete_report_periods?: string[];
  partial_report_periods?: string[];
  report_coverage_note: string | null;
  kpis: KpiCard[];
  trends: TrendSeries[];
  risk_signals: RiskSignal[];
  management_summary: string[];
  data_quality_summary: string;
}

export interface AiEvidenceItem {
  label: string;
  value: string;
  source: string;
}

export interface AiConversationMessage {
  role: "user" | "assistant";
  content: string;
}

export interface AiDiagnosisResponse {
  mode: string;
  provider: string;
  model: string | null;
  period_key: string | null;
  confidence: number;
  conclusion: string;
  evidence: AiEvidenceItem[];
  actions: string[];
  gaps: string[];
  raw_text: string | null;
}

export type AiDiagnosisStreamEvent =
  | { type: "status"; stage: string; label: string }
  | { type: "delta"; text: string }
  | { type: "final"; diagnosis: AiDiagnosisResponse }
  | { type: "error"; message: string };

export type AiWireApi = "chat_completions" | "responses";

export interface AiProviderPreset {
  provider: string;
  label: string;
  base_url: string;
  wire_api: AiWireApi;
  recommended_models: string[];
  api_key_hint: string;
  docs_url: string | null;
}

/**
 * BYOK credentials. This object lives only in this module's memory for the
 * lifetime of the page. It is never written to localStorage, sessionStorage,
 * cookies or the URL, so a refresh always clears it.
 */
export interface AiRuntimeConfig {
  provider: string;
  model: string;
  api_key: string;
  base_url?: string | null;
  wire_api: AiWireApi;
  timeout_seconds: number;
}

/** The parts of the config that are safe to render, log or keep in React state. */
export interface AiRuntimeConfigSummary {
  provider: string;
  model: string;
  base_url: string | null;
  wire_api: AiWireApi;
  timeout_seconds: number;
  api_key_tail: string;
}

let aiRuntimeConfig: AiRuntimeConfig | null = null;
const aiRuntimeConfigListeners = new Set<(summary: AiRuntimeConfigSummary | null) => void>();

function summarizeAiRuntimeConfig(config: AiRuntimeConfig | null): AiRuntimeConfigSummary | null {
  if (!config) return null;
  return {
    provider: config.provider,
    model: config.model,
    base_url: config.base_url ?? null,
    wire_api: config.wire_api,
    timeout_seconds: config.timeout_seconds,
    api_key_tail: config.api_key.slice(-4),
  };
}

export function setAiRuntimeConfig(config: AiRuntimeConfig | null) {
  aiRuntimeConfig = config;
  const summary = summarizeAiRuntimeConfig(config);
  aiRuntimeConfigListeners.forEach((listener) => listener(summary));
}

export function getAiRuntimeConfigSummary(): AiRuntimeConfigSummary | null {
  return summarizeAiRuntimeConfig(aiRuntimeConfig);
}

export function subscribeAiRuntimeConfig(listener: (summary: AiRuntimeConfigSummary | null) => void): () => void {
  aiRuntimeConfigListeners.add(listener);
  return () => {
    aiRuntimeConfigListeners.delete(listener);
  };
}

function withAiConfig(payload: Record<string, unknown>): Record<string, unknown> {
  if (!aiRuntimeConfig) return payload;
  return { ...payload, ai_config: aiRuntimeConfig };
}

export function fetchAiProviders(): Promise<AiProviderPreset[]> {
  return request<AiProviderPreset[]>("/ai/providers");
}

export interface AiConnectionTestResult {
  ok: boolean;
  message: string;
  provider: string;
  model: string;
  latency_ms: number;
}

export function testAiConnection(config: AiRuntimeConfig): Promise<AiConnectionTestResult> {
  return request<AiConnectionTestResult>("/ai/connection-test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ai_config: config }),
  });
}

export interface LoginResponse {
  token: string;
  user: {
    id: string;
    name: string;
    role: string;
    role_label: string;
  };
}

export interface PermissionSummary {
  role: string;
  can_manage_settings: boolean;
  can_rescan_reports: boolean;
  can_export_reports: boolean;
  can_use_ai: boolean;
  data_scope: string;
}

export interface ManagementSettings {
  targets: {
    annual_revenue_target: number;
    annual_profit_target: number;
    gross_margin_target: number;
    expense_ratio_target: number;
  };
  safety: {
    cash_floor: number;
    inventory_ceiling: number;
    debt_ratio_ceiling: number;
    current_ratio_floor: number;
  };
  updated_by: string | null;
  updated_at: string | null;
}

export interface ManagementReportExportResponse {
  audit_id: number;
  file_name: string;
  content_type: string;
  content: string;
  generated_at: string;
}

export type ManagementReportFileFormat = "pdf" | "excel";

export interface ManagementReportFileDownload {
  file_name: string;
  content_type: string;
  blob: Blob;
}

export interface ExportAuditEntry {
  id: number;
  user_id: string;
  role: string;
  export_type: string;
  period_key: string | null;
  file_name: string;
  created_at: string;
}

export interface AuditEvent {
  event_type: string;
  actor: string;
  role: string;
  target: string;
  period_key: string | null;
  status: string;
  created_at: string;
}

export interface ActionItem {
  id: string;
  period_key: string | null;
  priority: "P0" | "P1" | "P2";
  title: string;
  source: "risk" | "insight" | "data_quality" | "manual";
  owner_suggestion: string;
  due_label: string;
  evidence: string;
  next_action: string;
  status: string;
  owner: string | null;
  due_date: string | null;
  review_note: string | null;
  updated_at: string | null;
}

export interface ActionItemUpdate {
  status?: string;
  owner?: string;
  due_date?: string;
  review_note?: string;
}

export interface ActionItemCreate {
  title: string;
  period_key?: string | null;
  priority?: "P0" | "P1" | "P2";
  owner?: string | null;
  due_date?: string | null;
  evidence: string;
  next_action: string;
}

export interface ActionCenterResponse {
  period_key: string | null;
  summary: {
    total: number;
    p0_count: number;
    p1_count: number;
    p2_count: number;
    generated_at: string;
  };
  items: ActionItem[];
}

export interface SystemHealthCheck {
  status: string;
  label: string;
  detail: string;
}

export interface SystemHealthResponse {
  status: string;
  version: string;
  environment: string;
  generated_at: string;
  checks: Record<string, SystemHealthCheck>;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (authToken) headers.set("Authorization", `Bearer ${authToken}`);
  const response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  if (!response.ok) {
    let message = `接口请求失败：${response.status}`;
    try {
      const payload = (await response.json()) as { detail?: string | Array<{ msg?: string }> };
      if (typeof payload.detail === "string") message = payload.detail;
      if (Array.isArray(payload.detail)) message = payload.detail.map((item) => item.msg).filter(Boolean).join("；") || message;
    } catch {
      // Keep the generic status message when the server does not return JSON.
    }
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

export function login(username: string, password: string): Promise<LoginResponse> {
  return request<LoginResponse>("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
}

export function fetchReports(signal?: AbortSignal): Promise<ReportScanResponse> {
  return request<ReportScanResponse>("/data-sources/reports", { signal });
}

export function fetchReportSourceDiagnostics(): Promise<ReportDataSourceDiagnostics> {
  return request<ReportDataSourceDiagnostics>("/data-sources/reports/diagnostics");
}

export function fetchDashboardOverview(signal?: AbortSignal): Promise<DashboardOverviewResponse> {
  return request<DashboardOverviewResponse>("/dashboard/overview", { signal }).then(normalizeDashboardOverview);
}

export function fetchMetricLayer(signal?: AbortSignal): Promise<MetricLayerResponse> {
  return request<MetricLayerResponse>("/metrics/periods", { signal });
}

export function refreshMetricSnapshot(signal?: AbortSignal): Promise<MetricSnapshotSummary> {
  return request<MetricSnapshotSummary>("/metrics/snapshots/refresh", { method: "POST", signal });
}

export function fetchMetricSnapshots(signal?: AbortSignal): Promise<MetricSnapshotSummary[]> {
  return request<MetricSnapshotSummary[]>("/metrics/snapshots", { signal });
}

export function fetchLatestMetricSnapshot(signal?: AbortSignal): Promise<MetricLayerResponse> {
  return request<MetricLayerResponse>("/metrics/snapshots/latest", { signal });
}

export function fetchBusinessInsights(): Promise<BusinessInsightResponse> {
  return request<BusinessInsightResponse>("/insights/business");
}

export function fetchActionCenter(signal?: AbortSignal): Promise<ActionCenterResponse> {
  return request<ActionCenterResponse>("/actions/center", { signal });
}

export function updateActionItem(actionId: string, payload: ActionItemUpdate, signal?: AbortSignal): Promise<ActionItem> {
  return request<ActionItem>(`/actions/items/${encodeURIComponent(actionId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
}

export function createActionItem(payload: ActionItemCreate, signal?: AbortSignal): Promise<ActionItem> {
  return request<ActionItem>("/actions/items", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
}

export function fetchSystemHealth(): Promise<SystemHealthResponse> {
  return request<SystemHealthResponse>("/system/health");
}

export function fetchStatementTableLens(signal?: AbortSignal): Promise<StatementTableLensResponse> {
  return request<StatementTableLensResponse>("/statement-tables/lens", { signal });
}

export function rescanReports(signal?: AbortSignal): Promise<ReportScanResponse> {
  return request<ReportScanResponse>("/reports/rescan", { method: "POST", signal });
}

export function fetchReportUploads(signal?: AbortSignal): Promise<ReportUploadRecord[]> {
  return request<ReportUploadRecord[]>("/report-uploads", { signal });
}

export function registerReportUpload(sourcePath: string, signal?: AbortSignal): Promise<ReportUploadRecord> {
  return request<ReportUploadRecord>("/report-uploads/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ source_path: sourcePath }),
    signal,
  });
}

export function uploadReportFile(file: File, signal?: AbortSignal): Promise<ReportUploadRecord> {
  const formData = new FormData();
  formData.append("file", file);
  return request<ReportUploadRecord>("/report-uploads/upload", {
    method: "POST",
    body: formData,
    signal,
  });
}

export function activateReportUpload(uploadId: number, signal?: AbortSignal): Promise<ReportUploadRecord> {
  return request<ReportUploadRecord>(`/report-uploads/${uploadId}/activate`, { method: "POST", signal });
}

export function fetchManagementSettings(): Promise<ManagementSettings> {
  return request<ManagementSettings>("/settings/management");
}

export function updateManagementSettings(settings: ManagementSettings): Promise<ManagementSettings> {
  return request<ManagementSettings>("/settings/management", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(settings),
  });
}

export function exportManagementReport(periodKey?: string | null, signal?: AbortSignal): Promise<ManagementReportExportResponse> {
  return request<ManagementReportExportResponse>("/exports/management-report", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ period_key: periodKey, format: "markdown" }),
    signal,
  });
}

export async function exportManagementReportFile(periodKey: string | null | undefined, format: ManagementReportFileFormat, signal?: AbortSignal): Promise<ManagementReportFileDownload> {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (authToken) headers.set("Authorization", `Bearer ${authToken}`);
  const response = await fetch(`${API_BASE_URL}/exports/management-report/file`, {
    method: "POST",
    headers,
    body: JSON.stringify({ period_key: periodKey, format }),
    signal,
  });
  if (!response.ok) {
    let message = `接口请求失败：${response.status}`;
    try {
      const payload = (await response.json()) as { detail?: string };
      if (payload.detail) message = payload.detail;
    } catch {
      // Keep the generic status message when the server does not return JSON.
    }
    throw new Error(message);
  }
  const contentType = response.headers.get("content-type") ?? "application/octet-stream";
  const disposition = response.headers.get("content-disposition") ?? "";
  return {
    file_name: parseDownloadFileName(disposition) ?? `经营诊断报告.${format === "excel" ? "xlsx" : "pdf"}`,
    content_type: contentType,
    blob: await response.blob(),
  };
}

export function fetchExportAudit(signal?: AbortSignal): Promise<ExportAuditEntry[]> {
  return request<ExportAuditEntry[]>("/exports/audit", { signal });
}

export function fetchAuditEvents(signal?: AbortSignal): Promise<AuditEvent[]> {
  return request<AuditEvent[]>("/audit/events", { signal });
}

export function fetchAiDiagnosis(question?: string, periodKey?: string | null, messages: AiConversationMessage[] = [], signal?: AbortSignal): Promise<AiDiagnosisResponse> {
  return request<AiDiagnosisResponse>("/ai/diagnosis", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(withAiConfig({ question, period_key: periodKey, messages })),
    signal,
  });
}

export async function streamAiDiagnosis(
  question: string | undefined,
  periodKey: string | null | undefined,
  messages: AiConversationMessage[] = [],
  onEvent: (event: AiDiagnosisStreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const headers = new Headers({ "Content-Type": "application/json", Accept: "text/event-stream" });
  if (authToken) headers.set("Authorization", `Bearer ${authToken}`);
  const response = await fetch(`${API_BASE_URL}/ai/diagnosis/stream`, {
    method: "POST",
    headers,
    body: JSON.stringify(withAiConfig({ question, period_key: periodKey, messages })),
    signal,
  });
  if (!response.ok) {
    let message = `AI 流式接口请求失败：${response.status}`;
    try {
      const payload = (await response.json()) as { detail?: string };
      if (payload.detail) message = payload.detail;
    } catch {
      // Keep the generic status message when the server does not return JSON.
    }
    throw new Error(message);
  }
  if (!response.body) throw new Error("当前浏览器不支持流式读取。");

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split("\n\n");
    buffer = events.pop() ?? "";
    for (const rawEvent of events) {
      const parsed = parseSseEvent(rawEvent);
      if (parsed) onEvent(parsed);
    }
  }
  buffer += decoder.decode();
  const parsed = parseSseEvent(buffer);
  if (parsed) onEvent(parsed);
}

function parseSseEvent(rawEvent: string): AiDiagnosisStreamEvent | null {
  const data = rawEvent
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n");
  if (!data) return null;
  try {
    return JSON.parse(data) as AiDiagnosisStreamEvent;
  } catch {
    return { type: "error", message: "AI 流式事件解析失败。" };
  }
}

function normalizeDashboardOverview(overview: DashboardOverviewResponse): DashboardOverviewResponse {
  return {
    ...overview,
    period_metrics: overview.period_metrics ?? [],
    report_periods: overview.report_periods ?? [],
    expected_report_periods: overview.expected_report_periods ?? [],
    missing_report_periods: overview.missing_report_periods ?? [],
    complete_report_periods: overview.complete_report_periods ?? [],
    partial_report_periods: overview.partial_report_periods ?? [],
    kpis: overview.kpis ?? [],
    trends: overview.trends ?? [],
    risk_signals: overview.risk_signals ?? [],
    management_summary: overview.management_summary ?? [],
    data_quality_summary: overview.data_quality_summary ?? "数据质量摘要暂未返回。",
  };
}

function parseDownloadFileName(contentDisposition: string): string | null {
  const encodedMatch = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (encodedMatch?.[1]) return decodeURIComponent(encodedMatch[1]);
  const plainMatch = contentDisposition.match(/filename="?([^";]+)"?/i);
  return plainMatch?.[1] ?? null;
}
