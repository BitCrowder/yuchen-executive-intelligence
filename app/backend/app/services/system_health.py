from __future__ import annotations

import sqlite3
from datetime import datetime, timezone
from pathlib import Path

from app.core.config import APP_VERSION, Settings
from app.schemas.system import SystemHealthCheck, SystemHealthResponse
from app.services.metrics.snapshots import MetricSnapshotStore


class SystemHealthService:
    def __init__(self, app_settings: Settings) -> None:
        self.settings = app_settings

    def build(self) -> SystemHealthResponse:
        checks = {
            "database": self._database_check(),
            "reports_dir": self._reports_dir_check(),
            "snapshot": self._snapshot_check(),
            "ai": self._ai_check(),
        }
        status = "ok" if all(item.status == "ok" for item in checks.values()) else "degraded"
        return SystemHealthResponse(
            status=status,
            version=APP_VERSION,
            environment=self.settings.app_env,
            generated_at=datetime.now(timezone.utc).isoformat(),
            checks=checks,
        )

    def _database_check(self) -> SystemHealthCheck:
        db_path = self.settings.db_path.expanduser().resolve()
        try:
            db_path.parent.mkdir(parents=True, exist_ok=True)
            with sqlite3.connect(db_path) as connection:
                connection.execute("select 1").fetchone()
            return SystemHealthCheck(status="ok", label="数据库", detail=f"SQLite 可连接：{db_path.name}")
        except Exception as exc:
            return SystemHealthCheck(status="error", label="数据库", detail=f"SQLite 不可用：{exc}")

    def _reports_dir_check(self) -> SystemHealthCheck:
        reports_dir = self.settings.reports_dir.expanduser().resolve()
        if reports_dir.exists() and reports_dir.is_dir():
            report_count = len([path for path in reports_dir.iterdir() if path.suffix.lower() in {".xlsx", ".xlsm"}])
            return SystemHealthCheck(status="ok", label="报表目录", detail=f"目录可读，发现 {report_count} 个 Excel 报表")
        return SystemHealthCheck(status="error", label="报表目录", detail=f"目录不存在或不可读：{_safe_path(reports_dir)}")

    def _snapshot_check(self) -> SystemHealthCheck:
        summaries = MetricSnapshotStore(self.settings.db_path).list_summaries(limit=1)
        if not summaries:
            return SystemHealthCheck(status="warn", label="指标快照", detail="尚未生成指标快照，页面会回退到实时解析")
        latest = summaries[0]
        return SystemHealthCheck(
            status="ok",
            label="指标快照",
            detail=f"最新快照 {latest.latest_period or '未知期间'} · {latest.generated_at}",
        )

    def _ai_check(self) -> SystemHealthCheck:
        return SystemHealthCheck(
            status="ok",
            label="AI 配置",
            detail="BYOK 模式：服务端不保存 API Key，未配置时自动使用本地规则诊断",
        )


def _safe_path(path: Path) -> str:
    parts = path.parts
    if len(parts) <= 3:
        return path.name
    return f".../{'/'.join(parts[-3:])}"
