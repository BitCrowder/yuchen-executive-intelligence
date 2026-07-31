from __future__ import annotations

from dataclasses import dataclass
from io import BytesIO
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.cidfonts import UnicodeCIDFont
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.schemas.insights import BusinessInsightResponse
from app.schemas.metrics import DashboardOverviewResponse, FinancialPeriodMetric, MetricSnapshotSummary


@dataclass(frozen=True)
class ManagementReportContext:
    overview: DashboardOverviewResponse
    metric: FinancialPeriodMetric | None
    insight: BusinessInsightResponse
    metric_snapshot: MetricSnapshotSummary | None
    period_key: str
    user_name: str
    generated_at: str


class ManagementReportBuilder:
    def __init__(self, context: ManagementReportContext) -> None:
        self.context = context

    def build_markdown(self) -> str:
        context = self.context
        lines = [
            f"# {context.period_key} 经营诊断报告",
            "",
            f"生成时间：{context.generated_at}",
            f"导出用户：{context.user_name}",
            f"指标快照：{context.metric_snapshot.generated_at if context.metric_snapshot else '本次实时指标层'}",
            f"经营洞察：{context.insight.health.level} / {context.insight.health.score} 分",
            "",
            "## 1. 经营概览",
            *(f"- {item}" for item in context.overview.management_summary),
            "",
            "## 2. 核心指标",
            f"- 营收：{_display_value(context.metric.revenue if context.metric else None)}",
            f"- 利润总额：{_display_value(context.metric.profit_total if context.metric else None)}",
            f"- 现金：{_display_value(context.metric.cash if context.metric else None)}",
            f"- 库存：{_display_value(context.metric.inventory if context.metric else None)}",
            f"- 负债率：{_display_ratio(context.metric.debt_ratio if context.metric else None)}",
            "",
            "## 3. 风险与动作",
        ]
        if context.overview.risk_signals:
            for risk in context.overview.risk_signals:
                lines.append(f"- {risk.title}：{risk.action}（证据：{risk.evidence}）")
        else:
            lines.append("- 暂未触发明显风险。")
        lines.extend(
            [
                "",
                "## 4. 经营洞察与专项解释",
                *(f"- {item.title}：{item.conclusion}；动作：{item.action}" for item in context.insight.top_insights),
                "",
                "## 5. 数据质量",
                context.overview.data_quality_summary,
            ]
        )
        return "\n".join(lines)

    def build_excel(self) -> bytes:
        context = self.context
        workbook = Workbook()
        overview_sheet = workbook.active
        overview_sheet.title = "经营概览"
        metric_sheet = workbook.create_sheet("核心指标")
        insight_sheet = workbook.create_sheet("经营洞察")
        quality_sheet = workbook.create_sheet("数据质量")

        _setup_sheet(overview_sheet, widths=[24, 80])
        overview_sheet["A1"] = f"{context.period_key} 经营诊断报告"
        overview_sheet["A1"].font = Font(bold=True, size=16, color="FFFFFF")
        overview_sheet["A1"].fill = PatternFill("solid", fgColor="1F4E78")
        overview_sheet.merge_cells("A1:B1")
        overview_rows = [
            ("生成时间", context.generated_at),
            ("导出用户", context.user_name),
            ("指标快照", context.metric_snapshot.generated_at if context.metric_snapshot else "本次实时指标层"),
            ("经营健康度", f"{context.insight.health.level} / {context.insight.health.score} 分"),
            ("健康度摘要", context.insight.health.summary),
        ]
        for row_index, row in enumerate(overview_rows, start=3):
            overview_sheet.cell(row_index, 1, row[0])
            overview_sheet.cell(row_index, 2, row[1])
        summary_start = len(overview_rows) + 5
        overview_sheet.cell(summary_start, 1, "管理层摘要")
        for offset, item in enumerate(context.overview.management_summary, start=1):
            overview_sheet.cell(summary_start + offset, 1, offset)
            overview_sheet.cell(summary_start + offset, 2, item)

        _write_table(
            metric_sheet,
            ["指标", "数值", "口径/证据"],
            [
                ("营收", _display_value(context.metric.revenue if context.metric else None), _metric_evidence(context.metric, "revenue")),
                ("利润总额", _display_value(context.metric.profit_total if context.metric else None), _metric_evidence(context.metric, "profit_total")),
                ("现金", _display_value(context.metric.cash if context.metric else None), _metric_evidence(context.metric, "cash")),
                ("库存", _display_value(context.metric.inventory if context.metric else None), _metric_evidence(context.metric, "inventory")),
                ("负债率", _display_ratio(context.metric.debt_ratio if context.metric else None), _metric_evidence(context.metric, "debt_ratio")),
                ("ROE", _display_ratio(context.metric.roe if context.metric else None), _metric_evidence(context.metric, "roe")),
                ("杜邦：资产周转率", _display_ratio(context.metric.asset_turnover if context.metric else None), _metric_evidence(context.metric, "asset_turnover")),
                ("杜邦：权益乘数", _display_ratio(context.metric.equity_multiplier if context.metric else None), _metric_evidence(context.metric, "equity_multiplier")),
            ],
        )

        _write_table(
            insight_sheet,
            ["级别", "洞察", "结论", "建议动作", "证据"],
            [(item.level, item.title, item.conclusion, item.action, item.evidence) for item in context.insight.top_insights],
        )
        report_start = len(context.insight.top_insights) + 4
        insight_sheet.cell(report_start, 1, "月度经营报告")
        insight_sheet.cell(report_start, 1).font = Font(bold=True, size=13)
        for offset, item in enumerate(context.insight.monthly_report.executive_summary, start=1):
            insight_sheet.cell(report_start + offset, 1, offset)
            insight_sheet.cell(report_start + offset, 2, item)

        _write_table(
            quality_sheet,
            ["项目", "说明"],
            [
                ("数据质量", context.overview.data_quality_summary),
                ("指标期间", context.period_key),
                ("报表文件", context.metric.file_name if context.metric else "待确认"),
                ("完整性", "完整" if context.metric and context.metric.is_complete else "需复核"),
                ("确认指标数", f"{context.metric.confirmed_metric_count}/{context.metric.required_metric_count}" if context.metric else "待确认"),
            ],
        )

        for sheet in workbook.worksheets:
            _style_sheet(sheet)
        buffer = BytesIO()
        workbook.save(buffer)
        return buffer.getvalue()

    def build_pdf(self) -> bytes:
        context = self.context
        chinese_font = _register_chinese_font()
        buffer = BytesIO()
        document = SimpleDocTemplate(
            buffer,
            pagesize=A4,
            leftMargin=18 * mm,
            rightMargin=18 * mm,
            topMargin=18 * mm,
            bottomMargin=16 * mm,
            title=f"{context.period_key} 经营诊断报告",
        )
        styles = getSampleStyleSheet()
        title_style = ParagraphStyle("ChineseTitle", parent=styles["Title"], fontName=chinese_font, fontSize=18, leading=24, textColor=colors.HexColor("#1F4E78"))
        heading_style = ParagraphStyle("ChineseHeading", parent=styles["Heading2"], fontName=chinese_font, fontSize=13, leading=18, spaceBefore=10)
        body_style = ParagraphStyle("ChineseBody", parent=styles["BodyText"], fontName=chinese_font, fontSize=10, leading=15)
        story = [
            Paragraph(f"{context.period_key} 经营诊断报告", title_style),
            Paragraph(f"生成时间：{context.generated_at}　导出用户：{context.user_name}", body_style),
            Paragraph(f"指标快照：{context.metric_snapshot.generated_at if context.metric_snapshot else '本次实时指标层'}", body_style),
            Spacer(1, 8),
            Paragraph("1. 经营概览", heading_style),
            *[Paragraph(f"- {item}", body_style) for item in context.overview.management_summary],
            Paragraph("2. 核心指标", heading_style),
            _pdf_table(
                [
                    ["指标", "数值", "证据"],
                    ["营收", _display_value(context.metric.revenue if context.metric else None), _metric_evidence(context.metric, "revenue")],
                    ["利润总额", _display_value(context.metric.profit_total if context.metric else None), _metric_evidence(context.metric, "profit_total")],
                    ["现金", _display_value(context.metric.cash if context.metric else None), _metric_evidence(context.metric, "cash")],
                    ["库存", _display_value(context.metric.inventory if context.metric else None), _metric_evidence(context.metric, "inventory")],
                    ["负债率", _display_ratio(context.metric.debt_ratio if context.metric else None), _metric_evidence(context.metric, "debt_ratio")],
                ],
                chinese_font,
            ),
            Paragraph("3. 风险与动作", heading_style),
        ]
        if context.overview.risk_signals:
            story.extend(Paragraph(f"风险：{risk.title}：{risk.action}（证据：{risk.evidence}）", body_style) for risk in context.overview.risk_signals)
        else:
            story.append(Paragraph("风险：暂未触发明显风险。", body_style))
        story.extend(
            [
                Paragraph("4. 经营洞察与专项解释", heading_style),
                *[Paragraph(f"洞察：{item.title}：{item.conclusion}；动作：{item.action}", body_style) for item in context.insight.top_insights],
                Paragraph("5. 数据质量", heading_style),
                Paragraph(context.overview.data_quality_summary, body_style),
            ]
        )
        document.build(story)
        return buffer.getvalue()


