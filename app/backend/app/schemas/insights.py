from pydantic import BaseModel, Field


class MetricSnapshotMeta(BaseModel):
    source: str
    period_key: str | None
    metric_count: int
    confirmed_metric_count: int
    metric_confidence: float
    data_quality_flags: list[str] = Field(default_factory=list)
    generated_at: str


class HealthScore(BaseModel):
    score: int
    level: str
    summary: str
    drivers: list[str] = Field(default_factory=list)


class BusinessInsight(BaseModel):
    key: str
    level: str
    title: str
    conclusion: str
    evidence: str
    action: str
    metric_keys: list[str] = Field(default_factory=list)


class MonthlyManagementReport(BaseModel):
    title: str
    executive_summary: list[str] = Field(default_factory=list)
    key_changes: list[str] = Field(default_factory=list)
    risk_explanations: list[str] = Field(default_factory=list)
    management_actions: list[str] = Field(default_factory=list)
    data_quality_note: str


class BusinessInsightResponse(BaseModel):
    period_key: str | None
    snapshot: MetricSnapshotMeta
    health: HealthScore
    top_insights: list[BusinessInsight] = Field(default_factory=list)
    monthly_report: MonthlyManagementReport


class BusinessInsightSnapshotSummary(BaseModel):
    period_key: str
    generated_at: str
    health_score: int
    health_level: str
    top_insight_count: int
