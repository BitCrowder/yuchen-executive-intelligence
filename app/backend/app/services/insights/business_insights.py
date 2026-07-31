from __future__ import annotations

from datetime import datetime, timezone

from app.core.config import settings
from app.schemas.insights import (
    BusinessInsight,
    BusinessInsightResponse,
    HealthScore,
    MetricSnapshotMeta,
    MonthlyManagementReport,
)
from app.schemas.metrics import DashboardOverviewResponse, FinancialPeriodMetric
from app.services.insights.snapshots import BusinessInsightSnapshotStore


class BusinessInsightService:
    def __init__(
        self,
        snapshot_store: BusinessInsightSnapshotStore | None = None,
        persist_snapshots: bool = True,
    ) -> None:
        self.snapshot_store = snapshot_store
        self.persist_snapshots = persist_snapshots

    def build(self, overview: DashboardOverviewResponse) -> BusinessInsightResponse:
        metric = overview.latest_metric
        insights = self._insights(overview, metric)
        response = BusinessInsightResponse(
            period_key=metric.period_key if metric else overview.latest_period,
            snapshot=self._snapshot(overview, metric),
            health=self._health(metric, insights),
            top_insights=insights[:3],
            monthly_report=self._monthly_report(overview, metric, insights),
        )
        if self.persist_snapshots:
            self._snapshot_store().save(response)
        return response

    def _snapshot_store(self) -> BusinessInsightSnapshotStore:
        if self.snapshot_store is None:
            self.snapshot_store = BusinessInsightSnapshotStore(settings.db_path)
        return self.snapshot_store

    def _snapshot(self, overview: DashboardOverviewResponse, metric: FinancialPeriodMetric | None) -> MetricSnapshotMeta:
        return MetricSnapshotMeta(
            source="excel_metric_layer",
            period_key=metric.period_key if metric else overview.latest_period,
            metric_count=len(metric.evidence) if metric else 0,
            confirmed_metric_count=metric.confirmed_metric_count if metric else 0,
            metric_confidence=metric.metric_confidence if metric else 0,
            data_quality_flags=metric.data_quality if metric else [],
            generated_at=datetime.now(timezone.utc).isoformat(),
        )

    def _health(self, metric: FinancialPeriodMetric | None, insights: list[BusinessInsight]) -> HealthScore:
        if metric is None:
            return HealthScore(
                score=0,
                level="unknown",
                summary="还没有可用于经营判断的指标快照。",
                drivers=["缺少最新经营指标"],
            )

        score = 100
        drivers: list[str] = []
        if metric.metric_confidence < 1:
            penalty = round((1 - metric.metric_confidence) * 25)
            score -= penalty
            drivers.append(f"数据置信度 {metric.metric_confidence:.0%}，扣 {penalty} 分")
        if metric.gross_margin is not None and metric.gross_margin < 0.26:
            score -= 15
            drivers.append("毛利率低于 26% 警戒线")
        if metric.debt_ratio is not None and metric.debt_ratio > 0.55:
            score -= 15
            drivers.append("负债率高于 55% 警戒线")
        if metric.current_ratio is not None and metric.current_ratio < 1.5:
            score -= 10
            drivers.append("流动比率低于 1.5")
        if metric.profit_total is not None and metric.profit_total < 0:
            score -= 20
            drivers.append("本月利润为负")
        if any(item.key == "inventory_pressure" for item in insights):
            score -= 8
            drivers.append("库存继续占用现金")

        score = max(0, min(100, score))
        if score >= 85:
            level = "healthy"
            summary = "经营状态整体健康，重点保持毛利、现金和库存节奏。"
        elif score >= 70:
            level = "watch"
            summary = "经营状态可控，但已有风险需要管理层盯住。"
        elif score >= 55:
            level = "warning"
            summary = "经营压力明显，需要优先处理利润、现金或负债问题。"
        else:
            level = "critical"
            summary = "经营风险偏高，建议先做专项复盘再进入经营会结论。"
        return HealthScore(score=score, level=level, summary=summary, drivers=drivers or ["核心指标暂无明显扣分项"])

    def _insights(self, overview: DashboardOverviewResponse, metric: FinancialPeriodMetric | None) -> list[BusinessInsight]:
        if metric is None:
            return [
                BusinessInsight(
                    key="missing_metric_snapshot",
                    level="critical",
                    title="缺少指标快照",
                    conclusion="当前没有可用于经营判断的最新指标。",
                    evidence=overview.data_quality_summary,
                    action="先检查报表目录、读取状态和指标解析结果。",
                    metric_keys=[],
                )
            ]

        previous = self._previous_metric(overview, metric)
        insights: list[BusinessInsight] = []
        if metric.cash is not None:
            cash_pressure_parts = []
            if previous and metric.cash is not None and previous.cash is not None:
                cash_change = self._safe_div(metric.cash - previous.cash, previous.cash)
                cash_pressure_parts.append(f"现金较上期变化 {self._percent(cash_change)}")
            if metric.inventory is not None:
                cash_pressure_parts.append(f"库存占用 {self._money(metric.inventory)}")
            if metric.accounts_receivable is not None:
                cash_pressure_parts.append(f"应收账款 {self._money(metric.accounts_receivable)}")
            insights.append(
                BusinessInsight(
                    key="cashflow_forecast",
                    level="warning" if metric.cash_to_current_liabilities is not None and metric.cash_to_current_liabilities < 0.5 else "info",
                    title="现金流间接预测",
                    conclusion="基于现金、库存、应收、应付和短债做间接预测，当前要重点防止库存和应收继续占用现金。",
                    evidence="；".join(cash_pressure_parts) or "现金余额、库存、应收和流动负债来自统一指标层。",
                    action="按间接预测口径复核未来 30 天回款、付款、库存采购和短债到期，不把该预测当作标准现金流量表。",
                    metric_keys=["cash", "inventory", "accounts_receivable", "accounts_payable", "short_term_debt"],
                )
            )
        if metric.roe is not None or metric.profit_margin is not None or metric.asset_turnover is not None or metric.equity_multiplier is not None:
            insights.append(
                BusinessInsight(
                    key="dupont_roe",
                    level="info",
                    title="杜邦 ROE 拆解",
                    conclusion=(
                        f"杜邦拆解显示：净利率 {self._percent(metric.profit_margin)}，"
                        f"资产周转率 {self._number(metric.asset_turnover)}，权益乘数 {self._number(metric.equity_multiplier)}。"
                    ),
                    evidence="杜邦口径：ROE 受净利率、资产周转率和权益乘数共同影响。",
                    action="经营会同时复核利润率、资产效率和负债杠杆，不要只用收入增长解释 ROE。",
                    metric_keys=["roe", "profit_margin", "asset_turnover", "equity_multiplier"],
                )
            )
        if metric.gross_margin is not None and metric.gross_margin < 0.26:
            insights.append(
                BusinessInsight(
                    key="gross_margin_pressure",
                    level="warning",
                    title="毛利率贴近警戒区",
                    conclusion=f"本月毛利率 {self._percent(metric.gross_margin)}，收入增长未必能转化成利润。",
                    evidence="公式：gross_profit / revenue，来源于营业收入与营业成本。",
                    action="复盘主要订单毛利，优先看价格、材料和制造成本。",
                    metric_keys=["revenue", "cost", "gross_margin"],
                )
            )
        if metric.debt_ratio is not None and metric.debt_ratio > 0.55:
            insights.append(
                BusinessInsight(
                    key="debt_pressure",
                    level="warning",
                    title="负债率偏高",
                    conclusion=f"当前负债率 {self._percent(metric.debt_ratio)}，抗风险空间变小。",
                    evidence="公式：total_liabilities / total_assets。",
                    action="控制新增负债，检查应付账款、短期借款和现金覆盖。",
                    metric_keys=["total_liabilities", "total_assets", "debt_ratio", "cash"],
                )
            )
        if previous and metric.inventory is not None and previous.inventory is not None and metric.inventory > previous.inventory:
            change = self._safe_div(metric.inventory - previous.inventory, previous.inventory)
            insights.append(
                BusinessInsight(
                    key="inventory_pressure",
                    level="warning",
                    title="库存继续占用现金",
                    conclusion=f"库存较上期增加 {self._percent(change)}，会压住现金周转。",
                    evidence="资产负债表：存货期末数，和上一有效月份对比。",
                    action="核对库存增长是否有订单支撑，优先处理呆滞和低周转库存。",
                    metric_keys=["inventory", "cash"],
                )
            )
        if metric.data_quality:
            insights.append(
                BusinessInsight(
                    key="data_quality_review",
                    level="info",
                    title="数据口径仍需复核",
                    conclusion="部分指标或月份存在数据质量提示，正式汇报前需要确认。",
                    evidence="; ".join(metric.data_quality[:4]),
                    action="先处理数据中心标记，再导出正式经营会报告。",
                    metric_keys=metric.missing_required_metrics,
                )
            )
        if not insights:
            insights.append(
                BusinessInsight(
                    key="stable_operation",
                    level="info",
                    title="核心经营指标暂无明显异常",
                    conclusion="当前最新月份未触发主要经营风险规则。",
                    evidence="营收、利润、现金、库存、负债率和流动比率未触发 P0 警戒规则。",
                    action="继续跟踪毛利率、现金安全线和库存周转。",
                    metric_keys=["revenue", "profit_total", "cash", "inventory", "debt_ratio"],
                )
            )
        return insights

    def _monthly_report(
        self,
        overview: DashboardOverviewResponse,
        metric: FinancialPeriodMetric | None,
        insights: list[BusinessInsight],
    ) -> MonthlyManagementReport:
        period_key = metric.period_key if metric else overview.latest_period or "unknown"
        return MonthlyManagementReport(
            title=f"{period_key} 经营会报告底稿",
            executive_summary=overview.management_summary[:3] or ["尚未形成经营摘要。"],
            key_changes=[
                f"营收：{self._money(metric.revenue if metric else None)}",
                f"利润总额：{self._money(metric.profit_total if metric else None)}",
                f"现金：{self._money(metric.cash if metric else None)}",
                f"库存：{self._money(metric.inventory if metric else None)}",
            ],
            risk_explanations=[f"{item.title}：{item.conclusion}" for item in insights],
            management_actions=[item.action for item in insights],
            data_quality_note=f"数据质量：{overview.data_quality_summary}",
        )

    @staticmethod
    def _previous_metric(overview: DashboardOverviewResponse, latest: FinancialPeriodMetric) -> FinancialPeriodMetric | None:
        usable = [metric for metric in overview.period_metrics if metric.period_key < latest.period_key]
        return usable[-1] if usable else None

    @staticmethod
    def _safe_div(numerator: float | None, denominator: float | None) -> float | None:
        if numerator is None or denominator in (None, 0):
            return None
        return numerator / denominator

    @staticmethod
    def _money(value: float | None) -> str:
        if value is None:
            return "待确认"
        return f"{value / 10000:.1f} 万"

    @staticmethod
    def _percent(value: float | None) -> str:
        if value is None:
            return "待确认"
        return f"{value * 100:.1f}%"

    @staticmethod
    def _number(value: float | None) -> str:
        if value is None:
            return "待确认"
        return f"{value:.2f}"
