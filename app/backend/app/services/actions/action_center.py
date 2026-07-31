from __future__ import annotations

from datetime import datetime, timezone

from app.schemas.actions import ActionCenterResponse, ActionCenterSummary, ActionItem
from app.schemas.insights import BusinessInsightResponse
from app.schemas.metrics import DashboardOverviewResponse, RiskSignal


class ActionCenterService:
    def build(
        self,
        overview: DashboardOverviewResponse,
        insight: BusinessInsightResponse,
        action_states: dict[str, dict[str, str | None]] | None = None,
        manual_items: list[ActionItem] | None = None,
    ) -> ActionCenterResponse:
        items: list[ActionItem] = []
        period_key = insight.period_key or overview.latest_period
        items.extend(manual_items or [])
        for risk in overview.risk_signals[:3]:
            items.append(self._from_risk(period_key, risk))
        for insight_item in insight.top_insights[:4]:
            priority = "P0" if insight_item.level in {"critical", "high"} else "P1"
            items.append(
                ActionItem(
                    id=f"insight-{insight_item.key}-{period_key or 'unknown'}",
                    period_key=period_key,
                    priority=priority,
                    title=insight_item.title,
                    source="insight",
                    owner_suggestion=self._owner_for_text(f"{insight_item.title} {insight_item.action}"),
                    due_label="本周经营例会前",
                    evidence=insight_item.evidence,
                    next_action=insight_item.action,
                    status="suggested",
                )
            )
        for gap in overview.missing_report_periods[:2]:
            items.append(
                ActionItem(
                    id=f"data-gap-missing-{gap}",
                    period_key=gap,
                    priority="P2",
                    title=f"补齐 {gap} 报表缺口",
                    source="data_quality",
                    owner_suggestion="财务负责人",
                    due_label="下次快照刷新前",
                    evidence=f"{gap} 未出现在当前报表期间列表。",
                    next_action="确认该月是否确实未出报表；如已出报表，请上传并设为生效版本。",
                    status="suggested",
                )
            )
        unique_items = self._apply_states(self._deduplicate(items), action_states or {})
        return ActionCenterResponse(
            period_key=period_key,
            summary=ActionCenterSummary(
                total=len(unique_items),
                p0_count=sum(1 for item in unique_items if item.priority == "P0"),
                p1_count=sum(1 for item in unique_items if item.priority == "P1"),
                p2_count=sum(1 for item in unique_items if item.priority == "P2"),
                generated_at=datetime.now(timezone.utc).isoformat(),
            ),
            items=unique_items,
        )

    @staticmethod
    def _apply_states(items: list[ActionItem], action_states: dict[str, dict[str, str | None]]) -> list[ActionItem]:
        updated_items: list[ActionItem] = []
        for item in items:
            state = action_states.get(item.id)
            if state:
                item = item.model_copy(
                    update={
                        "status": state.get("status") or item.status,
                        "owner": state.get("owner"),
                        "due_date": state.get("due_date"),
                        "review_note": state.get("review_note"),
                        "updated_at": state.get("updated_at"),
                    }
                )
            updated_items.append(item)
        return updated_items

    def _from_risk(self, period_key: str | None, risk: RiskSignal) -> ActionItem:
        return ActionItem(
            id=f"risk-{risk.key}-{period_key or 'unknown'}",
            period_key=period_key,
            priority="P0" if risk.level in {"critical", "high", "warning"} else "P1",
            title=risk.title,
            source="risk",
            owner_suggestion=self._owner_for_text(f"{risk.title} {risk.action}"),
            due_label="今天下班前给处理口径",
            evidence=risk.evidence,
            next_action=risk.action,
            status="suggested",
        )

    @staticmethod
    def _owner_for_text(text: str) -> str:
        if any(keyword in text for keyword in ("现金", "负债", "应收", "应付", "报表", "数据")):
            return "财务负责人"
        if any(keyword in text for keyword in ("库存", "采购", "仓储")):
            return "采购 / 仓储负责人"
        if any(keyword in text for keyword in ("毛利", "价格", "订单", "收入", "销售")):
            return "销售负责人 + 财务负责人"
        return "老板指定负责人"

    @staticmethod
    def _deduplicate(items: list[ActionItem]) -> list[ActionItem]:
        seen: set[str] = set()
        result: list[ActionItem] = []
        priority_order = {"P0": 0, "P1": 1, "P2": 2}
        for item in sorted(items, key=lambda value: (priority_order.get(value.priority, 9), value.id)):
            key = f"{item.source}:{item.title}:{item.period_key}"
            if key in seen:
                continue
            seen.add(key)
            result.append(item)
        return result
