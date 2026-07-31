import tempfile
import unittest
from io import BytesIO
from pathlib import Path

from fastapi.testclient import TestClient
from openpyxl import load_workbook

from app.core.config import settings
from app.main import app
from app.services.system_store import SystemStore


class AuthSettingsExportsTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        self.original_db_path = settings.db_path
        settings.db_path = Path(self.tmpdir.name) / "test.db"
        self.client = TestClient(app)

    def tearDown(self) -> None:
        settings.db_path = self.original_db_path
        self.tmpdir.cleanup()

    def _login_owner(self) -> str:
        response = self.client.post("/api/auth/login", json={"username": settings.login_username, "password": settings.login_password})
        self.assertEqual(response.status_code, 200)
        return response.json()["token"]

    def _create_role_session(self, role: str) -> str:
        return SystemStore(settings.db_path).create_session(role, role).token

    def test_login_requires_account_password(self) -> None:
        wrong_response = self.client.post("/api/auth/login", json={"username": settings.login_username, "password": "wrong-password"})
        self.assertEqual(wrong_response.status_code, 401)

        response = self.client.post("/api/auth/login", json={"username": settings.login_username, "password": settings.login_password})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["user"]["role"], "owner_admin")

    def test_role_permissions_are_enforced_for_sensitive_routes(self) -> None:
        readonly_token = self._create_role_session("readonly_advisor")
        response = self.client.post("/api/reports/rescan", headers={"Authorization": f"Bearer {readonly_token}"})
        self.assertEqual(response.status_code, 403)

        owner_token = self._login_owner()
        response = self.client.post("/api/reports/rescan", headers={"Authorization": f"Bearer {owner_token}"})
        self.assertEqual(response.status_code, 200)

    def test_report_source_diagnostics_endpoint_is_public_readonly(self) -> None:
        response = self.client.get("/api/data-sources/reports/diagnostics")

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertIn(".xlsx", payload["supported_suffixes"])
        self.assertIn(".xlsm", payload["supported_suffixes"])
        self.assertGreaterEqual(payload["included_files"], 1)
        self.assertTrue(any("文件名包含" in rule for rule in payload["scan_rules"]))

    def test_owner_can_read_system_health_without_secret_values(self) -> None:
        owner_token = self._login_owner()

        response = self.client.get("/api/system/health", headers={"Authorization": f"Bearer {owner_token}"})

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertIn(payload["status"], {"ok", "degraded"})
        self.assertIn("database", payload["checks"])
        self.assertIn("reports_dir", payload["checks"])
        self.assertIn("snapshot", payload["checks"])
        self.assertIn("ai", payload["checks"])
        self.assertNotIn("ark_api_key", str(payload).lower())
        self.assertIn("generated_at", payload)

    def test_owner_can_persist_settings_and_export_report(self) -> None:
        owner_token = self._login_owner()
        headers = {"Authorization": f"Bearer {owner_token}"}

        settings_response = self.client.put(
            "/api/settings/management",
            headers=headers,
            json={
                "targets": {
                    "annual_revenue_target": 150000000,
                    "annual_profit_target": 10000000,
                    "gross_margin_target": 0.28,
                    "expense_ratio_target": 0.16,
                },
                "safety": {
                    "cash_floor": 18000000,
                    "inventory_ceiling": 30000000,
                    "debt_ratio_ceiling": 0.52,
                    "current_ratio_floor": 1.6,
                },
            },
        )
        self.assertEqual(settings_response.status_code, 200)
        self.assertEqual(settings_response.json()["targets"]["annual_revenue_target"], 150000000)
        self.assertEqual(settings_response.json()["updated_by"], "老板演示账号")

        get_response = self.client.get("/api/settings/management", headers=headers)
        self.assertEqual(get_response.status_code, 200)
        self.assertEqual(get_response.json()["safety"]["inventory_ceiling"], 30000000)

        export_response = self.client.post("/api/exports/management-report", headers=headers, json={"period_key": "2026-06"})
        self.assertEqual(export_response.status_code, 200)
        payload = export_response.json()
        self.assertGreater(payload["audit_id"], 0)
        self.assertIn("经营诊断报告", payload["file_name"])
        self.assertIn("经营概览", payload["content"])
        self.assertIn("指标快照", payload["content"])
        self.assertIn("经营洞察", payload["content"])
        self.assertIn("杜邦", payload["content"])

        audit_response = self.client.get("/api/exports/audit", headers=headers)
        self.assertEqual(audit_response.status_code, 200)
        audit_payload = audit_response.json()
        self.assertEqual(len(audit_payload), 1)
        self.assertEqual(audit_payload[0]["file_name"], payload["file_name"])

        audit_events_response = self.client.get("/api/audit/events", headers=headers)
        self.assertEqual(audit_events_response.status_code, 200)
        self.assertTrue(any(item["event_type"] == "export" for item in audit_events_response.json()))

    def test_owner_can_download_pdf_and_excel_management_report_templates(self) -> None:
        owner_token = self._login_owner()
        headers = {"Authorization": f"Bearer {owner_token}"}

        pdf_response = self.client.post(
            "/api/exports/management-report/file",
            headers=headers,
            json={"period_key": "2026-06", "format": "pdf"},
        )
        self.assertEqual(pdf_response.status_code, 200)
        self.assertEqual(pdf_response.headers["content-type"], "application/pdf")
        self.assertIn("filename*=UTF-8''", pdf_response.headers["content-disposition"])
        self.assertIn("2026-06.pdf", pdf_response.headers["content-disposition"])
        self.assertTrue(pdf_response.content.startswith(b"%PDF"))

        excel_response = self.client.post(
            "/api/exports/management-report/file",
            headers=headers,
            json={"period_key": "2026-06", "format": "excel"},
        )
        self.assertEqual(excel_response.status_code, 200)
        self.assertIn("spreadsheetml.sheet", excel_response.headers["content-type"])
        self.assertIn("filename*=UTF-8''", excel_response.headers["content-disposition"])
        self.assertIn("2026-06.xlsx", excel_response.headers["content-disposition"])
        workbook = load_workbook(BytesIO(excel_response.content), data_only=False)
        self.assertIn("经营概览", workbook.sheetnames)
        self.assertIn("核心指标", workbook.sheetnames)
        self.assertIn("经营洞察", workbook.sheetnames)
        self.assertEqual(workbook["经营概览"]["A1"].value, "2026-06 经营诊断报告")
        overview_labels = [workbook["经营概览"].cell(row_index, 1).value for row_index in range(1, 10)]
        self.assertIn("指标快照", overview_labels)

    def test_exported_numbers_come_from_the_same_metric_layer_as_the_dashboard(self) -> None:
        """页面、AI 和导出必须读同一套口径，任何一处自己重算迟早对不上。"""
        owner_token = self._login_owner()
        headers = {"Authorization": f"Bearer {owner_token}"}

        overview = self.client.get("/api/dashboard/overview", headers=headers).json()
        latest = overview["latest_metric"]
        period_key = overview["latest_period"]

        excel_response = self.client.post(
            "/api/exports/management-report/file",
            headers=headers,
            json={"period_key": period_key, "format": "excel"},
        )
        workbook = load_workbook(BytesIO(excel_response.content), data_only=False)
        metrics_sheet = workbook["核心指标"]
        exported = {
            metrics_sheet.cell(row_index, 1).value: metrics_sheet.cell(row_index, 2).value
            for row_index in range(1, metrics_sheet.max_row + 1)
        }

        self.assertEqual(exported["营收"], f"{latest['revenue']:,.2f}")
        self.assertEqual(exported["利润总额"], f"{latest['profit_total']:,.2f}")
        self.assertEqual(exported["现金"], f"{latest['cash']:,.2f}")
        self.assertEqual(exported["库存"], f"{latest['inventory']:,.2f}")
        self.assertEqual(exported["负债率"], f"{latest['debt_ratio'] * 100:.2f}%")

    def test_readonly_role_cannot_read_export_audit(self) -> None:
        readonly_token = self._create_role_session("readonly_advisor")
        response = self.client.get("/api/exports/audit", headers={"Authorization": f"Bearer {readonly_token}"})
        self.assertEqual(response.status_code, 403)

    def test_action_and_settings_changes_are_in_audit_events(self) -> None:
        owner_token = self._login_owner()
        headers = {"Authorization": f"Bearer {owner_token}"}

        settings_response = self.client.put(
            "/api/settings/management",
            headers=headers,
            json={
                "targets": {
                    "annual_revenue_target": 150000000,
                    "annual_profit_target": 10000000,
                    "gross_margin_target": 0.28,
                    "expense_ratio_target": 0.16,
                },
                "safety": {
                    "cash_floor": 18000000,
                    "inventory_ceiling": 30000000,
                    "debt_ratio_ceiling": 0.52,
                    "current_ratio_floor": 1.6,
                },
            },
        )
        self.assertEqual(settings_response.status_code, 200)
        action_id = self.client.get("/api/actions/center").json()["items"][0]["id"]
        action_response = self.client.patch(f"/api/actions/items/{action_id}", headers=headers, json={"status": "in_progress"})
        self.assertEqual(action_response.status_code, 200)

        response = self.client.get("/api/audit/events", headers=headers)

        self.assertEqual(response.status_code, 200)
        event_types = {item["event_type"] for item in response.json()}
        self.assertIn("settings", event_types)
        self.assertIn("action_item", event_types)

    def test_ai_diagnosis_stream_requires_auth_and_emits_sse_events(self) -> None:
        unauthenticated = self.client.post(
            "/api/ai/diagnosis/stream",
            json={"question": "23年到现在还有哪些月份的报表我还没录入？", "period_key": "2026-05", "messages": []},
        )
        self.assertEqual(unauthenticated.status_code, 401)

        owner_token = self._login_owner()
        response = self.client.post(
            "/api/ai/diagnosis/stream",
            headers={"Authorization": f"Bearer {owner_token}"},
            json={"question": "23年到现在还有哪些月份的报表我还没录入？", "period_key": "2026-05", "messages": []},
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["content-type"].split(";")[0], "text/event-stream")
        body = response.text
        self.assertIn("event: status", body)
        self.assertIn("event: delta", body)
        self.assertIn("event: final", body)
        self.assertIn("未录入月份", body)

    def test_ai_diagnosis_records_audit_summary(self) -> None:
        owner_token = self._login_owner()
        headers = {"Authorization": f"Bearer {owner_token}"}

        response = self.client.post(
            "/api/ai/diagnosis",
            headers=headers,
            json={"question": "负债率现在危险吗？", "period_key": "2026-06", "messages": []},
        )
        self.assertEqual(response.status_code, 200)

        runs_response = self.client.get("/api/ai/runs", headers=headers)

        self.assertEqual(runs_response.status_code, 200)
        runs = runs_response.json()
        self.assertGreaterEqual(len(runs), 1)
        latest = runs[0]
        self.assertEqual(latest["question"], "负债率现在危险吗？")
        self.assertEqual(latest["period_key"], "2026-06")
        self.assertIn(latest["mode"], {"external_model", "local_rules"})
        self.assertTrue(latest["output_summary"])

    def test_ai_provider_presets_are_public(self) -> None:
        response = self.client.get("/api/ai/providers")

        self.assertEqual(response.status_code, 200)
        presets = response.json()
        self.assertEqual(
            {preset["provider"] for preset in presets},
            {"openai", "volcengine_ark", "deepseek", "openai_compatible"},
        )
        for preset in presets:
            self.assertTrue(preset["label"])
            self.assertIn(preset["wire_api"], {"chat_completions", "responses"})

    def test_byok_api_key_never_reaches_storage_audit_or_responses(self) -> None:
        owner_token = self._login_owner()
        headers = {"Authorization": f"Bearer {owner_token}"}
        secret = "sk-byok-must-never-be-persisted-0001"

        response = self.client.post(
            "/api/ai/diagnosis",
            headers=headers,
            json={
                "question": "现金压力大吗？",
                "period_key": "2026-06",
                "messages": [],
                "ai_config": {
                    # 指向本地未监听端口，确保调用失败并走本地规则兜底。
                    "provider": "openai_compatible",
                    "model": "demo-model",
                    "api_key": secret,
                    "base_url": "http://127.0.0.1:9",
                    "timeout_seconds": 5,
                },
            },
        )

        self.assertEqual(response.status_code, 200)
        self.assertNotIn(secret, response.text)
        self.assertEqual(response.json()["mode"], "local_rules")

        runs_response = self.client.get("/api/ai/runs", headers=headers)
        self.assertNotIn(secret, runs_response.text)

        audit_response = self.client.get("/api/audit/events", headers=headers)
        if audit_response.status_code == 200:
            self.assertNotIn(secret, audit_response.text)

        database_bytes = settings.db_path.read_bytes() if settings.db_path.exists() else b""
        self.assertNotIn(secret.encode(), database_bytes)

    def test_byok_configuration_is_validated_before_any_call(self) -> None:
        owner_token = self._login_owner()
        headers = {"Authorization": f"Bearer {owner_token}"}

        response = self.client.post(
            "/api/ai/diagnosis",
            headers=headers,
            json={
                "question": "现金压力大吗？",
                "ai_config": {"provider": "deepseek", "model": "", "api_key": "sk-x"},
            },
        )

        self.assertEqual(response.status_code, 422)
        self.assertNotIn("sk-x", response.text)


if __name__ == "__main__":
    unittest.main()
