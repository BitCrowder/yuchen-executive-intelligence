from pydantic import BaseModel, Field


class TargetSettings(BaseModel):
    annual_revenue_target: float = 120000000
    annual_profit_target: float = 8000000
    gross_margin_target: float = 0.26
    expense_ratio_target: float = 0.18


class SafetySettings(BaseModel):
    cash_floor: float = 15000000
    inventory_ceiling: float = 32000000
    debt_ratio_ceiling: float = 0.55
    current_ratio_floor: float = 1.5


class ManagementSettings(BaseModel):
    targets: TargetSettings = Field(default_factory=TargetSettings)
    safety: SafetySettings = Field(default_factory=SafetySettings)
    updated_by: str | None = None
    updated_at: str | None = None
