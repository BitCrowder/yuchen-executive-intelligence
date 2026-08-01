from __future__ import annotations

import re
from collections import Counter
from datetime import datetime
from pathlib import Path
from typing import Any

import openpyxl
from openpyxl.utils import get_column_letter

from app.schemas.reports import ReportReadStatus
from app.schemas.table_lens import (
    StatementTableColumn,
    StatementTableLensResponse,
    StatementTableRow,
    StatementTableSummary,
)
from app.services.reports.scanner import ReportScanner


SKIP_LABEL_TOKENS = ("项目名称", "资产", "负债及所有者权益", "行次", "单位", "利润表", "资产负债表")


class StatementTableLensBuilder:
    def __init__(self, reports_dir: Path) -> None:
        self.reports_dir = reports_dir.expanduser().resolve()

    def build(self) -> StatementTableLensResponse:
        scan = ReportScanner(self.reports_dir).scan()
        rows: list[StatementTableRow] = []
        entity_names: Counter[str] = Counter()
        for report in scan.reports:
            if report.read_status != ReportReadStatus.OK or not report.period_key or not report.year or not report.month:
                continue
            try:
                workbook = openpyxl.load_workbook(report.absolute_path, read_only=True, data_only=True)
                for sheet_info in report.sheets:
                    if sheet_info.role not in {"profit", "balance_sheet"} or sheet_info.name not in workbook.sheetnames:
                        continue
                    sheet = workbook[sheet_info.name]
                    entity = self._read_entity_name(sheet)
                    if entity:
                        entity_names[entity] += 1
                    if sheet_info.role == "profit":
                        rows.extend(self._parse_profit_sheet(sheet, report))
                    else:
                        rows.extend(self._parse_balance_sheet(sheet, report))
                workbook.close()
            except Exception:
                continue

        rows.sort(key=lambda item: (item.period_key, item.statement_type, item.sheet_name, item.row_index, item.side or "", item.item_label))
        periods = sorted({row.period_key for row in rows})
        years = sorted({row.year for row in rows})
        statement_counts = Counter(row.statement_type for row in rows)
        return StatementTableLensResponse(
            summary=StatementTableSummary(
                entity_name=entity_names.most_common(1)[0][0] if entity_names else None,
                total_rows=len(rows),
                total_periods=len(periods),
                years=years,
                periods=periods,
                latest_period=periods[-1] if periods else None,
                profit_rows=statement_counts["profit"],
                balance_rows=statement_counts["balance_sheet"],
                scanned_at=datetime.now(),
                notes=[
                    "利润表优先按当前月份本期金额识别，兼容“本期金额”“本年金额”“累计数”和“上期金额”。",
                    "资产负债表按左右两栏解析，取每栏右侧期末数作为当前金额，保留期初/上年期末数用于对比。",
                    "金额单位保持 Excel 原始元，前端默认按万元展示。",
                ],
            ),
            columns=[
                StatementTableColumn(key="amount", label="当前金额"),
                StatementTableColumn(key="ytd_amount", label="累计金额"),
                StatementTableColumn(key="opening_amount", label="期初/上年期末"),
                StatementTableColumn(key="prior_amount", label="上期金额"),
            ],
            rows=rows,
        )

    def _parse_profit_sheet(self, worksheet: Any, report: Any) -> list[StatementTableRow]:
        header_row, headers = self._find_profit_header(worksheet)
        amount_col = self._choose_profit_amount_column(headers, report.month)
        ytd_col = self._find_header_column(headers, ("本年", "累计"))
        prior_col = self._find_header_column(headers, ("上期", "同期"))
        if amount_col is None:
            return []

        rows: list[StatementTableRow] = []
        for row_index, row in enumerate(worksheet.iter_rows(min_row=header_row + 1, values_only=True), start=header_row + 1):
            label = self._clean_label(row[0] if row else None)
            if not self._is_statement_label(label):
                continue
            amount = self._to_float(self._value_at(row, amount_col))
            ytd_amount = self._to_float(self._value_at(row, ytd_col))
            prior_amount = self._to_float(self._value_at(row, prior_col))
            if amount is None and ytd_amount is None and prior_amount is None:
                continue
            rows.append(
                StatementTableRow(
                    id=f"{report.period_key}|profit|{worksheet.title}|{row_index}|{label}",
                    period_key=report.period_key,
                    year=report.year,
                    month=report.month,
                    file_name=report.file_name,
                    sheet_name=worksheet.title,
                    statement_type="profit",
                    statement_label="利润表",
                    row_index=row_index,
                    item_label=label,
                    amount=amount,
                    ytd_amount=ytd_amount,
                    prior_amount=prior_amount,
                    source_ref=f"{report.file_name} / {worksheet.title}!{get_column_letter(amount_col + 1)}{row_index}",
                )
            )
        return rows

    def _parse_balance_sheet(self, worksheet: Any, report: Any) -> list[StatementTableRow]:
        header_row = self._find_balance_header(worksheet)
        header = [self._compact_text(value) for value in next(worksheet.iter_rows(min_row=header_row, max_row=header_row, values_only=True), ())]
        left_opening, left_amount = self._choose_balance_columns(header, 0, 4)
        right_opening, right_amount = self._choose_balance_columns(header, 4, 8)
        rows: list[StatementTableRow] = []
        for row_index, row in enumerate(worksheet.iter_rows(min_row=header_row + 1, values_only=True), start=header_row + 1):
            rows.extend(self._balance_row_from_side(row, report, worksheet.title, row_index, "asset", 0, left_opening, left_amount))
            rows.extend(self._balance_row_from_side(row, report, worksheet.title, row_index, "liability_equity", 4, right_opening, right_amount))
        return rows

    def _balance_row_from_side(
        self,
        row: tuple[Any, ...],
        report: Any,
        sheet_name: str,
        row_index: int,
        side: str,
        label_col: int,
        opening_col: int | None,
        amount_col: int | None,
    ) -> list[StatementTableRow]:
        if amount_col is None:
            return []
        label = self._clean_label(self._value_at(row, label_col))
        if not self._is_statement_label(label):
            return []
        amount = self._to_float(self._value_at(row, amount_col))
        opening = self._to_float(self._value_at(row, opening_col))
        if amount is None and opening is None:
            return []
        side_label = "资产" if side == "asset" else "负债及权益"
        return [
            StatementTableRow(
                id=f"{report.period_key}|balance|{sheet_name}|{row_index}|{side}|{label}",
                period_key=report.period_key,
                year=report.year,
                month=report.month,
                file_name=report.file_name,
                sheet_name=sheet_name,
                statement_type="balance_sheet",
                statement_label="资产负债表",
                side=side_label,
                row_index=row_index,
                item_label=label,
                amount=amount,
                opening_amount=opening,
                source_ref=f"{report.file_name} / {sheet_name}!{get_column_letter(amount_col + 1)}{row_index}",
            )
        ]

    def _read_entity_name(self, worksheet: Any) -> str | None:
        """报表抬头里的编制单位才是真正的会计主体，页面和导出都应该照抄它。"""
        for row in worksheet.iter_rows(min_row=1, max_row=min(6, worksheet.max_row or 6), values_only=True):
            for value in row or ():
                text = str(value or "").strip()
                match = re.search(r"编制单位[：:]\s*(.+)", text)
                if match:
                    entity = match.group(1).strip()
                    if entity:
                        return entity
        return None

    def _find_profit_header(self, worksheet: Any) -> tuple[int, list[str]]:
        for row_index, row in enumerate(worksheet.iter_rows(min_row=1, max_row=min(12, worksheet.max_row), values_only=True), start=1):
            headers = [self._compact_text(value) for value in row]
            if any("项目" in header for header in headers) and any(("本期" in header or "累计" in header or "本年" in header) for header in headers):
                return row_index, headers
        row = next(worksheet.iter_rows(min_row=1, max_row=1, values_only=True), ())
        return 1, [self._compact_text(value) for value in row]

    def _choose_profit_amount_column(self, headers: list[str], month: int) -> int | None:
        month_token = f"{month}月本期"
        for index, header in enumerate(headers):
            if month_token in header:
                return index
        for index, header in enumerate(headers):
            if "本期金额" in header:
                return index
        for index, header in enumerate(headers):
            if "本期" in header and "累计" not in header:
                return index
        return 1 if len(headers) > 1 else None

    def _find_balance_header(self, worksheet: Any) -> int:
        for row_index, row in enumerate(worksheet.iter_rows(min_row=1, max_row=min(12, worksheet.max_row), values_only=True), start=1):
            headers = [self._compact_text(value) for value in row]
            if "资产" in headers and any("负债" in header for header in headers):
                return row_index
        return 2

    def _choose_balance_columns(self, headers: list[str], start: int, stop: int) -> tuple[int | None, int | None]:
        candidates = [index for index in range(start, min(stop, len(headers))) if any(token in headers[index] for token in ("期末", "期初", "年初"))]
        if len(candidates) >= 2:
            return candidates[0], candidates[-1]
        if candidates:
            return None, candidates[-1]
        fallback_amount = stop - 1 if len(headers) >= stop else None
        fallback_opening = stop - 2 if len(headers) >= stop - 1 else None
        return fallback_opening, fallback_amount

    @staticmethod
    def _find_header_column(headers: list[str], tokens: tuple[str, ...]) -> int | None:
        for index, header in enumerate(headers):
            if any(token in header for token in tokens):
                return index
        return None

    @staticmethod
    def _value_at(row: tuple[Any, ...], index: int | None) -> Any:
        if index is None or index < 0 or index >= len(row):
            return None
        return row[index]

    @staticmethod
    def _clean_label(value: Any) -> str:
        text = str(value or "").replace("\u3000", " ").strip()
        text = re.sub(r"\s+", " ", text)
        text = re.sub(r"^[一二三四五六七八九十]+[、.．]", "", text)
        text = text.replace("减:", "").replace("减：", "").strip()
        return text

    @staticmethod
    def _compact_text(value: Any) -> str:
        return re.sub(r"\s+", "", str(value or "")).lower()

    @staticmethod
    def _is_statement_label(label: str) -> bool:
        if not label or len(label) < 2:
            return False
        if any(token in label for token in SKIP_LABEL_TOKENS):
            return False
        if re.fullmatch(r"\d+", label):
            return False
        return True

    @staticmethod
    def _to_float(value: Any) -> float | None:
        if value is None or value == "":
            return None
        if isinstance(value, (int, float)):
            return float(value)
        text = str(value).replace(",", "").replace("，", "").strip()
        if not text or text in {"-", "—"}:
            return None
        try:
            return float(text)
        except ValueError:
            return None
