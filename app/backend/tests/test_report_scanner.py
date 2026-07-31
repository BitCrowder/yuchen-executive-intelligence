import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from openpyxl import Workbook

from app.services.reports.scanner import ReportScanner


class ReportScannerTest(unittest.TestCase):
    def setUp(self) -> None:
        self.reports_dir = Path(__file__).resolve().parents[3] / "demo_reports"

    def test_scanner_reads_the_demo_report_folder(self) -> None:
        response = ReportScanner(self.reports_dir).scan()

        self.assertEqual(response.summary.data_source_status, "ok")
        self.assertEqual(response.summary.total_files, 42)
        self.assertEqual(response.summary.ok_files, 42)
        self.assertEqual(response.summary.failed_files, 0)
        self.assertEqual(response.summary.complete_files, 42)
        self.assertEqual(response.summary.partial_files, 0)
        self.assertEqual(response.summary.issue_counts, {})
        self.assertEqual(response.summary.duplicate_periods, [])
        self.assertEqual(response.summary.first_period, "2023-01")
        self.assertEqual(response.summary.latest_period, "2026-06")
        self.assertEqual(len(response.summary.periods), 42)

        june_2026 = next(
            report for report in response.reports if report.file_name == "2026年06月经营报表.xlsx"
        )
        self.assertEqual(june_2026.period_key, "2026-06")
        self.assertEqual(june_2026.read_status, "ok")
        self.assertEqual(june_2026.profit_sheet_status, "confirmed")
        self.assertEqual(june_2026.balance_sheet_status, "confirmed")
        self.assertTrue(june_2026.is_complete)
        self.assertEqual(june_2026.quality_issues, [])

    def test_reports_are_marked_partial_when_balance_sheet_is_missing(self) -> None:
        with TemporaryDirectory() as tmp:
            reports_dir = Path(tmp)
            workbook = Workbook()
            profit = workbook.active
            profit.title = "利润表"
            profit.append(["利润表"])
            profit.append(["项目", "本期金额", "本年累计金额"])
            profit.append(["一、营业收入", 100, 100])
            workbook.save(reports_dir / "2026年08月经营报表.xlsx")

            response = ReportScanner(reports_dir).scan()
            report = response.reports[0]

            self.assertEqual(report.read_status, "ok")
            self.assertEqual(report.profit_sheet_status, "confirmed")
            self.assertEqual(report.balance_sheet_status, "missing")
            self.assertFalse(report.is_complete)
            self.assertEqual(response.summary.partial_files, 1)
            self.assertTrue(any(issue.code == "missing_balance_sheet" for issue in report.quality_issues))

    def test_missing_report_folder_returns_actionable_empty_summary(self) -> None:
        response = ReportScanner(Path("/definitely/not/a/report/folder")).scan()

        self.assertEqual(response.summary.data_source_status, "missing")
        self.assertEqual(response.summary.total_files, 0)
        self.assertEqual(response.summary.discovered_files, 0)
        self.assertEqual(response.summary.ignored_files, 0)
        self.assertEqual(response.reports, [])

    def test_scan_summary_explains_ignored_files(self) -> None:
        with TemporaryDirectory() as tmp:
            reports_dir = Path(tmp)
            self._write_report(reports_dir / "26年8月报表.xlsx", profit_title="利润", balance_title="资产负债")
            self._write_report(reports_dir / "26年8月明细.xlsx", profit_title="利润", balance_title="资产负债")
            (reports_dir / "readme.txt").write_text("ignore", encoding="utf-8")
            (reports_dir / "~$26年8月报表.xlsx").write_text("temporary", encoding="utf-8")
            backup = reports_dir / "恢复备份"
            backup.mkdir()
            self._write_report(backup / "26年9月报表.xlsx", profit_title="利润", balance_title="资产负债")

            response = ReportScanner(reports_dir).scan()

            self.assertEqual(response.summary.total_files, 1)
            self.assertEqual(response.summary.discovered_files, 5)
            self.assertEqual(response.summary.ignored_files, 4)
            self.assertEqual(response.summary.ignored_by_reason["non_report_name"], 1)
            self.assertEqual(response.summary.ignored_by_reason["unsupported_suffix"], 1)
            self.assertEqual(response.summary.ignored_by_reason["temporary_file"], 1)
            self.assertEqual(response.summary.ignored_by_reason["backup_dir"], 1)

    def test_invalid_month_is_manual_review_required(self) -> None:
        with TemporaryDirectory() as tmp:
            reports_dir = Path(tmp)
            self._write_report(reports_dir / "26年13月报表.xlsx", profit_title="利润", balance_title="资产负债")

            response = ReportScanner(reports_dir).scan()
            report = response.reports[0]

            self.assertEqual(report.year, 2026)
            self.assertEqual(report.month, 13)
            self.assertIsNone(report.period_key)
            self.assertEqual(report.period_status, "manual_review_required")

    def test_data_source_diagnostics_describe_scan_rules(self) -> None:
        with TemporaryDirectory() as tmp:
            reports_dir = Path(tmp)
            self._write_report(reports_dir / "26年10月报表.xlsx", profit_title="利润", balance_title="资产负债")
            (reports_dir / "notes.csv").write_text("ignore", encoding="utf-8")

            diagnostics = ReportScanner(reports_dir).diagnostics()

            self.assertEqual(diagnostics.included_files, 1)
            self.assertEqual(diagnostics.ignored_files, 1)
            self.assertEqual(diagnostics.ignored_by_reason["unsupported_suffix"], 1)
            self.assertIn(".xlsx", diagnostics.supported_suffixes)
            self.assertIn(".xlsm", diagnostics.supported_suffixes)
            self.assertTrue(any("文件名包含" in rule for rule in diagnostics.scan_rules))

    def test_content_based_sheet_detection_and_duplicate_periods(self) -> None:
        with TemporaryDirectory() as tmp:
            reports_dir = Path(tmp)
            self._write_report(reports_dir / "26年6月报表.xlsx", profit_title="Sheet1", balance_title="Sheet2")
            self._write_report(reports_dir / "26年6月报表-副本.xlsx", profit_title="利润", balance_title="资产负债")

            response = ReportScanner(reports_dir).scan()

            self.assertEqual(response.summary.total_files, 2)
            self.assertEqual(response.summary.duplicate_periods, ["2026-06"])
            first = response.reports[0]
            self.assertEqual(first.profit_sheet_status, "confirmed")
            self.assertEqual(first.balance_sheet_status, "confirmed")
            self.assertTrue(any(sheet.role == "profit" for sheet in first.sheets))
            self.assertTrue(any(sheet.role == "balance_sheet" for sheet in first.sheets))
            self.assertTrue(any(issue.code == "duplicate_period" for issue in first.quality_issues))

    def test_corrupt_workbook_is_marked_parse_failed(self) -> None:
        with TemporaryDirectory() as tmp:
            reports_dir = Path(tmp)
            (reports_dir / "26年7月报表.xlsx").write_text("not an excel file", encoding="utf-8")

            response = ReportScanner(reports_dir).scan()

            self.assertEqual(response.summary.failed_files, 1)
            report = response.reports[0]
            self.assertEqual(report.read_status, "parse_failed")
            self.assertEqual(report.status_label, "读取失败")
            self.assertTrue(any(issue.code == "parse_failed" for issue in report.quality_issues))

    @staticmethod
    def _write_report(path: Path, profit_title: str, balance_title: str) -> None:
        workbook = Workbook()
        profit = workbook.active
        profit.title = profit_title
        profit.append(["利润表"])
        profit.append(["项目名称", "本期金额", "本年金额"])
        profit.append(["一、营业收入", 100, 100])
        profit.append(["减：营业成本", 60, 60])
        profit.append(["三、营业利润", 20, 20])
        profit.append(["四、利润总额", 20, 20])
        profit.append(["五、净利润", 18, 18])

        balance = workbook.create_sheet(balance_title)
        balance.append(["资产负债表"])
        balance.append(["资产", "行次", "期初数", "期末数", "负债及所有者权益", "行次", "期初数", "期末数"])
        balance.append(["货币资金", 1, 0, 100, "流动负债合计", 40, 0, 20])
        balance.append(["流动资产合计", 20, 0, 300, "负债合计", 50, 0, 120])
        balance.append(["资产总计", 30, 0, 500, "所有者权益合计", 60, 0, 380])

        workbook.save(path)


if __name__ == "__main__":
    unittest.main()
