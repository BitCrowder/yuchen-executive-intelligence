from __future__ import annotations

import sqlite3
from pathlib import Path

from app.schemas.insights import BusinessInsightResponse, BusinessInsightSnapshotSummary


class BusinessInsightSnapshotStore:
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
            connection.execute(
                """
                create table if not exists business_insight_snapshots (
                    period_key text primary key,
                    payload text not null,
                    generated_at text not null
                )
                """
            )

    def save(self, payload: BusinessInsightResponse) -> None:
        period_key = payload.period_key or "unknown"
        generated_at = payload.snapshot.generated_at
        with self._connect() as connection:
            connection.execute(
                """
                insert into business_insight_snapshots(period_key, payload, generated_at)
                values (?, ?, ?)
                on conflict(period_key) do update set
                    payload = excluded.payload,
                    generated_at = excluded.generated_at
                """,
                (period_key, payload.model_dump_json(), generated_at),
            )

    def load(self, period_key: str) -> BusinessInsightResponse | None:
        with self._connect() as connection:
            row = connection.execute(
                "select payload from business_insight_snapshots where period_key = ?",
                (period_key,),
            ).fetchone()
        if not row:
            return None
        return BusinessInsightResponse.model_validate_json(row["payload"])

    def list_summaries(self, limit: int = 24) -> list[BusinessInsightSnapshotSummary]:
        with self._connect() as connection:
            rows = connection.execute(
                """
                select period_key, payload, generated_at
                from business_insight_snapshots
                order by period_key desc
                limit ?
                """,
                (limit,),
            ).fetchall()

        summaries: list[BusinessInsightSnapshotSummary] = []
        for row in rows:
            payload = BusinessInsightResponse.model_validate_json(row["payload"])
            summaries.append(
                BusinessInsightSnapshotSummary(
                    period_key=row["period_key"],
                    generated_at=row["generated_at"],
                    health_score=payload.health.score,
                    health_level=payload.health.level,
                    top_insight_count=len(payload.top_insights),
                )
            )
        return summaries
