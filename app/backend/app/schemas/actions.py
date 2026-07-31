from pydantic import BaseModel, Field


class ActionItem(BaseModel):
    id: str
    period_key: str | None
    priority: str
    title: str
    source: str
    owner_suggestion: str
    due_label: str
    evidence: str
    next_action: str
    status: str = "suggested"
    owner: str | None = None
    due_date: str | None = None
    review_note: str | None = None
    updated_at: str | None = None


class ActionItemUpdate(BaseModel):
    status: str | None = None
    owner: str | None = None
    due_date: str | None = None
    review_note: str | None = None


class ActionItemCreate(BaseModel):
    title: str
    period_key: str | None = None
    priority: str = "P1"
    owner: str | None = None
    due_date: str | None = None
    evidence: str
    next_action: str


class ActionCenterSummary(BaseModel):
    total: int
    p0_count: int
    p1_count: int
    p2_count: int
    generated_at: str


class ActionCenterResponse(BaseModel):
    period_key: str | None
    summary: ActionCenterSummary
    items: list[ActionItem] = Field(default_factory=list)
