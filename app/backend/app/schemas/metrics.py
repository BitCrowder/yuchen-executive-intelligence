from pydantic import BaseModel, Field


class MetricEvidence(BaseModel):
    metric_key: str
    status: str
    file_name: str
    sheet_name: str | None = None
    row_index: int | None = None
    source_label: str | None = None
    value_column: str | None = None
    formula: str | None = None


class MetricQualityIssue(BaseModel):
    code: str
    severity: str
    message: str
    next_action: str
    metric_keys: list[str] = Field(default_factory=list)


class MetricCatalogItem(BaseModel):
    key: str
    label: str
    category: str
    unit: str
    source: str
    required: bool = False
    formula: str | None = None
    business_meaning: str | None = None
    watch_rule: str | None = None
    ai_question: str | None = None


class FinancialPeriodMetric(BaseModel):
    file_name: str
    period_key: str
    year: int
    month: int
    is_complete: bool
    metric_status: str = "partial"
    confirmed_metric_count: int = 0
    required_metric_count: int = 0
    missing_required_metrics: list[str] = Field(default_factory=list)
    metric_confidence: float = 0
    data_quality: list[str] = Field(default_factory=list)
    metric_quality_issues: list[MetricQualityIssue] = Field(default_factory=list)
    evidence: dict[str, MetricEvidence] = Field(default_factory=dict)
    revenue: float | None = None
    revenue_ytd: float | None = None
    cost: float | None = None
    cost_ytd: float | None = None
    selling_expense: float | None = None
    admin_expense: float | None = None
    rd_expense: float | None = None
    finance_expense: float | None = None
    operating_profit: float | None = None
    profit_total: float | None = None
    profit_total_ytd: float | None = None
    net_profit: float | None = None
    cash: float | None = None
    accounts_receivable: float | None = None
    inventory: float | None = None
    current_assets: float | None = None
    total_assets: float | None = None
    short_term_debt: float | None = None
    accounts_payable: float | None = None
    current_liabilities: float | None = None
    total_liabilities: float | None = None
    equity: float | None = None
    gross_profit: float | None = None
    gross_margin: float | None = None
    profit_margin: float | None = None
    selling_expense_ratio: float | None = None
    admin_expense_ratio: float | None = None
    rd_expense_ratio: float | None = None
    finance_expense_ratio: float | None = None
    total_expense_ratio: float | None = None
    current_ratio: float | None = None
    debt_ratio: float | None = None
    equity_ratio: float | None = None
    inventory_to_assets: float | None = None
    cash_to_current_liabilities: float | None = None
    asset_turnover: float | None = None
    equity_multiplier: float | None = None
    roe: float | None = None


class KpiCard(BaseModel):
    key: str
    label: str
    value: float | None
    unit: str
    display_value: str
    helper: str
    status: str = "neutral"
    change_label: str | None = None


class TrendPoint(BaseModel):
    period_key: str
    value: float | None


class TrendSeries(BaseModel):
    key: str
    label: str
    unit: str
    points: list[TrendPoint]


class RiskSignal(BaseModel):
    key: str
    level: str
    title: str
    detail: str
    evidence: str
    action: str


class DashboardOverviewResponse(BaseModel):
    latest_period: str | None
    latest_metric: FinancialPeriodMetric | None
    period_metrics: list[FinancialPeriodMetric]
    report_periods: list[str] = Field(default_factory=list)
    expected_report_periods: list[str] = Field(default_factory=list)
    missing_report_periods: list[str] = Field(default_factory=list)
    complete_report_periods: list[str] = Field(default_factory=list)
    partial_report_periods: list[str] = Field(default_factory=list)
    report_coverage_note: str | None = None
    kpis: list[KpiCard]
    trends: list[TrendSeries]
    risk_signals: list[RiskSignal]
    management_summary: list[str]
    data_quality_summary: str


class MetricLayerSummary(BaseModel):
    total_periods: int
    complete_periods: int
    partial_periods: int
    failed_periods: int
    latest_period: str | None
    required_metric_count: int
    catalog_count: int


class MetricLayerResponse(BaseModel):
    summary: MetricLayerSummary
    catalog: list[MetricCatalogItem]
    periods: list[FinancialPeriodMetric]


class MetricSnapshotSummary(BaseModel):
    id: int
    latest_period: str | None
    total_periods: int
    complete_periods: int
    partial_periods: int
    failed_periods: int
    generated_at: str
