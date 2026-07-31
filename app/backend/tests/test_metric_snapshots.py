import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import app
from app.services.insights.snapshots import BusinessInsightSnapshotStore
from app.services.metrics.extractor import FinancialMetricExtractor
from app.services.metrics.snapshots import MetricSnapshotStore


class MetricSnapshotStoreTest(unittest.TestCase):
    def setUp(self) -> None:
        self.reports_dir = Path(__file__).resolve().parents[3] / "demo_reports"

    def test_metric_snapshot_store_saves_and_loads_metric_layer(self) -> None:
        layer = FinancialMetricExtractor(self.reports_dir).build_metric_layer()

        with tempfile.TemporaryDirectory() as tmpdir:
            store = MetricSnapshotStore(Path(tmpdir) / "metrics.db")
            store.save(layer)
            loaded = store.load_latest()

        self.assertIsNotNone(loaded)
        assert loaded is not None
        self.assertEqual(loaded.summary.latest_period, "2026-06")
        self.assertEqual(len(loaded.periods), len(layer.periods))
        self.assertEqual(loaded.periods[-1].period_key, layer.periods[-1].period_key)
        self.assertEqual(loaded.catalog[0].key, layer.catalog[0].key)

    def test_metric_snapshot_store_lists_snapshot_summary(self) -> None:
        layer = FinancialMetricExtractor(self.reports_dir).build_metric_layer()

        with tempfile.TemporaryDirectory() as tmpdir:
            store = MetricSnapshotStore(Path(tmpdir) / "metrics.db")
            store.save(layer)
            summaries = store.list_summaries()

        self.assertEqual(len(summaries), 1)
        self.assertEqual(summaries[0].latest_period, "2026-06")
        self.assertEqual(summaries[0].total_periods, layer.summary.total_periods)
        self.assertGreater(summaries[0].complete_periods, 0)

    def test_metric_snapshot_endpoint_generates_and_reads_latest_snapshot(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            original_db_path = settings.db_path
            settings.db_path = Path(tmpdir) / "metric-snapshots.db"
            client = TestClient(app)
            try:
                create_response = client.post("/api/metrics/snapshots/refresh")
                list_response = client.get("/api/metrics/snapshots")
                latest_response = client.get("/api/metrics/snapshots/latest")
                insight_snapshot = BusinessInsightSnapshotStore(settings.db_path).load("2026-06")
            finally:
                settings.db_path = original_db_path

        self.assertEqual(create_response.status_code, 200)
        self.assertEqual(create_response.json()["latest_period"], "2026-06")

        self.assertEqual(list_response.status_code, 200)
        self.assertEqual(list_response.json()[0]["latest_period"], "2026-06")

        self.assertEqual(latest_response.status_code, 200)
        self.assertEqual(latest_response.json()["summary"]["latest_period"], "2026-06")
        self.assertIsNotNone(insight_snapshot)
        self.assertEqual(insight_snapshot.period_key, "2026-06")

    def test_dashboard_and_business_insights_prefer_latest_metric_snapshot(self) -> None:
        live_layer = FinancialMetricExtractor(self.reports_dir).build_metric_layer()
        snapshot_layer = live_layer.model_copy(deep=True)
        snapshot_layer.summary.latest_period = "2099-12"
        snapshot_layer.periods[-1].period_key = "2099-12"
        snapshot_layer.periods[-1].year = 2099
        snapshot_layer.periods[-1].month = 12

        with tempfile.TemporaryDirectory() as tmpdir:
            original_db_path = settings.db_path
            settings.db_path = Path(tmpdir) / "snapshot-preference.db"
            MetricSnapshotStore(settings.db_path).save(snapshot_layer)
            client = TestClient(app)
            try:
                dashboard_response = client.get("/api/dashboard/overview")
                insight_response = client.get("/api/insights/business")
            finally:
                settings.db_path = original_db_path

        self.assertEqual(dashboard_response.status_code, 200)
        self.assertEqual(dashboard_response.json()["latest_period"], "2099-12")
        self.assertEqual(dashboard_response.json()["latest_metric"]["period_key"], "2099-12")

        self.assertEqual(insight_response.status_code, 200)
        self.assertEqual(insight_response.json()["period_key"], "2099-12")


if __name__ == "__main__":
    unittest.main()
