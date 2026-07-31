"""Writes the synthetic dataset out as month-by-month Excel workbooks.

The layout deliberately mirrors the shape of a real Chinese monthly reporting
pack, because it doubles as the reference fixture for the report scanner and the
metric extractor:

* 文件名 ``2023年01月经营报表.xlsx`` — 扫描器据此识别年月。
* 工作表 ``利润表``：A 列科目、B 列本期金额、C 列本年累计金额。
* 工作表 ``资产负债表``：A/D 列为资产科目与期末数，E/H 列为负债权益科目与期末数。
"""

from __future__ import annotations

from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.worksheet.worksheet import Worksheet

from app.services.demo_data.scenario import (
    DEMO_COMPANY_NAME,
    DEMO_DATA_NOTICE,
    MonthlyFinancials,
    year_opening_balances,
)

MONEY_FORMAT = "#,##0.00"
TITLE_FONT = Font(size=14, bold=True)
NOTICE_FONT = Font(size=9, italic=True, color="8A6D3B")
HEADER_FONT = Font(bold=True)
SUBTOTAL_FONT = Font(bold=True)
HEADER_FILL = PatternFill("solid", fgColor="EEF2F7")

# (科目, 数据键, 是否小计行)
PROFIT_ROWS: tuple[tuple[str, str, bool], ...] = (
    ("一、营业收入", "revenue", False),
    ("　　减：营业成本", "cost", False),
    ("　　　　销售费用", "selling_expense", False),
    ("　　　　管理费用", "admin_expense", False),
    ("　　　　研发费用", "rd_expense", False),
    ("　　　　财务费用", "finance_expense", False),
    ("　　加：其他收益", "other_income", False),
    ("二、营业利润", "operating_profit", True),
    ("　　加：营业外收支净额", "non_operating_net", False),
    ("三、利润总额", "profit_total", True),
    ("　　减：所得税费用", "income_tax", False),
    ("四、净利润", "net_profit", True),
)

ASSET_ROWS: tuple[tuple[str, str, bool], ...] = (
    ("货币资金", "cash", False),
    ("应收账款", "accounts_receivable", False),
    ("存货", "inventory", False),
    ("其他流动资产", "other_current_assets", False),
    ("流动资产合计", "current_assets", True),
    ("固定资产", "non_current_assets", False),
    ("非流动资产合计", "non_current_assets", True),
    ("资产总计", "total_assets", True),
)

LIABILITY_ROWS: tuple[tuple[str, str, bool], ...] = (
    ("短期借款", "short_term_debt", False),
    ("应付账款", "accounts_payable", False),
    ("其他流动负债", "other_current_liabilities", False),
    ("流动负债合计", "current_liabilities", True),
    ("长期借款", "non_current_liabilities", False),
    ("非流动负债合计", "non_current_liabilities", True),
    ("负债合计", "total_liabilities", True),
    ("实收资本", "paid_in_capital", False),
    ("未分配利润", "retained_earnings", False),
    ("所有者权益合计", "equity", True),
    ("负债和所有者权益总计", "total_assets", True),
)


def report_file_name(month: MonthlyFinancials) -> str:
    return f"{month.year:04d}年{month.month:02d}月经营报表.xlsx"


def write_demo_reports(dataset: list[MonthlyFinancials], output_dir: Path) -> list[Path]:
    output_dir.mkdir(parents=True, exist_ok=True)
    openings = year_opening_balances(dataset)
    written: list[Path] = []
    for month in dataset:
        path = output_dir / report_file_name(month)
        _write_workbook(month, openings[month.year], path)
        written.append(path)
    return written


def _write_workbook(month: MonthlyFinancials, opening: dict[str, float], path: Path) -> None:
    workbook = Workbook()
    profit_sheet = workbook.active
    profit_sheet.title = "利润表"
    _write_profit_sheet(profit_sheet, month)
    _write_balance_sheet(workbook.create_sheet("资产负债表"), month, opening)
    workbook.save(path)
    workbook.close()


