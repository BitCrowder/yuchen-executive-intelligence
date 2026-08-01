import tempfile
import unittest
from pathlib import Path

import openpyxl
from fastapi.testclient import TestClient

from app.main import app
from app.services.reports.table_lens import StatementTableLensBuilder


class StatementTableLensBuilderTest(unittest.TestCase):
    def setUp(self) -> None:
        self.reports_dir = Path(__file__).resolve().parents[3] / "demo_reports"

    def test_builds_rows_from_profit_and_balance_sheets(self) -> None:
        response = StatementTableLensBuilder(self.reports_dir).build()

        self.assertGreater(response.summary.total_rows, 800)
        self.assertEqual(response.summary.latest_period, "2026-06")
        self.assertEqual(response.summary.years, [2023, 2024, 2025, 2026])
        self.assertEqual(response.summary.entity_name, "昱辰精密制造股份有限公司")
        self.assertGreater(response.summary.profit_rows, 200)
        self.assertGreater(response.summary.balance_rows, 300)

        revenue = next(row for row in response.rows if row.period_key == "2026-06" and row.item_label == "营业收入")
        self.assertEqual(revenue.statement_type, "profit")
        self.assertAlmostEqual(revenue.amount or 0, 9435237.39, places=2)
        self.assertAlmostEqual(revenue.ytd_amount or 0, 48746452.97, places=2)
        self.assertIn("利润表", revenue.source_ref)

        cash = next(row for row in response.rows if row.period_key == "2026-06" and row.item_label == "货币资金")
        self.assertEqual(cash.statement_type, "balance_sheet")
        self.assertEqual(cash.side, "资产")
        self.assertAlmostEqual(cash.amount or 0, 16977870.18, places=2)
        self.assertAlmostEqual(cash.opening_amount or 0, 14879533.59, places=2)

    def test_profit_parser_uses_month_specific_current_column(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            reports_dir = Path(temp_dir)
            workbook = openpyxl.Workbook()
            sheet = workbook.active
            sheet.title = "23年02月利润表"
            sheet.append(["利润表", None, None, None])
            sheet.append(["项目名称", "1月本期金额", "2月本期金额", "累计数"])
            sheet.append(["一、营业收入", 100, 220, 320])
            sheet.append(["减:营业成本", 40, 90, 130])
            workbook.save(reports_dir / "23年2月报表.xlsx")

            response = StatementTableLensBuilder(reports_dir).build()
            revenue = next(row for row in response.rows if row.item_label == "营业收入")
            self.assertEqual(revenue.period_key, "2023-02")
            self.assertEqual(revenue.amount, 220)
            self.assertEqual(revenue.ytd_amount, 320)

    def test_endpoint_returns_statement_lens_payload(self) -> None:
        client = TestClient(app)
        response = client.get("/api/statement-tables/lens")

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertGreater(payload["summary"]["total_rows"], 800)
        self.assertTrue(any(column["key"] == "amount" for column in payload["columns"]))
        self.assertTrue(any(row["item_label"] == "营业收入" for row in payload["rows"]))


if __name__ == "__main__":
    unittest.main()
