from __future__ import annotations

import re
from pathlib import Path
from typing import Any

import openpyxl

from app.schemas.metrics import (
    DashboardOverviewResponse,
    FinancialPeriodMetric,
    KpiCard,
    MetricCatalogItem,
    MetricEvidence,
    MetricLayerResponse,
    MetricLayerSummary,
    MetricQualityIssue,
    RiskSignal,
    TrendPoint,
    TrendSeries,
)
from app.schemas.reports import ReportReadStatus
from app.services.reports.scanner import ReportScanner


METRIC_CATALOG = [
    MetricCatalogItem(
        key="revenue",
        label="本月营收",
        category="profit",
        unit="元",
        source="利润表：营业收入 / 本期金额",
        required=True,
        business_meaning="判断经营规模和订单交付结果，是所有利润率、费用率和周转效率的分母。",
        watch_rule="营收上升但毛利率或利润不升，要优先查价格、产品结构和成本。",
        ai_question="本月营收变化是真增长，还是低毛利订单拉高了收入？",
    ),
    MetricCatalogItem(key="revenue_ytd", label="累计营收", category="profit", unit="元", source="利润表：营业收入 / 本年金额", business_meaning="看年度进度是否跟上目标。", watch_rule="累计营收低于时间进度，要追订单、交付和回款节奏。"),
    MetricCatalogItem(key="cost", label="本月营业成本", category="profit", unit="元", source="利润表：营业成本 / 本期金额", required=True, business_meaning="反映收入背后的直接成本。", watch_rule="成本增速高于营收增速，会直接压低毛利率。"),
    MetricCatalogItem(key="cost_ytd", label="累计营业成本", category="profit", unit="元", source="利润表：营业成本 / 本年金额", business_meaning="看年度成本消耗。", watch_rule="累计成本占比抬升时，要复盘材料、制造和外协成本。"),
    MetricCatalogItem(key="selling_expense", label="销售费用", category="profit", unit="元", source="利润表：销售费用 / 本期金额", business_meaning="判断销售投入是否带来收入。", watch_rule="销售费用上升但收入不增长，要追渠道效率和客户转化。"),
    MetricCatalogItem(key="admin_expense", label="管理费用", category="profit", unit="元", source="利润表：管理费用 / 本期金额", business_meaning="判断后台管理成本是否挤压利润。", watch_rule="管理费用持续偏高，要下钻工资、办公、折旧和服务费。"),
    MetricCatalogItem(key="rd_expense", label="研发费用", category="profit", unit="元", source="利润表：研发费用 / 本期金额", business_meaning="判断研发投入力度。", watch_rule="研发费用要结合新品、客户项目和未来收入贡献看。"),
    MetricCatalogItem(key="finance_expense", label="财务费用", category="profit", unit="元", source="利润表：财务费用 / 本期金额", business_meaning="判断资金成本和利息压力。", watch_rule="财务费用上升时，要同步看负债率和现金覆盖。"),
    MetricCatalogItem(key="profit_total", label="利润总额", category="profit", unit="元", source="利润表：利润总额 / 本期金额", required=True, business_meaning="判断本月是否真正赚钱。", watch_rule="利润增长低于营收增长，要拆毛利率和费用率。", ai_question="本月利润主要被成本吃掉，还是被费用吃掉？"),
    MetricCatalogItem(key="profit_total_ytd", label="累计利润总额", category="profit", unit="元", source="利润表：利润总额 / 本年金额", business_meaning="判断年度盈利进度。", watch_rule="累计利润弱于收入进度，说明增长质量不足。"),
    MetricCatalogItem(key="cash", label="现金余额", category="balance", unit="元", source="资产负债表：货币资金 / 期末数", required=True, business_meaning="判断经营安全垫和短期支付能力。", watch_rule="现金低于安全线时，要优先看回款、库存和短债。", ai_question="现在现金安全垫够不够，最该先处理哪笔资金占用？"),
    MetricCatalogItem(key="inventory", label="库存余额", category="balance", unit="元", source="资产负债表：存货 / 期末数", required=True, business_meaning="判断资金是否压在库存里。", watch_rule="库存上升要结合订单支撑、库龄和呆滞风险。", ai_question="库存上升会不会压现金，应该先查哪些库存？"),
    MetricCatalogItem(key="total_assets", label="总资产", category="balance", unit="元", source="资产负债表：资产总计 / 期末数", required=True, business_meaning="判断公司资源规模。", watch_rule="资产增加但收入或利润不增加，要查资产效率。"),
    MetricCatalogItem(key="total_liabilities", label="总负债", category="balance", unit="元", source="资产负债表：负债合计 / 期末数", required=True, business_meaning="判断外部资金占用和偿债压力。", watch_rule="总负债上升要同步看现金、应付和借款结构。"),
    MetricCatalogItem(key="equity", label="所有者权益", category="balance", unit="元", source="资产负债表：所有者权益 / 期末数", business_meaning="判断股东净资产基础。", watch_rule="权益偏低会放大权益乘数和经营杠杆。"),
    MetricCatalogItem(key="gross_margin", label="毛利率", category="derived", unit="%", source="(营业收入 - 营业成本) / 营业收入", formula="(revenue - cost) / revenue", business_meaning="判断订单和产品是否赚钱，是经营质量的第一指标。", watch_rule="低于目标线或连续下滑，要先复盘价格、材料、制造成本和产品结构。", ai_question="毛利率贴近警戒区，主要原因可能是什么？"),
    MetricCatalogItem(key="debt_ratio", label="负债率", category="derived", unit="%", source="总负债 / 总资产", formula="total_liabilities / total_assets", business_meaning="判断杠杆压力和抗风险空间。", watch_rule="超过警戒线时，新增负债、应付账款和现金覆盖都要盯住。", ai_question="负债率现在危险吗，应该先降哪类负债？"),
    MetricCatalogItem(key="current_ratio", label="流动比率", category="derived", unit="倍", source="流动资产 / 流动负债", formula="current_assets / current_liabilities", business_meaning="判断短期偿债能力。", watch_rule="低于安全线时，要看现金、应收、库存能否快速变现。"),
]

