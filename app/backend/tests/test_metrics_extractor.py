import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from openpyxl import Workbook

from app.services.metrics.extractor import FinancialMetricExtractor

DEMO_REPORTS_DIR = Path(__file__).resolve().parents[3] / "demo_reports"


class FinancialMetricExtractorTest(unittest.TestCase):
    def setUp(self) -> None:
        self.reports_dir = DEMO_REPORTS_DIR

    def test_dashboard_overview_uses_current_report_metrics(self) -> None:
        overview = FinancialMetricExtractor(self.reports_dir).build_overview()

        self.assertEqual(overview.latest_period, "2026-06")
        self.assertIsNotNone(overview.latest_metric)
        latest = overview.latest_metric
        assert latest is not None
        self.assertAlmostEqual(latest.revenue or 0, 9435237.39, places=2)
        self.assertAlmostEqual(latest.revenue_ytd or 0, 48746452.97, places=2)
        self.assertAlmostEqual(latest.profit_total or 0, 1382109.31, places=2)
        self.assertAlmostEqual(latest.profit_total_ytd or 0, 5474647.26, places=2)
        self.assertAlmostEqual(latest.cash or 0, 16977870.18, places=2)
        self.assertAlmostEqual(latest.inventory or 0, 16348827.31, places=2)
        self.assertAlmostEqual(latest.equity or 0, 57165498.15, places=2)
        self.assertAlmostEqual(latest.gross_margin or 0, 0.3118, places=3)
        self.assertAlmostEqual(latest.debt_ratio or 0, 0.4958, places=3)
        self.assertAlmostEqual(latest.roe or 0, 0.0958, places=3)
        self.assertEqual(latest.metric_status, "complete")
        self.assertEqual(latest.metric_confidence, 1)
        self.assertEqual(latest.evidence["revenue"].sheet_name, "利润表")
        self.assertEqual(latest.evidence["revenue"].row_index, 5)
        self.assertEqual(latest.evidence["cash"].value_column, "D")
        self.assertEqual(latest.evidence["debt_ratio"].formula, "total_liabilities / total_assets")
        self.assertGreater(len(overview.kpis), 6)
        self.assertTrue(any(series.points for series in overview.trends))

    def test_demo_dataset_has_no_missing_or_partial_months(self) -> None:
        overview = FinancialMetricExtractor(self.reports_dir).build_overview()

        self.assertEqual(len(overview.report_periods), 42)
        self.assertEqual(overview.report_periods[0], "2023-01")
        self.assertEqual(overview.report_periods[-1], "2026-06")
        self.assertEqual(overview.missing_report_periods, [])
        self.assertEqual(overview.partial_report_periods, [])
        self.assertEqual(len(overview.complete_report_periods), 42)
        self.assertIn("未录入 0 个月", overview.report_coverage_note or "")

    def test_balance_sheet_ties_out_for_every_demo_month(self) -> None:
        overview = FinancialMetricExtractor(self.reports_dir).build_overview()

        self.assertEqual(len(overview.period_metrics), 42)
        for metric in overview.period_metrics:
            assets = metric.total_assets
            liabilities = metric.total_liabilities
            equity = metric.equity
            assert assets is not None and liabilities is not None and equity is not None
            self.assertAlmostEqual(assets, liabilities + equity, places=2, msg=metric.period_key)
            self.assertLessEqual(metric.current_assets or 0, assets)
            self.assertLessEqual(metric.current_liabilities or 0, liabilities)
            self.assertEqual(metric.missing_required_metrics, [], metric.period_key)

    def test_scenario_signals_are_visible_in_the_metric_layer(self) -> None:
        overview = FinancialMetricExtractor(self.reports_dir).build_overview()
        by_period = {metric.period_key: metric for metric in overview.period_metrics}

        # 原材料成本上涨造成的毛利率承压窗口。
        self.assertLess(by_period["2024-02"].gross_margin or 1, 0.26)
        self.assertGreater(by_period["2023-06"].gross_margin or 0, 0.26)
        self.assertGreater(by_period["2026-06"].gross_margin or 0, 0.30)

        # 现金压力与其后的改善。
        self.assertLess(by_period["2024-12"].cash or 0, by_period["2023-01"].cash or 0)
        self.assertGreater(by_period["2026-06"].cash or 0, by_period["2024-12"].cash or 0)

        # 负债率在安全区间附近的可解释变化。
        self.assertGreater(by_period["2024-12"].debt_ratio or 0, 0.55)
        self.assertLess(by_period["2026-06"].debt_ratio or 1, 0.52)

    def test_partial_months_are_kept_with_quality_flags(self) -> None:
        with TemporaryDirectory() as tmp:
            reports_dir = Path(tmp)
            _write_profit_only_report(reports_dir / "2026年08月经营报表.xlsx")

            overview = FinancialMetricExtractor(reports_dir).build_overview()
            metric = next(item for item in overview.period_metrics if item.period_key == "2026-08")

            self.assertIn("missing_balance_sheet", metric.data_quality)
            self.assertEqual(metric.data_quality.count("missing_balance_sheet"), 1)
            self.assertEqual(metric.metric_status, "partial")
            self.assertIn("cash", metric.missing_required_metrics)
            self.assertIsNotNone(metric.revenue)
            self.assertIsNone(metric.cash)
            self.assertIn("2026-08", overview.partial_report_periods)

    def test_metric_layer_response_summarizes_catalog_and_period_quality(self) -> None:
        layer = FinancialMetricExtractor(self.reports_dir).build_metric_layer()

        self.assertEqual(layer.summary.total_periods, 42)
        self.assertEqual(layer.summary.latest_period, "2026-06")
        self.assertEqual(layer.summary.complete_periods, 42)
        self.assertEqual(layer.summary.partial_periods, 0)
        self.assertEqual(layer.summary.failed_periods, 0)
        self.assertGreater(layer.summary.catalog_count, layer.summary.required_metric_count)
        self.assertTrue(any(item.key == "revenue" and item.required for item in layer.catalog))


def _write_profit_only_report(path: Path) -> None:
    """A month where finance sent the P&L but not the balance sheet."""
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "利润表"
    sheet.append(["利润表"])
    sheet.append(["项目", "本期金额", "本年累计金额"])
    sheet.append(["一、营业收入", 1_000_000, 8_000_000])
    sheet.append(["　　减：营业成本", 700_000, 5_600_000])
    sheet.append(["二、营业利润", 120_000, 960_000])
    sheet.append(["三、利润总额", 120_000, 960_000])
    sheet.append(["四、净利润", 102_000, 816_000])
    workbook.save(path)
    workbook.close()


if __name__ == "__main__":
    unittest.main()