def _setup_sheet(sheet, widths: list[int]) -> None:
    for index, width in enumerate(widths, start=1):
        sheet.column_dimensions[get_column_letter(index)].width = width


def _write_table(sheet, headers: list[str], rows: list[tuple]) -> None:
    _setup_sheet(sheet, widths=[18, 22, 40, 36, 48])
    for column_index, header in enumerate(headers, start=1):
        cell = sheet.cell(1, column_index, header)
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="1F4E78")
    if rows:
        for row_index, row in enumerate(rows, start=2):
            for column_index, value in enumerate(row, start=1):
                sheet.cell(row_index, column_index, value)
    else:
        sheet.cell(2, 1, "暂无记录")


def _style_sheet(sheet) -> None:
    for row in sheet.iter_rows():
        for cell in row:
            cell.alignment = Alignment(vertical="top", wrap_text=True)
    sheet.freeze_panes = "A2"


def _register_chinese_font() -> str:
    font_name = "YuchenChinese"
    if font_name in pdfmetrics.getRegisteredFontNames():
        return font_name
    candidates = [
        "/System/Library/Fonts/STHeiti Light.ttc",
        "/System/Library/Fonts/STHeiti Medium.ttc",
        "/System/Library/Fonts/Supplemental/Songti.ttc",
        "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/truetype/wqy/wqy-microhei.ttc",
    ]
    for candidate in candidates:
        if not Path(candidate).exists():
            continue
        try:
            pdfmetrics.registerFont(TTFont(font_name, candidate, subfontIndex=0))
            return font_name
        except Exception:
            continue
    pdfmetrics.registerFont(UnicodeCIDFont("STSong-Light"))
    return "STSong-Light"


def _pdf_table(rows: list[list[str]], font_name: str) -> Table:
    table = Table(rows, colWidths=[35 * mm, 35 * mm, 90 * mm], repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("FONTNAME", (0, 0), (-1, -1), font_name),
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1F4E78")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#D9E2F3")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
            ]
        )
    )
    return table


def _display_value(value: float | None) -> str:
    if value is None:
        return "待确认"
    return f"{value:,.2f}"


def _display_ratio(value: float | None) -> str:
    if value is None:
        return "待确认"
    return f"{value * 100:.2f}%"


def _metric_evidence(metric: FinancialPeriodMetric | None, key: str) -> str:
    if metric is None:
        return "待确认"
    evidence = metric.evidence.get(key)
    if evidence is None:
        return "由指标层计算或待补充证据"
    parts = [evidence.file_name]
    if evidence.sheet_name:
        parts.append(evidence.sheet_name)
    if evidence.source_label:
        parts.append(evidence.source_label)
    return " / ".join(parts)
