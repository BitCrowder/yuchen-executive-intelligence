import unittest
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import app
from app.services.insights.business_insights import BusinessInsightService
from app.services.insights.snapshots import BusinessInsightSnapshotStore
from app.services.metrics.extractor import FinancialMetricExtractor


class BusinessInsightServiceTest(unittest.TestCase):
    def setUp(self) -> None:
        self.reports_dir = Path(__file__).resolve().parents[3] / "demo_reports"

    def test_business_insight_response_contains_snapshot_health_and_report(self) -> None:
        overview = FinancialMetricExtractor(self.reports_dir).build_overview()

        response = BusinessInsightService().build(overview)

        self.assertEqual(response.period_key, "2026-06")
        self.assertEqual(response.snapshot.source, "excel_metric_layer")
        self.assertGreater(response.snapshot.metric_count, 10)
        self.assertGreaterEqual(response.health.score, 0)
        self.assertLessEqual(response.health.score, 100)
        self.assertTrue(response.health.level)
        self.assertTrue(response.health.summary)
        self.assertTrue(response.top_insights)
        self.assertLessEqual(len(response.top_insights), 3)
        self.assertTrue(response.monthly_report.title.startswith("2026-06"))
        self.assertTrue(response.monthly_report.executive_summary)
        self.assertTrue(response.monthly_report.management_actions)
        self.assertIn("数据质量", response.monthly_report.data_quality_note)

    def test_business_insights_include_cashflow_and_dupont_p1_signals(self) -> None:
        overview = FinancialMetricExtractor(self.reports_dir).build_overview()

        response = BusinessInsightService(persist_snapshots=False).build(overview)
        insight_keys = {item.key for item in response.top_insights}
        report_text = "\n".join(response.monthly_report.risk_explanations + response.monthly_report.management_actions)

        self.assertIn("cashflow_forecast", insight_keys)
        self.assertIn("dupont_roe", insight_keys)
        self.assertIn("间接预测", report_text)
        self.assertIn("杜邦", report_text)

    def test_business_insight_endpoint_returns_phase_two_payload(self) -> None:
        response = TestClient(app).get("/api/insights/business")

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["period_key"], "2026-06")
        self.assertEqual(payload["snapshot"]["source"], "excel_metric_layer")
        self.assertIn("score", payload["health"])
        self.assertTrue(payload["monthly_report"]["management_actions"])

    def test_business_insight_snapshot_store_saves_and_loads_by_period(self) -> None:
        overview = FinancialMetricExtractor(self.reports_dir).build_overview()
        payload = BusinessInsightService(persist_snapshots=False).build(overview)

        with tempfile.TemporaryDirectory() as tmpdir:
            store = BusinessInsightSnapshotStore(Path(tmpdir) / "insights.db")
            store.save(payload)
            loaded = store.load(payload.period_key or "")

        self.assertIsNotNone(loaded)
        assert loaded is not None
        self.assertEqual(loaded.period_key, payload.period_key)
        self.assertEqual(loaded.health.score, payload.health.score)
        self.assertEqual(loaded.monthly_report.title, payload.monthly_report.title)

    def test_business_insight_snapshot_store_lists_saved_periods(self) -> None:
        overview = FinancialMetricExtractor(self.reports_dir).build_overview()
        payload = BusinessInsightService(persist_snapshots=False).build(overview)

        with tempfile.TemporaryDirectory() as tmpdir:
            store = BusinessInsightSnapshotStore(Path(tmpdir) / "insights.db")
            store.save(payload)
            summaries = store.list_summaries()

        self.assertEqual(len(summaries), 1)
        self.assertEqual(summaries[0].period_key, "2026-06")
        self.assertEqual(summaries[0].health_score, payload.health.score)
        self.assertEqual(summaries[0].health_level, payload.health.level)
        self.assertEqual(summaries[0].top_insight_count, len(payload.top_insights))

    def test_business_insight_endpoint_persists_latest_snapshot(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            original_db_path = settings.db_path
            settings.db_path = Path(tmpdir) / "endpoint-insights.db"
            try:
                response = TestClient(app).get("/api/insights/business")
                self.assertEqual(response.status_code, 200)
                period_key = response.json()["period_key"]
                loaded = BusinessInsightSnapshotStore(settings.db_path).load(period_key)
            finally:
                settings.db_path = original_db_path

        self.assertIsNotNone(loaded)
        assert loaded is not None
        self.assertEqual(loaded.period_key, "2026-06")
        self.assertTrue(loaded.top_insights)

    def test_business_insight_snapshot_endpoints_list_and_read_saved_snapshots(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            original_db_path = settings.db_path
            settings.db_path = Path(tmpdir) / "snapshot-endpoints.db"
            client = TestClient(app)
            try:
                build_response = client.get("/api/insights/business")
                self.assertEqual(build_response.status_code, 200)

                list_response = client.get("/api/insights/business/snapshots")
                read_response = client.get("/api/insights/business/snapshots/2026-06")
            finally:
                settings.db_path = original_db_path

        self.assertEqual(list_response.status_code, 200)
        summaries = list_response.json()
        self.assertEqual(len(summaries), 1)
        self.assertEqual(summaries[0]["period_key"], "2026-06")
        self.assertIn("health_score", summaries[0])

        self.assertEqual(read_response.status_code, 200)
        self.assertEqual(read_response.json()["period_key"], "2026-06")


if __name__ == "__main__":
    unittest.main()