REQUIRED_METRICS = tuple(item.key for item in METRIC_CATALOG if item.required)


class FinancialMetricExtractor:
    def __init__(self, reports_dir: Path) -> None:
        self.reports_dir = reports_dir.expanduser().resolve()

    def build_overview(self) -> DashboardOverviewResponse:
        scan = ReportScanner(self.reports_dir).scan()
        metrics = self._extract_metrics(scan.reports)
        latest = next((metric for metric in reversed(metrics) if metric.revenue is not None), None)
        expected_periods = self._expected_report_periods(scan.summary.first_period, scan.summary.latest_period)
        available_periods = scan.summary.periods
        missing_periods = [period for period in expected_periods if period not in set(available_periods)]
        complete_periods = sorted({report.period_key for report in scan.reports if report.period_key and report.is_complete})
        partial_periods = sorted(
            {
                report.period_key
                for report in scan.reports
                if report.period_key and report.read_status == ReportReadStatus.OK and not report.is_complete
            }
        )

        return DashboardOverviewResponse(
            latest_period=latest.period_key if latest else None,
            latest_metric=latest,
            period_metrics=metrics,
            report_periods=available_periods,
            expected_report_periods=expected_periods,
            missing_report_periods=missing_periods,
            complete_report_periods=complete_periods,
            partial_report_periods=partial_periods,
            report_coverage_note=self._report_coverage_note(expected_periods, available_periods, missing_periods, partial_periods),
            kpis=self._build_kpis(metrics, latest),
            trends=self._build_trends(metrics),
            risk_signals=self._build_risks(metrics, latest),
            management_summary=self._build_management_summary(metrics, latest),
            data_quality_summary=self._quality_summary(scan.summary.complete_files, scan.summary.partial_files, scan.summary.failed_files),
        )

    def build_metric_layer(self) -> MetricLayerResponse:
        scan = ReportScanner(self.reports_dir).scan()
        metrics = self._extract_metrics(scan.reports)
        summary = MetricLayerSummary(
            total_periods=len(metrics),
            complete_periods=sum(1 for metric in metrics if metric.metric_status == "complete"),
            partial_periods=sum(1 for metric in metrics if metric.metric_status == "partial"),
            failed_periods=sum(1 for metric in metrics if metric.metric_status == "failed"),
            latest_period=metrics[-1].period_key if metrics else None,
            required_metric_count=len(REQUIRED_METRICS),
            catalog_count=len(METRIC_CATALOG),
        )
        return MetricLayerResponse(summary=summary, catalog=METRIC_CATALOG, periods=metrics)

    def build_overview_from_metric_layer(self, layer: MetricLayerResponse) -> DashboardOverviewResponse:
        metrics = sorted(layer.periods, key=lambda item: item.period_key)
        latest = next((metric for metric in reversed(metrics) if metric.revenue is not None), None)
        available_periods = [metric.period_key for metric in metrics]
        first_period = available_periods[0] if available_periods else None
        latest_period = layer.summary.latest_period or (available_periods[-1] if available_periods else None)
        expected_periods = self._expected_report_periods(first_period, latest_period)
        missing_periods = [period for period in expected_periods if period not in set(available_periods)]
        complete_periods = [metric.period_key for metric in metrics if metric.metric_status == "complete"]
        partial_periods = [metric.period_key for metric in metrics if metric.metric_status == "partial"]
        return DashboardOverviewResponse(
            latest_period=latest.period_key if latest else latest_period,
            latest_metric=latest,
            period_metrics=metrics,
            report_periods=available_periods,
            expected_report_periods=expected_periods,
            missing_report_periods=missing_periods,
            complete_report_periods=complete_periods,
            partial_report_periods=partial_periods,
            report_coverage_note=self._report_coverage_note(expected_periods, available_periods, missing_periods, partial_periods),
            kpis=self._build_kpis(metrics, latest),
            trends=self._build_trends(metrics),
            risk_signals=self._build_risks(metrics, latest),
            management_summary=self._build_management_summary(metrics, latest),
            data_quality_summary=self._quality_summary(layer.summary.complete_periods, layer.summary.partial_periods, layer.summary.failed_periods),
        )

    def _extract_metrics(self, reports) -> list[FinancialPeriodMetric]:
        metrics = [metric for metric in (self._extract_report(report) for report in reports) if metric]
        metrics.sort(key=lambda item: item.period_key)
        return metrics

    @staticmethod
    def _expected_report_periods(first_period: str | None, latest_period: str | None) -> list[str]:
        if not first_period or not latest_period:
            return []
        try:
            start_year = int(first_period[:4])
            end_year = int(latest_period[:4])
            end_month = int(latest_period[5:7])
        except (TypeError, ValueError):
            return []

        periods: list[str] = []
        year = start_year
        month = 1
        while year < end_year or (year == end_year and month <= end_month):
            periods.append(f"{year:04d}-{month:02d}")
            month += 1
            if month > 12:
                month = 1
                year += 1
        return periods

    @staticmethod
    def _report_coverage_note(
        expected_periods: list[str],
        available_periods: list[str],
        missing_periods: list[str],
        partial_periods: list[str],
    ) -> str:
        if not expected_periods:
            return "尚未形成可判断的报表月份序列。"
        return (
            f"按 {expected_periods[0]} 至 {expected_periods[-1]} 的自然月口径，应有 {len(expected_periods)} 个月；"
            f"已录入 {len(available_periods)} 个月，未录入 {len(missing_periods)} 个月，部分可用 {len(partial_periods)} 个月。"
        )

    def _extract_report(self, report) -> FinancialPeriodMetric | None:
        if report.read_status != ReportReadStatus.OK or not report.period_key or not report.year or not report.month:
            return None

        metric = FinancialPeriodMetric(
            file_name=report.file_name,
            period_key=report.period_key,
            year=report.year,
            month=report.month,
            is_complete=report.is_complete,
            data_quality=[issue.code for issue in report.quality_issues],
            required_metric_count=len(REQUIRED_METRICS),
        )

        try:
            workbook = openpyxl.load_workbook(report.absolute_path, read_only=True, data_only=True)
            profit_sheet = self._choose_sheet(workbook, "profit", report.sheets)
            balance_sheet = self._choose_sheet(workbook, "balance_sheet", report.sheets)
            if profit_sheet:
                self._extract_profit(profit_sheet, metric)
            elif "missing_profit_sheet" not in metric.data_quality:
                metric.data_quality.append("missing_profit_sheet")
            if balance_sheet:
                self._extract_balance(balance_sheet, metric)
            elif "missing_balance_sheet" not in metric.data_quality:
                metric.data_quality.append("missing_balance_sheet")
            workbook.close()
        except Exception:
            metric.data_quality.append("metric_parse_failed")
            metric.metric_status = "failed"
            metric.metric_quality_issues.append(
                MetricQualityIssue(
                    code="metric_parse_failed",
                    severity="critical",
                    message="指标解析失败。",
                    next_action="请打开该 Excel 文件确认工作表结构，或交给解析规则维护。",
                )
            )
            return metric

        self._derive_metrics(metric)
        self._finalize_quality(metric)
        return metric

    @staticmethod
    def _choose_sheet(workbook, role: str, sheet_infos) -> Any | None:
        names = [sheet.name for sheet in sheet_infos if sheet.role == role]
        for name in names:
            if name in workbook.sheetnames:
                return workbook[name]
        token = "利润" if role == "profit" else "资产负债"
        for worksheet in workbook.worksheets:
            if token in worksheet.title:
                return worksheet
        return None

    def _extract_profit(self, worksheet, metric: FinancialPeriodMetric) -> None:
        for row_index, row in enumerate(worksheet.iter_rows(values_only=True), start=1):
            label = self._clean_label(row[0] if row else None)
            if not label:
                continue
            current = self._to_float(row[1] if len(row) > 1 else None)
            ytd = self._to_float(row[2] if len(row) > 2 else None)

            if "营业收入" in label and "减" not in label:
                self._set_raw_metric(metric, "revenue", current, worksheet.title, row_index, label, "B")
                self._set_raw_metric(metric, "revenue_ytd", ytd, worksheet.title, row_index, label, "C")
            elif "营业成本" in label:
                self._set_raw_metric(metric, "cost", current, worksheet.title, row_index, label, "B")
                self._set_raw_metric(metric, "cost_ytd", ytd, worksheet.title, row_index, label, "C")
            elif label == "销售费用":
                self._set_raw_metric(metric, "selling_expense", current, worksheet.title, row_index, label, "B")
            elif label == "管理费用":
                self._set_raw_metric(metric, "admin_expense", current, worksheet.title, row_index, label, "B")
            elif label == "研发费用":
                self._set_raw_metric(metric, "rd_expense", current, worksheet.title, row_index, label, "B")
            elif label == "财务费用":
                self._set_raw_metric(metric, "finance_expense", current, worksheet.title, row_index, label, "B")
            elif "营业利润" in label:
                self._set_raw_metric(metric, "operating_profit", current, worksheet.title, row_index, label, "B")
            elif "利润总额" in label:
                self._set_raw_metric(metric, "profit_total", current, worksheet.title, row_index, label, "B")
                self._set_raw_metric(metric, "profit_total_ytd", ytd, worksheet.title, row_index, label, "C")
            elif "净利润" in label:
                self._set_raw_metric(metric, "net_profit", current, worksheet.title, row_index, label, "B")

    def _extract_balance(self, worksheet, metric: FinancialPeriodMetric) -> None:
        for row_index, row in enumerate(worksheet.iter_rows(values_only=True), start=1):
            values = list(row)
            if len(values) >= 4:
                self._assign_balance_metric(metric, values[0], values[3], worksheet.title, row_index, "D")
            if len(values) >= 8:
                self._assign_balance_metric(metric, values[4], values[7], worksheet.title, row_index, "H")

    def _assign_balance_metric(self, metric: FinancialPeriodMetric, raw_label: Any, raw_value: Any, sheet_name: str, row_index: int, value_column: str) -> None:
        label = self._clean_label(raw_label)
        value = self._to_float(raw_value)
        if not label or value is None:
            return
        if label == "货币资金":
            self._set_raw_metric(metric, "cash", value, sheet_name, row_index, label, value_column)
        elif label == "应收账款":
            self._set_raw_metric(metric, "accounts_receivable", value, sheet_name, row_index, label, value_column)
        elif label == "存货":
            self._set_raw_metric(metric, "inventory", value, sheet_name, row_index, label, value_column)
        elif label == "流动资产合计":
            self._set_raw_metric(metric, "current_assets", value, sheet_name, row_index, label, value_column)
        elif label == "资产总计":
            self._set_raw_metric(metric, "total_assets", value, sheet_name, row_index, label, value_column)
        elif label == "短期借款":
            self._set_raw_metric(metric, "short_term_debt", value, sheet_name, row_index, label, value_column)
        elif label == "应付账款":
            self._set_raw_metric(metric, "accounts_payable", value, sheet_name, row_index, label, value_column)
        elif label == "流动负债合计":
            self._set_raw_metric(metric, "current_liabilities", value, sheet_name, row_index, label, value_column)
        elif label == "负债合计":
            self._set_raw_metric(metric, "total_liabilities", value, sheet_name, row_index, label, value_column)
        elif label == "所有者权益合计" or (label.startswith("所有者权益") and "总计" not in label):
            self._set_raw_metric(metric, "equity", value, sheet_name, row_index, label, value_column)

    @staticmethod
    def _derive_metrics(metric: FinancialPeriodMetric) -> None:
        if metric.revenue is not None and metric.cost is not None:
            metric.gross_profit = metric.revenue - metric.cost
            FinancialMetricExtractor._set_derived_evidence(metric, "gross_profit", "revenue - cost")
        if metric.gross_profit is not None:
            metric.gross_margin = _safe_div(metric.gross_profit, metric.revenue)
            FinancialMetricExtractor._set_derived_evidence(metric, "gross_margin", "gross_profit / revenue")
        profit = metric.profit_total if metric.profit_total is not None else metric.net_profit
        metric.profit_margin = _safe_div(profit, metric.revenue)
        FinancialMetricExtractor._set_derived_evidence(metric, "profit_margin", "profit_total / revenue")
        metric.selling_expense_ratio = _safe_div(metric.selling_expense, metric.revenue)
        metric.admin_expense_ratio = _safe_div(metric.admin_expense, metric.revenue)
        metric.rd_expense_ratio = _safe_div(metric.rd_expense, metric.revenue)
        metric.finance_expense_ratio = _safe_div(metric.finance_expense, metric.revenue)
        for key in ("selling_expense_ratio", "admin_expense_ratio", "rd_expense_ratio", "finance_expense_ratio"):
            FinancialMetricExtractor._set_derived_evidence(metric, key, f"{key.removesuffix('_ratio')} / revenue")
        expenses = [metric.selling_expense, metric.admin_expense, metric.rd_expense, metric.finance_expense]
        if all(item is not None for item in expenses):
            metric.total_expense_ratio = _safe_div(sum(item or 0 for item in expenses), metric.revenue)
            FinancialMetricExtractor._set_derived_evidence(metric, "total_expense_ratio", "(selling_expense + admin_expense + rd_expense + finance_expense) / revenue")
        metric.current_ratio = _safe_div(metric.current_assets, metric.current_liabilities)
        metric.debt_ratio = _safe_div(metric.total_liabilities, metric.total_assets)
        metric.equity_ratio = _safe_div(metric.equity, metric.total_assets)
        metric.inventory_to_assets = _safe_div(metric.inventory, metric.total_assets)
        metric.cash_to_current_liabilities = _safe_div(metric.cash, metric.current_liabilities)
        metric.asset_turnover = _safe_div(metric.revenue_ytd, metric.total_assets)
        metric.equity_multiplier = _safe_div(metric.total_assets, metric.equity)
        metric.roe = _safe_div(metric.profit_total_ytd, metric.equity)
        for key, formula in {
            "current_ratio": "current_assets / current_liabilities",
            "debt_ratio": "total_liabilities / total_assets",
            "equity_ratio": "equity / total_assets",
            "inventory_to_assets": "inventory / total_assets",
            "cash_to_current_liabilities": "cash / current_liabilities",
            "asset_turnover": "revenue_ytd / total_assets",
            "equity_multiplier": "total_assets / equity",
            "roe": "profit_total_ytd / equity",
        }.items():
            FinancialMetricExtractor._set_derived_evidence(metric, key, formula)

    def _finalize_quality(self, metric: FinancialPeriodMetric) -> None:
        missing = [name for name in REQUIRED_METRICS if getattr(metric, name) is None]
        metric.missing_required_metrics = missing
        metric.confirmed_metric_count = sum(1 for item in METRIC_CATALOG if getattr(metric, item.key, None) is not None)
        metric.metric_confidence = round((len(REQUIRED_METRICS) - len(missing)) / max(len(REQUIRED_METRICS), 1), 4)
        if missing:
            metric.data_quality.append(f"missing_metric:{','.join(missing)}")
            metric.metric_status = "partial"
            metric.metric_quality_issues.append(
                MetricQualityIssue(
                    code="missing_required_metric",
                    severity="warning",
                    message=f"{metric.period_key} 缺少 {len(missing)} 个必需指标。",
                    next_action="请在数据中心确认该月是否缺少资产负债表，或补充指标映射规则。",
                    metric_keys=missing,
                )
            )
        else:
            metric.metric_status = "complete"

    @staticmethod
    def _set_raw_metric(metric: FinancialPeriodMetric, key: str, value: float | None, sheet_name: str, row_index: int, label: str, value_column: str) -> None:
        if value is None:
            return
        setattr(metric, key, value)
        metric.evidence[key] = MetricEvidence(
            metric_key=key,
            status="confirmed",
            file_name=metric.file_name,
            sheet_name=sheet_name,
            row_index=row_index,
            source_label=label,
            value_column=value_column,
        )

    @staticmethod
    def _set_derived_evidence(metric: FinancialPeriodMetric, key: str, formula: str) -> None:
        if getattr(metric, key, None) is None:
            return
        metric.evidence[key] = MetricEvidence(
            metric_key=key,
            status="confirmed",
            file_name=metric.file_name,
            formula=formula,
        )

    def _build_kpis(self, metrics: list[FinancialPeriodMetric], latest: FinancialPeriodMetric | None) -> list[KpiCard]:
        if latest is None:
            return []
        previous = self._previous_metric(metrics, latest)
        return [
            self._kpi("revenue", "本月营收", latest.revenue, "万元", "利润表：营业收入本期金额", "good", previous.revenue if previous else None),
            self._kpi("revenue_ytd", "累计营收", latest.revenue_ytd, "万元", f"{latest.year} 年截至 {latest.month} 月累计", "good"),
            self._kpi("profit_total", "本月利润", latest.profit_total, "万元", "利润表：利润总额本期金额", "neutral", previous.profit_total if previous else None),
            self._kpi("profit_total_ytd", "累计利润", latest.profit_total_ytd, "万元", f"{latest.year} 年截至 {latest.month} 月累计", "neutral"),
            self._kpi("cash", "现金余额", latest.cash, "万元", "资产负债表：货币资金期末数", "neutral", previous.cash if previous else None),
            self._kpi("inventory", "库存余额", latest.inventory, "万元", "资产负债表：存货期末数", "warn", previous.inventory if previous else None),
            self._kpi("debt_ratio", "负债率", latest.debt_ratio, "%", "总负债 / 总资产", "warn", previous.debt_ratio if previous else None),
            self._kpi("current_ratio", "流动比率", latest.current_ratio, "倍", "流动资产 / 流动负债", "good", previous.current_ratio if previous else None),
        ]

    def _build_trends(self, metrics: list[FinancialPeriodMetric]) -> list[TrendSeries]:
        recent = metrics[-12:]
        return [
            self._trend("revenue", "营收趋势", "万元", recent),
            self._trend("profit_total", "利润趋势", "万元", recent),
            self._trend("cash", "现金趋势", "万元", recent),
            self._trend("inventory", "库存趋势", "万元", recent),
            self._trend("gross_margin", "毛利率", "%", recent),
            self._trend("debt_ratio", "负债率", "%", recent),
        ]

    def _build_risks(self, metrics: list[FinancialPeriodMetric], latest: FinancialPeriodMetric | None) -> list[RiskSignal]:
        if latest is None:
            return []
        previous = self._previous_metric(metrics, latest)
        risks: list[RiskSignal] = []
        if latest.profit_total is not None and latest.profit_total < 0:
            risks.append(self._risk("profit", "critical", "本月利润为负", f"利润总额 {self._money(latest.profit_total)}。", "利润表：利润总额", "先拆成本和费用，找到亏损来源。"))
        if latest.gross_margin is not None and latest.gross_margin < 0.26:
            risks.append(self._risk("gross_margin", "warning", "毛利率贴近警戒区", f"本月毛利率 {self._percent(latest.gross_margin)}。", "营业收入与营业成本计算", "复盘主要订单毛利，重点看价格、材料和制造成本。"))
        if latest.debt_ratio is not None and latest.debt_ratio > 0.55:
            risks.append(self._risk("debt_ratio", "warning", "负债率偏高", f"当前负债率 {self._percent(latest.debt_ratio)}。", "总负债 / 总资产", "控制新增负债，优先看应付、借款和现金覆盖。"))
        if previous and latest.inventory is not None and previous.inventory is not None and latest.inventory > previous.inventory:
            change = _safe_div(latest.inventory - previous.inventory, previous.inventory)
            risks.append(self._risk("inventory", "warning", "库存继续占用现金", f"库存较上期增加 {self._percent(change)}。", "资产负债表：存货期末数", "核对库存增长是否有订单支撑，压住呆滞库存。"))
        if latest.data_quality:
            risks.append(self._risk("data_quality", "info", "仍有数据口径需要复核", "部分月份存在缺表或缺指标提示。", "报表扫描质量结果", "先处理数据中心标记，再用于正式经营会议。"))
        return risks[:5]

    def _build_management_summary(self, metrics: list[FinancialPeriodMetric], latest: FinancialPeriodMetric | None) -> list[str]:
        if latest is None:
            return ["还没有可用于经营判断的结构化指标。先检查报表目录和读取状态。"]
        previous = self._previous_metric(metrics, latest)
        summary = [
            f"最新月份 {latest.period_key}：营收 {self._money(latest.revenue)}，利润总额 {self._money(latest.profit_total)}，现金 {self._money(latest.cash)}，库存 {self._money(latest.inventory)}。",
            f"{latest.year} 年截至 {latest.month} 月累计营收 {self._money(latest.revenue_ytd)}，累计利润总额 {self._money(latest.profit_total_ytd)}。",
        ]
        if latest.debt_ratio is not None:
            summary.append(f"负债率 {self._percent(latest.debt_ratio)}，已经接近管理层需要盯住的杠杆区间。")
        if previous and latest.inventory is not None and previous.inventory is not None:
            direction = "上升" if latest.inventory > previous.inventory else "下降"
            summary.append(f"库存较上期{direction}，这会直接影响现金周转，建议结合订单和库龄看。")
        return summary

    @staticmethod
    def _quality_summary(complete_files: int, partial_files: int, failed_files: int) -> str:
        return f"当前完整报表 {complete_files} 个，部分可用 {partial_files} 个，读取失败 {failed_files} 个。经营结论优先使用完整月份。"

    @staticmethod
    def _previous_metric(metrics: list[FinancialPeriodMetric], latest: FinancialPeriodMetric) -> FinancialPeriodMetric | None:
        usable = [metric for metric in metrics if metric.period_key < latest.period_key]
        return usable[-1] if usable else None

    def _kpi(
        self,
        key: str,
        label: str,
        value: float | None,
        unit: str,
        helper: str,
        status: str,
        previous: float | None = None,
    ) -> KpiCard:
        return KpiCard(
            key=key,
            label=label,
            value=value,
            unit=unit,
            display_value=self._format_value(value, unit),
            helper=helper,
            status=status,
            change_label=self._change_label(value, previous, unit) if previous is not None else None,
        )

    def _trend(self, key: str, label: str, unit: str, metrics: list[FinancialPeriodMetric]) -> TrendSeries:
        return TrendSeries(
            key=key,
            label=label,
            unit=unit,
            points=[TrendPoint(period_key=metric.period_key, value=self._display_number(getattr(metric, key), unit)) for metric in metrics],
        )

    @staticmethod
    def _risk(key: str, level: str, title: str, detail: str, evidence: str, action: str) -> RiskSignal:
        return RiskSignal(key=key, level=level, title=title, detail=detail, evidence=evidence, action=action)

    @staticmethod
    def _clean_label(value: Any) -> str:
        if value is None:
            return ""
        text = str(value)
        text = text.replace("\u3000", "").replace(" ", "").replace("：", ":")
        text = re.sub(r"^[一二三四五六七八九十]+[、.．]?", "", text)
        text = text.replace("减:", "").replace("加:", "")
        return text.strip()

    @staticmethod
    def _to_float(value: Any) -> float | None:
        if value is None or value == "":
            return None
        if isinstance(value, int | float):
            return float(value)
        try:
            return float(str(value).replace(",", "").strip())
        except ValueError:
            return None

    def _format_value(self, value: float | None, unit: str) -> str:
        if value is None:
            return "待确认"
        if unit == "万元":
            return f"{value / 10000:.1f}万"
        if unit == "%":
            return self._percent(value)
        if unit == "倍":
            return f"{value:.2f}倍"
        return f"{value:.2f}"

    @staticmethod
    def _display_number(value: float | None, unit: str) -> float | None:
        if value is None:
            return None
        if unit == "万元":
            return round(value / 10000, 2)
        if unit == "%":
            return round(value * 100, 2)
        return round(value, 4)

    def _change_label(self, value: float | None, previous: float | None, unit: str) -> str | None:
        if value is None or previous in (None, 0):
            return None
        change = _safe_div(value - previous, previous)
        if change is None:
            return None
        prefix = "环比+" if change >= 0 else "环比"
        return f"{prefix}{self._percent(change)}"

    def _money(self, value: float | None) -> str:
        if value is None:
            return "待确认"
        return f"{value / 10000:.1f} 万"

    @staticmethod
    def _percent(value: float | None) -> str:
        if value is None:
            return "待确认"
        return f"{value * 100:.1f}%"


def _safe_div(numerator: float | None, denominator: float | None) -> float | None:
    if numerator is None or denominator in (None, 0):
        return None
    return numerator / denominator
