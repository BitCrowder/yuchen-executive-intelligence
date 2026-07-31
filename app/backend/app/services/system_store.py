from __future__ import annotations

import json
import secrets
import sqlite3
from hmac import compare_digest
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from app.schemas.actions import ActionItem, ActionItemCreate, ActionItemUpdate
from app.core.config import settings
from app.schemas.ai import AiDiagnosisResponse, AiRunAuditEntry
from app.schemas.auth import LoginResponse, PermissionSummary, SessionUser
from app.schemas.exports import AuditEvent, ExportAuditEntry
from app.schemas.settings import ManagementSettings


ROLE_LABELS = {
    "owner_admin": "老板 / 管理员",
    "finance": "财务人员",
    "department_manager": "部门负责人",
    "readonly_advisor": "只读访客 / 顾问",
}

ROLE_PERMISSIONS = {
    "owner_admin": PermissionSummary(role="owner_admin", can_manage_settings=True, can_rescan_reports=True, can_export_reports=True, can_use_ai=True, data_scope="all"),
    "finance": PermissionSummary(role="finance", can_manage_settings=False, can_rescan_reports=True, can_export_reports=True, can_use_ai=True, data_scope="finance"),
    "department_manager": PermissionSummary(role="department_manager", can_manage_settings=False, can_rescan_reports=False, can_export_reports=False, can_use_ai=True, data_scope="department"),
    "readonly_advisor": PermissionSummary(role="readonly_advisor", can_manage_settings=False, can_rescan_reports=False, can_export_reports=False, can_use_ai=True, data_scope="readonly"),
}


