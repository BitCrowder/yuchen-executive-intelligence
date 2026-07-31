from __future__ import annotations

import hashlib
import re
from collections import Counter
from datetime import datetime
from pathlib import Path
from typing import Iterable

import openpyxl

from app.schemas.reports import (
    DataQualityIssue,
    EvidenceStatus,
    ReportDataSourceDiagnostics,
    ReportFile,
    ReportReadStatus,
    ReportScanResponse,
    ReportScanSummary,
    SheetInfo,
)


REPORT_FILE_PATTERN = re.compile(r"(?P<year>\d{2}|\d{4})年(?P<month>\d{1,2})月.*报表", re.IGNORECASE)
SUPPORTED_SUFFIXES = {".xlsx", ".xlsm"}
BACKUP_DIR_MARKERS = {"恢复备份", "已被上传版本替换"}
PROFIT_KEYWORDS = ("利润表", "营业收入", "营业成本", "营业利润", "利润总额", "净利润")
BALANCE_KEYWORDS = ("资产负债表", "货币资金", "流动资产", "资产总计", "流动负债", "负债合计", "所有者权益")
MAX_REASONABLE_COLUMNS = 256

class ReportScanner:
    def __init__(self, reports_dir: Path) -> None:
        self.reports_dir = reports_dir.expanduser().resolve()

    def scan(self) -> ReportScanResponse:
        scanned_at = datetime.now()
        data_source_status, data_source_message = self._data_source_state()
        files, ignored_counts, discovered_files = self._discover_files()
        reports = [self._scan_file(path) for path in files]
        periods = sorted({report.period_key for report in reports if report.period_key})
        duplicate_periods = self._duplicate_periods(reports)
        if duplicate_periods:
            duplicate_set = set(duplicate_periods)
            for report in reports:
                if report.period_key in duplicate_set:
                    report.quality_issues.append(
                        DataQualityIssue(
                            code="duplicate_period",
                            severity="warning",
                            message=f"{report.period_key} 存在多个报表文件。",
                            next_action="请确认是否为重复版本；后续指标解析会要求选择主版本或设置优先级。",
                        )
                    )
                    report.issue_count = len(report.quality_issues)
                    report.status_label = self._status_label(report.read_status, report.quality_issues)
                    report.is_complete = self._is_complete(report)
        partial_files = sum(1 for report in reports if report.quality_issues and report.read_status == ReportReadStatus.OK)
        issue_counts = Counter(issue.code for report in reports for issue in report.quality_issues)
        summary = ReportScanSummary(
            reports_dir=self.reports_dir,
            data_source_status=data_source_status,
            data_source_message=data_source_message,
            discovered_files=discovered_files,
            ignored_files=sum(ignored_counts.values()),
            ignored_by_reason=dict(sorted(ignored_counts.items())),
            total_files=len(reports),
            ok_files=sum(1 for report in reports if report.read_status == ReportReadStatus.OK),
            failed_files=sum(1 for report in reports if report.read_status == ReportReadStatus.PARSE_FAILED),
            complete_files=sum(1 for report in reports if report.is_complete),
            partial_files=partial_files,
            missing_period_files=sum(1 for report in reports if report.period_status == EvidenceStatus.MISSING),
            duplicate_periods=duplicate_periods,
            periods=periods,
            first_period=periods[0] if periods else None,
            latest_period=periods[-1] if periods else None,
            issue_counts=dict(sorted(issue_counts.items())),
            scanned_at=scanned_at,
        )
        return ReportScanResponse(summary=summary, reports=reports)

    def diagnostics(self) -> ReportDataSourceDiagnostics:
        scan = self.scan()
        return ReportDataSourceDiagnostics(
            reports_dir=self.reports_dir,
            data_source_status=scan.summary.data_source_status,
            data_source_message=scan.summary.data_source_message,
            supported_suffixes=sorted(SUPPORTED_SUFFIXES),
            included_files=scan.summary.total_files,
            ignored_files=scan.summary.ignored_files,
            ignored_by_reason=scan.summary.ignored_by_reason,
            scan_rules=[
                "递归扫描 REPORTS_DIR 下的文件。",
                "只纳入 .xlsx / .xlsm 文件。",
                "跳过隐藏文件、Excel 临时文件和恢复备份目录。",
                "只纳入文件名包含“报表”的 Excel 文件。",
                "从文件名识别 2 位或 4 位年份与月份。",
            ],
            latest_period=scan.summary.latest_period,
            scanned_at=scan.summary.scanned_at,
        )

    def _iter_report_files(self) -> list[Path]:
        files, _, _ = self._discover_files()
        return files

    def _discover_files(self) -> tuple[list[Path], Counter[str], int]:
        ignored_counts: Counter[str] = Counter()
        if not self.reports_dir.exists() or not self.reports_dir.is_dir():
            return [], ignored_counts, 0
        candidates: list[Path] = []
        discovered_files = 0
        for path in self.reports_dir.rglob("*"):
            if not path.is_file():
                continue
            discovered_files += 1
            if BACKUP_DIR_MARKERS.intersection(path.parts):
                ignored_counts["backup_dir"] += 1
                continue
            if any(part.startswith(".") for part in path.relative_to(self.reports_dir).parts):
                ignored_counts["hidden_path"] += 1
                continue
            if path.name.startswith(("~$", ".~", ".")):
                ignored_counts["temporary_file"] += 1
                continue
            if path.suffix.lower() not in SUPPORTED_SUFFIXES:
                ignored_counts["unsupported_suffix"] += 1
                continue
            if "报表" not in path.name:
                ignored_counts["non_report_name"] += 1
                continue
            candidates.append(path)
        return sorted(candidates, key=lambda item: self._sort_key(item.name)), ignored_counts, discovered_files

    def _scan_file(self, path: Path) -> ReportFile:
        year, month, period_status = self._extract_period(path.name)
        issues: list[DataQualityIssue] = []
        if period_status == EvidenceStatus.MISSING:
            issues.append(
                DataQualityIssue(
                    code="missing_period",
                    severity="warning",
                    message="文件名中没有识别到明确年月。",
                    next_action="请检查文件名是否包含类似 26年5月 的年月信息。",
                )
            )
        elif period_status == EvidenceStatus.MANUAL_REVIEW_REQUIRED:
            issues.append(
                DataQualityIssue(
                    code="invalid_period",
                    severity="warning",
                    message="文件名中的月份超出 1-12 范围。",
                    next_action="请检查文件名月份是否录入错误，修正后重新扫描。",
                )
            )

        sheets: list[SheetInfo] = []
        read_status = ReportReadStatus.OK
        error: str | None = None
        profit_status = EvidenceStatus.MISSING
        balance_status = EvidenceStatus.MISSING

        try:
            workbook = openpyxl.load_workbook(path, read_only=True, data_only=True)
            for worksheet in workbook.worksheets:
                sheet_info = self._inspect_sheet(worksheet)
                role = sheet_info.role
                if role == "profit" and profit_status != EvidenceStatus.CONFIRMED:
                    profit_status = EvidenceStatus.CONFIRMED
                if role == "balance_sheet" and balance_status != EvidenceStatus.CONFIRMED:
                    balance_status = EvidenceStatus.CONFIRMED
                sheets.append(sheet_info)
            workbook.close()
        except Exception as exc:
            read_status = ReportReadStatus.PARSE_FAILED
            error = str(exc)
            issues.append(
                DataQualityIssue(
                    code="parse_failed",
                    severity="critical",
                    message="Excel 文件无法读取。",
                    next_action="请尝试用 Excel 打开并另存为新的 .xlsx 文件，或交给系统修复工具处理。",
                )
            )

        if read_status == ReportReadStatus.OK:
            if profit_status == EvidenceStatus.MISSING:
                issues.append(
                    DataQualityIssue(
                        code="missing_profit_sheet",
                        severity="critical",
                        message="未命中利润表工作表。",
                        next_action="请确认工作表名称或后续在指标映射中增加识别规则。",
                    )
                )
            if balance_status == EvidenceStatus.MISSING:
                issues.append(
                    DataQualityIssue(
                        code="missing_balance_sheet",
                        severity="warning",
                        message="未命中资产负债表工作表。",
                        next_action="如该月份确实缺少资产负债表，数据中心会标记为部分可用；否则请补充报表。",
                    )
                )
            oversized_sheets = [sheet.name for sheet in sheets if sheet.is_oversized]
            if oversized_sheets:
                issues.append(
                    DataQualityIssue(
                        code="oversized_sheet_range",
                        severity="info",
                        message=f"{len(oversized_sheets)} 张工作表存在异常大列范围。",
                        next_action="当前只作为质量提示；后续指标解析会按有效科目读取，避免遍历无效空列。",
                    )
                )

        period_key = f"{year:04d}-{month:02d}" if year and month and period_status == EvidenceStatus.CONFIRMED else None
        status_label = self._status_label(read_status, issues)
        stat = path.stat()
        is_complete = read_status == ReportReadStatus.OK and profit_status == EvidenceStatus.CONFIRMED and balance_status == EvidenceStatus.CONFIRMED
        return ReportFile(
            file_name=path.name,
            relative_path=str(path.relative_to(self.reports_dir)),
            absolute_path=path,
            suffix=path.suffix.lower(),
            size_bytes=stat.st_size,
            modified_at=datetime.fromtimestamp(stat.st_mtime),
            sha256=self._sha256(path),
            year=year,
            month=month,
            period_key=period_key,
            period_status=period_status,
            read_status=read_status,
            status_label=status_label,
            profit_sheet_status=profit_status,
            balance_sheet_status=balance_status,
            sheets=sheets,
            quality_issues=issues,
            issue_count=len(issues),
            is_complete=is_complete,
            error=error,
        )

    @staticmethod
    def _extract_period(file_name: str) -> tuple[int | None, int | None, EvidenceStatus]:
        match = REPORT_FILE_PATTERN.search(file_name)
        if not match:
            return None, None, EvidenceStatus.MISSING
        year_value = int(match.group("year"))
        year = 2000 + year_value if year_value < 100 else year_value
        month = int(match.group("month"))
        if 1 <= month <= 12:
            return year, month, EvidenceStatus.CONFIRMED
        return year, month, EvidenceStatus.MANUAL_REVIEW_REQUIRED

    def _inspect_sheet(self, worksheet) -> SheetInfo:
        title = self._compact_text(worksheet.title)
        values = tuple(self._sample_sheet_values(worksheet))
        evidence: list[str] = []

        if "资产负债" in title:
            evidence.append("工作表名称包含资产负债")
            role = "balance_sheet"
            role_status = EvidenceStatus.CONFIRMED
        elif "利润" in title:
            evidence.append("工作表名称包含利润")
            role = "profit"
            role_status = EvidenceStatus.CONFIRMED
        else:
            profit_hits = self._keyword_hits(values, PROFIT_KEYWORDS)
            balance_hits = self._keyword_hits(values, BALANCE_KEYWORDS)
            if len(balance_hits) >= 3:
                evidence.extend([f"命中科目：{item}" for item in balance_hits[:4]])
                role = "balance_sheet"
                role_status = EvidenceStatus.CANDIDATE
            elif len(profit_hits) >= 3:
                evidence.extend([f"命中科目：{item}" for item in profit_hits[:4]])
                role = "profit"
                role_status = EvidenceStatus.CANDIDATE
            elif profit_hits or balance_hits or any(token in title for token in ("sheet", "工作表")):
                evidence.extend([f"候选科目：{item}" for item in (profit_hits + balance_hits)[:3]])
                if not evidence:
                    evidence.append("通用工作表名称，需后续科目确认")
                role = "candidate"
                role_status = EvidenceStatus.CANDIDATE
            else:
                role = "ignored"
                role_status = EvidenceStatus.MISSING

        if not evidence and role == "ignored":
            evidence.append("未命中报表名称或关键科目")

        return SheetInfo(
            name=worksheet.title,
            rows=worksheet.max_row,
            cols=worksheet.max_column,
            role=role,
            role_status=role_status,
            evidence=evidence,
            is_oversized=worksheet.max_column > MAX_REASONABLE_COLUMNS,
        )

    @staticmethod
    def _sample_sheet_values(worksheet) -> Iterable[str]:
        max_row = min(worksheet.max_row or 0, 40)
        max_col = min(worksheet.max_column or 0, 12)
        if max_row <= 0 or max_col <= 0:
            return ()
        values: list[str] = []
        for row in worksheet.iter_rows(min_row=1, max_row=max_row, min_col=1, max_col=max_col, values_only=True):
            for cell in row:
                compact = ReportScanner._compact_text(cell)
                if compact:
                    values.append(compact)
        return values

    @staticmethod
    def _keyword_hits(values: Iterable[str], keywords: tuple[str, ...]) -> list[str]:
        hits: list[str] = []
        for keyword in keywords:
            compact_keyword = ReportScanner._compact_text(keyword)
            if any(compact_keyword in value for value in values):
                hits.append(keyword)
        return hits

    @staticmethod
    def _compact_text(value: object) -> str:
        return re.sub(r"\s+", "", str(value or "")).lower()

    @staticmethod
    def _sha256(path: Path) -> str:
        digest = hashlib.sha256()
        with path.open("rb") as handle:
            for chunk in iter(lambda: handle.read(1024 * 1024), b""):
                digest.update(chunk)
        return digest.hexdigest()

    @staticmethod
    def _status_label(read_status: ReportReadStatus, issues: list[DataQualityIssue]) -> str:
        if read_status == ReportReadStatus.PARSE_FAILED:
            return "读取失败"
        if any(issue.severity == "critical" for issue in issues):
            return "需处理"
        if issues:
            return "部分可用"
        return "正常"

    @staticmethod
    def _sort_key(file_name: str) -> tuple[int, int, str]:
        year, month, _ = ReportScanner._extract_period(file_name)
        return (year or 9999, month or 99, file_name)

    def _data_source_state(self) -> tuple[str, str]:
        if not self.reports_dir.exists():
            return "missing", "报表目录不存在，请检查 REPORTS_DIR 配置。"
        if not self.reports_dir.is_dir():
            return "invalid", "REPORTS_DIR 指向的不是文件夹。"
        return "ok", "报表目录可访问。"

    @staticmethod
    def _duplicate_periods(reports: list[ReportFile]) -> list[str]:
        counts = Counter(report.period_key for report in reports if report.period_key)
        return sorted(period for period, count in counts.items() if count > 1)

    @staticmethod
    def _is_complete(report: ReportFile) -> bool:
        return (
            report.read_status == ReportReadStatus.OK
            and report.profit_sheet_status == EvidenceStatus.CONFIRMED
            and report.balance_sheet_status == EvidenceStatus.CONFIRMED
            and not any(issue.severity == "critical" for issue in report.quality_issues)
        )