def _write_statement_header(sheet: Worksheet, month: MonthlyFinancials, title: str, width: int) -> None:
    sheet.cell(row=1, column=1, value=f"{DEMO_COMPANY_NAME} {title}").font = TITLE_FONT
    sheet.cell(row=2, column=1, value=f"编制单位：{DEMO_COMPANY_NAME}")
    sheet.cell(row=2, column=width, value="单位：元").alignment = Alignment(horizontal="right")
    sheet.cell(row=2, column=max(1, width // 2), value=f"期间：{month.year}年{month.month:02d}月")
    sheet.cell(row=3, column=1, value=DEMO_DATA_NOTICE).font = NOTICE_FONT


def _write_profit_sheet(sheet: Worksheet, month: MonthlyFinancials) -> None:
    _write_statement_header(sheet, month, "利润表", width=3)

    header_row = 4
    for column, label in enumerate(("项目", "本期金额", "本年累计金额"), start=1):
        cell = sheet.cell(row=header_row, column=column, value=label)
        cell.font = HEADER_FONT
        cell.fill = HEADER_FILL

    for offset, (label, key, is_subtotal) in enumerate(PROFIT_ROWS, start=1):
        row = header_row + offset
        label_cell = sheet.cell(row=row, column=1, value=label)
        current_cell = sheet.cell(row=row, column=2, value=month.income[key])
        ytd_cell = sheet.cell(row=row, column=3, value=month.income_ytd[key])
        current_cell.number_format = MONEY_FORMAT
        ytd_cell.number_format = MONEY_FORMAT
        if is_subtotal:
            label_cell.font = SUBTOTAL_FONT
            current_cell.font = SUBTOTAL_FONT
            ytd_cell.font = SUBTOTAL_FONT

    sheet.column_dimensions["A"].width = 26
    sheet.column_dimensions["B"].width = 18
    sheet.column_dimensions["C"].width = 18


def _write_balance_sheet(sheet: Worksheet, month: MonthlyFinancials, opening: dict[str, float]) -> None:
    _write_statement_header(sheet, month, "资产负债表", width=8)

    header_row = 4
    headers = ("资产", "行次", "年初数", "期末数", "负债和所有者权益", "行次", "年初数", "期末数")
    for column, label in enumerate(headers, start=1):
        cell = sheet.cell(row=header_row, column=column, value=label)
        cell.font = HEADER_FONT
        cell.fill = HEADER_FILL

    row_count = max(len(ASSET_ROWS), len(LIABILITY_ROWS))
    for offset in range(row_count):
        row = header_row + 1 + offset
        if offset < len(ASSET_ROWS):
            _write_balance_line(sheet, row, 1, offset + 1, ASSET_ROWS[offset], month, opening)
        if offset < len(LIABILITY_ROWS):
            _write_balance_line(sheet, row, 5, offset + 1, LIABILITY_ROWS[offset], month, opening)

    for column, width in zip("ABCDEFGH", (24, 7, 18, 18, 26, 7, 18, 18)):
        sheet.column_dimensions[column].width = width


def _write_balance_line(
    sheet: Worksheet,
    row: int,
    first_column: int,
    line_number: int,
    definition: tuple[str, str, bool],
    month: MonthlyFinancials,
    opening: dict[str, float],
) -> None:
    label, key, is_subtotal = definition
    label_cell = sheet.cell(row=row, column=first_column, value=label)
    sheet.cell(row=row, column=first_column + 1, value=line_number)
    opening_cell = sheet.cell(row=row, column=first_column + 2, value=opening[key])
    closing_cell = sheet.cell(row=row, column=first_column + 3, value=month.balance[key])
    opening_cell.number_format = MONEY_FORMAT
    closing_cell.number_format = MONEY_FORMAT
    if is_subtotal:
        label_cell.font = SUBTOTAL_FONT
        opening_cell.font = SUBTOTAL_FONT
        closing_cell.font = SUBTOTAL_FONT