class SystemStore:
    def __init__(self, db_path: Path) -> None:
        self.db_path = db_path.expanduser().resolve()
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.db_path)
        connection.row_factory = sqlite3.Row
        return connection

    def _init_db(self) -> None:
        with self._connect() as connection:
            connection.executescript(
                """
                create table if not exists sessions (
                    token text primary key,
                    user_id text not null,
                    name text not null,
                    role text not null,
                    created_at text not null
                );
                create table if not exists app_settings (
                    key text primary key,
                    value text not null,
                    updated_by text,
                    updated_at text
                );
                create table if not exists export_audit (
                    id integer primary key autoincrement,
                    user_id text not null,
                    role text not null,
                    export_type text not null,
                    period_key text,
                    file_name text not null,
                    created_at text not null
                );
                create table if not exists action_item_state (
                    action_id text primary key,
                    status text,
                    owner text,
                    due_date text,
                    review_note text,
                    updated_by text,
                    updated_at text
                );
                create table if not exists manual_action_items (
                    action_id text primary key,
                    period_key text,
                    priority text not null,
                    title text not null,
                    owner text,
                    due_date text,
                    evidence text not null,
                    next_action text not null,
                    created_by text not null,
                    created_at text not null
                );
                create table if not exists ai_run_audit (
                    id integer primary key autoincrement,
                    user_id text not null,
                    role text not null,
                    period_key text,
                    question text not null,
                    mode text not null,
                    model text,
                    output_summary text not null,
                    gap_summary text not null,
                    created_at text not null
                );
                create table if not exists audit_events (
                    id integer primary key autoincrement,
                    event_type text not null,
                    actor text not null,
                    role text not null,
                    target text not null,
                    period_key text,
                    status text not null,
                    created_at text not null
                );
                """
            )

    def create_manual_action(self, payload: ActionItemCreate, user: SessionUser) -> ActionItem:
        created_at = _now()
        action_id = f"manual-{secrets.token_urlsafe(8)}"
        with self._connect() as connection:
            connection.execute(
                """
                insert into manual_action_items(action_id, period_key, priority, title, owner, due_date, evidence, next_action, created_by, created_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    action_id,
                    payload.period_key,
                    payload.priority,
                    payload.title,
                    payload.owner,
                    payload.due_date,
                    payload.evidence,
                    payload.next_action,
                    user.name,
                    created_at,
                ),
            )
        self.record_event("action_item", user, action_id, "created", payload.period_key)
        return ActionItem(
            id=action_id,
            period_key=payload.period_key,
            priority=payload.priority,
            title=payload.title,
            source="manual",
            owner_suggestion=payload.owner or "老板指定负责人",
            due_label=payload.due_date or "本周内",
            evidence=payload.evidence,
            next_action=payload.next_action,
            status="suggested",
            owner=payload.owner,
            due_date=payload.due_date,
            updated_at=created_at,
        )

    def list_manual_actions(self) -> list[ActionItem]:
        with self._connect() as connection:
            rows = connection.execute(
                """
                select action_id, period_key, priority, title, owner, due_date, evidence, next_action, created_at
                from manual_action_items
                order by created_at desc
                """
            ).fetchall()
        states = self.get_action_states()
        items: list[ActionItem] = []
        for row in rows:
            state = states.get(row["action_id"], {})
            items.append(
                ActionItem(
                    id=row["action_id"],
                    period_key=row["period_key"],
                    priority=row["priority"],
                    title=row["title"],
                    source="manual",
                    owner_suggestion=row["owner"] or "老板指定负责人",
                    due_label=row["due_date"] or "本周内",
                    evidence=row["evidence"],
                    next_action=row["next_action"],
                    status=state.get("status") or "suggested",
                    owner=state.get("owner") or row["owner"],
                    due_date=state.get("due_date") or row["due_date"],
                    review_note=state.get("review_note"),
                    updated_at=state.get("updated_at") or row["created_at"],
                )
            )
        return items

    def login(self, username: str, password: str) -> LoginResponse:
        if not compare_digest(username.strip(), settings.login_username) or not compare_digest(password, settings.login_password):
            raise ValueError("invalid_credentials")
        return self.create_session("owner_admin", "老板演示账号")

    def create_session(self, role: str, name: str | None = None) -> LoginResponse:
        if role not in ROLE_LABELS:
            raise ValueError("unsupported_role")
        token = secrets.token_urlsafe(32)
        user = SessionUser(
            id=f"{role}:demo",
            name=name or ROLE_LABELS[role],
            role=role,
            role_label=ROLE_LABELS[role],
        )
        with self._connect() as connection:
            connection.execute(
                "insert into sessions(token, user_id, name, role, created_at) values (?, ?, ?, ?, ?)",
                (token, user.id, user.name, user.role, _now()),
            )
        return LoginResponse(token=token, user=user)

    def get_user(self, token: str | None) -> SessionUser | None:
        if not token:
            return None
        with self._connect() as connection:
            row = connection.execute("select user_id, name, role from sessions where token = ?", (token,)).fetchone()
        if not row or row["role"] not in ROLE_LABELS:
            return None
        return SessionUser(id=row["user_id"], name=row["name"], role=row["role"], role_label=ROLE_LABELS[row["role"]])

    def permissions_for(self, user: SessionUser) -> PermissionSummary:
        return ROLE_PERMISSIONS[user.role]

    def load_settings(self) -> ManagementSettings:
        with self._connect() as connection:
            row = connection.execute("select value, updated_by, updated_at from app_settings where key = 'management_settings'").fetchone()
        if not row:
            return ManagementSettings()
        payload = json.loads(row["value"])
        return ManagementSettings(**payload, updated_by=row["updated_by"], updated_at=row["updated_at"])

    def save_settings(self, settings: ManagementSettings, user: SessionUser) -> ManagementSettings:
        updated_at = _now()
        value = settings.model_dump(exclude={"updated_by", "updated_at"})
        with self._connect() as connection:
            connection.execute(
                """
                insert into app_settings(key, value, updated_by, updated_at)
                values ('management_settings', ?, ?, ?)
                on conflict(key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at
                """,
                (json.dumps(value, ensure_ascii=False), user.name, updated_at),
            )
        self.record_event("settings", user, "management_settings", "updated")
        return ManagementSettings(**value, updated_by=user.name, updated_at=updated_at)

    def record_export(self, user: SessionUser, export_type: str, period_key: str | None, file_name: str) -> int:
        with self._connect() as connection:
            cursor = connection.execute(
                "insert into export_audit(user_id, role, export_type, period_key, file_name, created_at) values (?, ?, ?, ?, ?, ?)",
                (user.id, user.role, export_type, period_key, file_name, _now()),
            )
            return int(cursor.lastrowid)

    def list_exports(self, limit: int = 20) -> list[ExportAuditEntry]:
        with self._connect() as connection:
            rows = connection.execute(
                """
                select id, user_id, role, export_type, period_key, file_name, created_at
                from export_audit
                order by id desc
                limit ?
                """,
                (limit,),
            ).fetchall()
        return [
            ExportAuditEntry(
                id=row["id"],
                user_id=row["user_id"],
                role=row["role"],
                export_type=row["export_type"],
                period_key=row["period_key"],
                file_name=row["file_name"],
                created_at=row["created_at"],
            )
            for row in rows
        ]

    def get_action_states(self) -> dict[str, dict[str, str | None]]:
        with self._connect() as connection:
            rows = connection.execute(
                """
                select action_id, status, owner, due_date, review_note, updated_at
                from action_item_state
                """
            ).fetchall()
        return {
            row["action_id"]: {
                "status": row["status"],
                "owner": row["owner"],
                "due_date": row["due_date"],
                "review_note": row["review_note"],
                "updated_at": row["updated_at"],
            }
            for row in rows
        }

    def update_action_state(self, action_id: str, payload: ActionItemUpdate, user: SessionUser) -> dict[str, str | None]:
        current = self.get_action_states().get(action_id, {})
        updated = {
            "status": payload.status if payload.status is not None else current.get("status"),
            "owner": payload.owner if payload.owner is not None else current.get("owner"),
            "due_date": payload.due_date if payload.due_date is not None else current.get("due_date"),
            "review_note": payload.review_note if payload.review_note is not None else current.get("review_note"),
            "updated_at": _now(),
        }
        with self._connect() as connection:
            connection.execute(
                """
                insert into action_item_state(action_id, status, owner, due_date, review_note, updated_by, updated_at)
                values (?, ?, ?, ?, ?, ?, ?)
                on conflict(action_id) do update set
                    status = excluded.status,
                    owner = excluded.owner,
                    due_date = excluded.due_date,
                    review_note = excluded.review_note,
                    updated_by = excluded.updated_by,
                    updated_at = excluded.updated_at
                """,
                (
                    action_id,
                    updated["status"],
                    updated["owner"],
                    updated["due_date"],
                    updated["review_note"],
                    user.name,
                    updated["updated_at"],
                ),
            )
        self.record_event("action_item", user, action_id, updated["status"] or "updated")
        return updated

    def record_ai_run(self, user: SessionUser, question: str | None, diagnosis: AiDiagnosisResponse) -> int:
        with self._connect() as connection:
            cursor = connection.execute(
                """
                insert into ai_run_audit(user_id, role, period_key, question, mode, model, output_summary, gap_summary, created_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    user.id,
                    user.role,
                    diagnosis.period_key,
                    question or "本月经营诊断",
                    diagnosis.mode,
                    diagnosis.model,
                    (diagnosis.raw_text or diagnosis.conclusion)[:260],
                    "；".join(diagnosis.gaps) if diagnosis.gaps else "暂无关键缺口",
                    _now(),
                ),
            )
            audit_id = int(cursor.lastrowid)
        self.record_event("ai_run", user, f"ai_run:{audit_id}", diagnosis.mode, diagnosis.period_key)
        return audit_id

    def list_ai_runs(self, limit: int = 30) -> list[AiRunAuditEntry]:
        with self._connect() as connection:
            rows = connection.execute(
                """
                select id, user_id, role, period_key, question, mode, model, output_summary, gap_summary, created_at
                from ai_run_audit
                order by id desc
                limit ?
                """,
                (limit,),
            ).fetchall()
        return [
            AiRunAuditEntry(
                id=row["id"],
                user_id=row["user_id"],
                role=row["role"],
                period_key=row["period_key"],
                question=row["question"],
                mode=row["mode"],
                model=row["model"],
                output_summary=row["output_summary"],
                gap_summary=row["gap_summary"],
                created_at=row["created_at"],
            )
            for row in rows
        ]

    def record_event(self, event_type: str, user: SessionUser, target: str, status: str, period_key: str | None = None) -> None:
        with self._connect() as connection:
            connection.execute(
                """
                insert into audit_events(event_type, actor, role, target, period_key, status, created_at)
                values (?, ?, ?, ?, ?, ?, ?)
                """,
                (event_type, user.id, user.role, target, period_key, status, _now()),
            )

    def list_audit_events(self, limit: int = 50) -> list[AuditEvent]:
        with self._connect() as connection:
            rows = connection.execute(
                """
                select event_type, actor, role, target, period_key, status, created_at
                from audit_events
                order by id desc
                limit ?
                """,
                (limit,),
            ).fetchall()
        return [
            AuditEvent(
                event_type=row["event_type"],
                actor=row["actor"],
                role=row["role"],
                target=row["target"],
                period_key=row["period_key"],
                status=row["status"],
                created_at=row["created_at"],
            )
            for row in rows
        ]


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()
