import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import app
from app.services.system_store import SystemStore


class ActionCenterTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        self.original_db_path = settings.db_path
        settings.db_path = Path(self.tmpdir.name) / "actions.db"
        self.client = TestClient(app)

    def tearDown(self) -> None:
        settings.db_path = self.original_db_path
        self.tmpdir.cleanup()

    def test_action_center_returns_evidence_backed_action_items(self) -> None:
        response = self.client.get("/api/actions/center")

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["period_key"], "2026-06")
        self.assertGreater(payload["summary"]["total"], 0)
        self.assertGreaterEqual(payload["summary"]["p0_count"], 1)
        first = payload["items"][0]
        self.assertIn(first["priority"], {"P0", "P1", "P2"})
        self.assertIn(first["source"], {"risk", "insight", "data_quality"})
        self.assertTrue(first["title"])
        self.assertTrue(first["owner_suggestion"])
        self.assertTrue(first["due_label"])
        self.assertTrue(first["evidence"])
        self.assertTrue(first["next_action"])

    def test_owner_can_update_action_status_and_center_reflects_persisted_state(self) -> None:
        token = SystemStore(settings.db_path).create_session("owner_admin", "老板").token
        center = self.client.get("/api/actions/center").json()
        action_id = center["items"][0]["id"]

        response = self.client.patch(
            f"/api/actions/items/{action_id}",
            headers={"Authorization": f"Bearer {token}"},
            json={
                "status": "in_progress",
                "owner": "财务负责人",
                "due_date": "2026-07-15",
                "review_note": "先排短期现金压力。",
            },
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "in_progress")
        refreshed = self.client.get("/api/actions/center").json()
        updated = next(item for item in refreshed["items"] if item["id"] == action_id)
        self.assertEqual(updated["owner"], "财务负责人")
        self.assertEqual(updated["due_date"], "2026-07-15")
        self.assertEqual(updated["review_note"], "先排短期现金压力。")
        self.assertEqual(updated["status"], "in_progress")

    def test_owner_can_create_manual_action_item(self) -> None:
        token = SystemStore(settings.db_path).create_session("owner_admin", "老板").token

        response = self.client.post(
            "/api/actions/items",
            headers={"Authorization": f"Bearer {token}"},
            json={
                "title": "复盘现金回款节奏",
                "period_key": "2026-06",
                "priority": "P0",
                "owner": "财务负责人",
                "due_date": "2026-07-20",
                "evidence": "现金余额低于安全线，需要人工跟进。",
                "next_action": "财务列出未来四周回款和付款计划。",
            },
        )

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["source"], "manual")
        self.assertEqual(payload["status"], "suggested")
        self.assertEqual(payload["owner"], "财务负责人")
        refreshed = self.client.get("/api/actions/center").json()
        manual = [item for item in refreshed["items"] if item["id"] == payload["id"]]
        self.assertEqual(len(manual), 1)
        self.assertEqual(manual[0]["title"], "复盘现金回款节奏")


if __name__ == "__main__":
    unittest.main()
