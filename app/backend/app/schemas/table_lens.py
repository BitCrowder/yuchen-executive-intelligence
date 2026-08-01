from datetime import datetime

from pydantic import BaseModel, Field


class StatementTableColumn(BaseModel):
    key: str
    label: str
    value_type: str = "number"


class StatementTableRow(BaseModel):
    id: str
    period_key: str
    year: int
    month: int
    file_name: str
    sheet_name: str
    statement_type: str
    statement_label: str
    side: str | None = None
    row_index: int
    item_label: str
    amount: float | None = None
    ytd_amount: float | None = None
    opening_amount: float | None = None
    prior_amount: float | None = None
    source_ref: str


class StatementTableSummary(BaseModel):
    entity_name: str | None = None
    total_rows: int
    total_periods: int
    years: list[int]
    periods: list[str]
    latest_period: str | None
    profit_rows: int
    balance_rows: int
    scanned_at: datetime
    notes: list[str] = Field(default_factory=list)


class StatementTableLensResponse(BaseModel):
    summary: StatementTableSummary
    columns: list[StatementTableColumn]
    rows: list[StatementTableRow]
