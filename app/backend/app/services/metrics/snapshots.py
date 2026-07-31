from __future__ import annotations

import sqlite3
from datetime import datetime, timezone
from pathlib import Path

from app.schemas.metrics import MetricLayerResponse, MetricSnapshotSummary


class MetricSnapshotStore:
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
                create table if not exists metric_snapshots (
                    id integer primary key autoincrement,
                    latest_period text,
                    total_periods integer not null,
                    complete_periods integer not null,
                    partial_periods integer not null,
                    failed_periods integer not null,
                    payload text not null,
                    generated_at text not null
                )
                """
            )

    def save(self, layer: MetricLayerResponse) -> int:
        generated_at = datetime.now(timezone.utc).isoformat()
        with self._connect() as connection:
            cursor = connection.execute(
                """
                insert into metric_snapshots(
                    latest_period,
                    total_periods,
                    complete_periods,
                    partial_periods,
                    failed_periods,
                    payload,
                    generated_at
                )
                values (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    layer.summary.latest_period,
                    layer.summary.total_periods,
                    layer.summary.complete_periods,
                    layer.summary.partial_periods,
                    layer.summary.failed_periods,
                    layer.model_dump_json(),
                    generated_at,
                ),
            )
            return int(cursor.lastrowid)

    def load_latest(self) -> MetricLayerResponse | None:
        with self._connect() as connection:
            row = connection.execute(
                """
                select payload
                from metric_snapshots
                order by id desc
                limit 1
                """
            ).fetchone()
        if not row:
            return None
        return MetricLayerResponse.model_validate_json(row["payload"])

    def list_summaries(self, limit: int = 12) -> list[MetricSnapshotSummary]:
        with self._connect() as connection:
            rows = connection.execute(
                """
                select id, latest_period, total_periods, complete_periods, partial_periods, failed_periods, generated_at
                from metric_snapshots
                order by id desc
                limit ?
                """,
                (limit,),
            ).fetchall()
        return [
            MetricSnapshotSummary(
                id=row["id"],
                latest_period=row["latest_period"],
                total_periods=row["total_periods"],
                complete_periods=row["complete_periods"],
                partial_periods=row["partial_periods"],
                failed_periods=row["failed_periods"],
                generated_at=row["generated_at"],
            )
            for row in rows
        ]
