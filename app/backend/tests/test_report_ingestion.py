import tempfile
import unittest
from io import BytesIO
from pathlib import Path

from fastapi.testclient import TestClient
from openpyxl import Workbook

from app.core.config import settings
from app.main import app
from app.services.ingestion.uploads import ReportUploadStore
from app.services.insights.snapshots import BusinessInsightSnapshotStore
from app.services.metrics.snapshots import MetricSnapshotStore
from app.services.reports.scanner import ReportScanner


class ReportIngestionTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        self.original_db_path = settings.db_path
        self.original_reports_dir = settings.reports_dir
        settings.db_path = Path(self.tmpdir.name) / "ingestion.db"
        settings.reports_dir = Path(self.tmpdir.name) / "reports"
        settings.reports_dir.mkdir()
        self.client = TestClient(app)

    def tearDown(self) -> None:
        settings.db_path = self.original_db_path
        settings.reports_dir = self.original_reports_dir
        self.tmpdir.cleanup()

    def _login_owner(self) -> str:
        response = self.client.post("/api/auth/login", json={"username": settings.login_username, "password": settings.login_password})
        self.assertEqual(response.status_code, 200)
        return response.json()["token"]

    def test_register_report_upload_copies_file_and_marks_pending_review(self) -> None:
        token = self._login_owner()
        source = Path(self.tmpdir.name) / "26年8月报表.xlsx"
        self._write_report(source)

        response = self.client.post(
            "/api/report-uploads/register",
            headers={"Authorization": f"Bearer {token}"},
            json={"source_path": str(source)},
        )

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["period_key"], "2026-08")
        self.assertEqual(payload["review_status"], "pending_review")
        self.assertEqual(payload["read_status"], "ok")
        self.assertTrue(Path(payload["stored_path"]).exists())

        uploads = ReportUploadStore(settings.db_path).list_uploads()
        self.assertEqual(len(uploads), 1)
        self.assertEqual(uploads[0].period_key, "2026-08")

    def test_multipart_report_upload_stores_file_and_marks_pending_review(self) -> None:
        token = self._login_owner()
        content = self._build_report_bytes()

        response = self.client.post(
            "/api/report-uploads/upload",
            headers={"Authorization": f"Bearer {token}"},
            files={
                "file": (
                    "26年10月报表.xlsx",
                    content,
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                )
            },
        )

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["period_key"], "2026-10")
        self.assertEqual(payload["review_status"], "pending_review")
        self.assertEqual(payload["read_status"], "ok")
        self.assertTrue(Path(payload["stored_path"]).exists())

    def test_activate_report_upload_marks_single_effective_version(self) -> None:
        token = self._login_owner()
        first = Path(self.tmpdir.name) / "26年8月报表.xlsx"
        second = Path(self.tmpdir.name) / "26年8月报表-修订.xlsx"
        self._write_report(first)
        self._write_report(second)

        first_response = self.client.post("/api/report-uploads/register", headers={"Authorization": f"Bearer {token}"}, json={"source_path": str(first)})
        second_response = self.client.post("/api/report-uploads/register", headers={"Authorization": f"Bearer {token}"}, json={"source_path": str(second)})

        first_id = first_response.json()["id"]
        second_id = second_response.json()["id"]
        first_activate = self.client.post(f"/api/report-uploads/{first_id}/activate", headers={"Authorization": f"Bearer {token}"})
        second_activate = self.client.post(f"/api/report-uploads/{second_id}/activate", headers={"Authorization": f"Bearer {token}"})

        self.assertEqual(first_activate.status_code, 200)
        self.assertEqual(second_activate.status_code, 200)
        self.assertEqual(second_activate.json()["review_status"], "effective")

        uploads = self.client.get("/api/report-uploads", headers={"Authorization": f"Bearer {token}"}).json()
        effective = [item for item in uploads if item["review_status"] == "effective"]
        superseded = [item for item in uploads if item["review_status"] == "superseded"]
        self.assertEqual([item["id"] for item in effective], [second_id])
        self.assertEqual([item["id"] for item in superseded], [first_id])
        active_files = list(settings.reports_dir.glob("*.xlsx"))
        self.assertEqual(len(active_files), 1)
        self.assertIn("修订", active_files[0].name)
        self.assertEqual(ReportScanner(settings.reports_dir).scan().summary.duplicate_periods, [])

    def test_activate_upload_materializes_report_and_refreshes_snapshots(self) -> None:
        token = self._login_owner()
        source = Path(self.tmpdir.name) / "26年11月报表.xlsx"
        self._write_report(source)

        upload_response = self.client.post(
            "/api/report-uploads/register",
            headers={"Authorization": f"Bearer {token}"},
            json={"source_path": str(source)},
        )
        upload_id = upload_response.json()["id"]

        response = self.client.post(f"/api/report-uploads/{upload_id}/activate", headers={"Authorization": f"Bearer {token}"})

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["review_status"], "effective")
        materialized_files = list(settings.reports_dir.glob("*.xlsx"))
        self.assertEqual(len(materialized_files), 1)
        self.assertIn("26年11月报表", materialized_files[0].name)

        latest_snapshot = MetricSnapshotStore(settings.db_path).load_latest()
        self.assertIsNotNone(latest_snapshot)
        self.assertEqual(latest_snapshot.summary.latest_period, "2026-11")

        insight_snapshot = BusinessInsightSnapshotStore(settings.db_path).load("2026-11")
        self.assertIsNotNone(insight_snapshot)
        self.assertEqual(insight_snapshot.period_key, "2026-11")

    def test_readonly_role_cannot_register_report_upload(self) -> None:
        readonly = ReportUploadStore(settings.db_path)
        self.assertEqual(readonly.list_uploads(), [])

        source = Path(self.tmpdir.name) / "26年9月报表.xlsx"
        self._write_report(source)
        response = self.client.post("/api/report-uploads/register", json={"source_path": str(source)})

        self.assertEqual(response.status_code, 401)

    @staticmethod
    def _write_report(path: Path) -> None:
        workbook = ReportIngestionTest._build_workbook()
        workbook.save(path)

    @staticmethod
    def _build_report_bytes() -> bytes:
        buffer = BytesIO()
        workbook = ReportIngestionTest._build_workbook()
        workbook.save(buffer)
        return buffer.getvalue()

    @staticmethod
    def _build_workbook() -> Workbook:
        workbook = Workbook()
        profit = workbook.active
        profit.title = "利润表"
        profit.append(["利润表"])
        profit.append(["项目名称", "本期金额", "本年金额"])
        profit.append(["一、营业收入", 100, 100])
        profit.append(["减：营业成本", 60, 60])
        profit.append(["三、营业利润", 20, 20])
        profit.append(["四、利润总额", 20, 20])
        profit.append(["五、净利润", 18, 18])
        balance = workbook.create_sheet("资产负债表")
        balance.append(["资产", "行次", "期初数", "期末数", "负债和所有者权益", "行次", "期初数", "期末数"])
        balance.append(["货币资金", "", 0, 100, "短期借款", "", 0, 20])
        balance.append(["存货", "", 0, 50, "应付账款", "", 0, 30])
        balance.append(["流动资产合计", "", 0, 150, "流动负债合计", "", 0, 50])
        balance.append(["资产总计", "", 0, 200, "负债合计", "", 0, 80])
        balance.append(["", "", "", "", "所有者权益合计", "", 0, 120])
        return workbook


if __name__ == "__main__":
    unittest.main()
