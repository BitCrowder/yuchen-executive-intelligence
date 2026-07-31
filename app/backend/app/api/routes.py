from datetime import datetime
from io import BytesIO
import json
import time
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Header, HTTPException, UploadFile
from fastapi.responses import StreamingResponse

from app.core.config import settings
from app.schemas.actions import ActionCenterResponse, ActionItem, ActionItemCreate, ActionItemUpdate
from app.schemas.ai import (
    AiConnectionTestRequest,
    AiConnectionTestResponse,
    AiDiagnosisRequest,
    AiDiagnosisResponse,
    AiProviderPreset,
    AiRunAuditEntry,
)
from app.schemas.auth import LoginRequest, LoginResponse, PermissionSummary, SessionUser
from app.schemas.exports import AuditEvent, ExportAuditEntry, ManagementReportExportRequest, ManagementReportExportResponse
from app.schemas.ingestion import RegisterReportUploadRequest, ReportUploadRecord
from app.schemas.insights import BusinessInsightResponse, BusinessInsightSnapshotSummary
from app.schemas.metrics import DashboardOverviewResponse, FinancialPeriodMetric, MetricLayerResponse, MetricSnapshotSummary
from app.schemas.reports import ReportDataSourceDiagnostics, ReportScanResponse
from app.schemas.settings import ManagementSettings
from app.schemas.system import SystemHealthResponse
from app.schemas.table_lens import StatementTableLensResponse
from app.services.actions.action_center import ActionCenterService
from app.services.ai.diagnosis import AiDiagnosisService
from app.services.ai.providers import AiProviderError, build_provider
from app.services.ai.runtime_config import PROVIDER_PRESETS, redact_secrets
from app.services.exports.management_report import ManagementReportBuilder, ManagementReportContext
from app.services.ingestion.uploads import ReportUploadStore
from app.services.insights.business_insights import BusinessInsightService
from app.services.insights.snapshots import BusinessInsightSnapshotStore
from app.services.metrics.extractor import FinancialMetricExtractor
from app.services.metrics.snapshots import MetricSnapshotStore
from app.services.reports.scanner import ReportScanner
from app.services.reports.table_lens import StatementTableLensBuilder
from app.services.system_store import SystemStore
from app.services.system_health import SystemHealthService

router = APIRouter()


def store() -> SystemStore:
    return SystemStore(settings.db_path)


def current_user(authorization: str | None = Header(default=None)) -> SessionUser:
    token = None
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
    user = store().get_user(token)
    if not user:
        raise HTTPException(status_code=401, detail="未登录或登录已失效")
    return user


def require_permission(user: SessionUser, permission: str) -> None:
    permissions = store().permissions_for(user)
    if not getattr(permissions, permission):
        raise HTTPException(status_code=403, detail="当前角色无权执行该操作")


def current_overview() -> DashboardOverviewResponse:
    extractor = FinancialMetricExtractor(settings.reports_dir)
    metric_snapshot = MetricSnapshotStore(settings.db_path).load_latest()
    if metric_snapshot is not None:
        return extractor.build_overview_from_metric_layer(metric_snapshot)
    return extractor.build_overview()


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/system/health", response_model=SystemHealthResponse)
def system_health(user: SessionUser = Depends(current_user)) -> SystemHealthResponse:
    require_permission(user, "can_manage_settings")
    return SystemHealthService(settings).build()


@router.post("/auth/login", response_model=LoginResponse)
def login(payload: LoginRequest) -> LoginResponse:
    try:
        return store().login(payload.username, payload.password)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="账号或密码不正确") from exc


@router.get("/auth/me", response_model=SessionUser)
def me(user: SessionUser = Depends(current_user)) -> SessionUser:
    return user


@router.get("/auth/permissions", response_model=PermissionSummary)
def permissions(user: SessionUser = Depends(current_user)) -> PermissionSummary:
    return store().permissions_for(user)


@router.get("/data-sources/reports", response_model=ReportScanResponse)
def list_reports() -> ReportScanResponse:
    scanner = ReportScanner(settings.reports_dir)
    return scanner.scan()


@router.get("/data-sources/reports/diagnostics", response_model=ReportDataSourceDiagnostics)
def report_source_diagnostics() -> ReportDataSourceDiagnostics:
    scanner = ReportScanner(settings.reports_dir)
    return scanner.diagnostics()


@router.post("/reports/rescan", response_model=ReportScanResponse)
def rescan_reports(user: SessionUser = Depends(current_user)) -> ReportScanResponse:
    require_permission(user, "can_rescan_reports")
    scanner = ReportScanner(settings.reports_dir)
    return scanner.scan()


@router.get("/report-uploads", response_model=list[ReportUploadRecord])
def report_uploads(user: SessionUser = Depends(current_user)) -> list[ReportUploadRecord]:
    require_permission(user, "can_rescan_reports")
    return ReportUploadStore(settings.db_path).list_uploads()


@router.post("/report-uploads/register", response_model=ReportUploadRecord)
def register_report_upload(payload: RegisterReportUploadRequest, user: SessionUser = Depends(current_user)) -> ReportUploadRecord:
    require_permission(user, "can_rescan_reports")
    try:
        return ReportUploadStore(settings.db_path).register(payload.source_path, user)
    except ValueError as exc:
        if str(exc) == "source_not_found":
            raise HTTPException(status_code=404, detail="上传源文件不存在") from exc
        if str(exc) == "unsupported_report_type":
            raise HTTPException(status_code=400, detail="仅支持 .xlsx / .xlsm 报表文件") from exc
        raise HTTPException(status_code=400, detail="报表登记失败，请检查文件格式") from exc


@router.post("/report-uploads/upload", response_model=ReportUploadRecord)
async def upload_report_file(file: UploadFile = File(...), user: SessionUser = Depends(current_user)) -> ReportUploadRecord:
    require_permission(user, "can_rescan_reports")
    try:
        content = await file.read()
        return ReportUploadStore(settings.db_path).register_bytes(file.filename or "report.xlsx", content, user)
    except ValueError as exc:
        if str(exc) == "unsupported_report_type":
            raise HTTPException(status_code=400, detail="仅支持 .xlsx / .xlsm 报表文件") from exc
        if str(exc) == "empty_file":
            raise HTTPException(status_code=400, detail="上传文件为空") from exc
        raise HTTPException(status_code=400, detail="报表上传失败，请检查 Excel 内容") from exc


@router.post("/report-uploads/{upload_id}/activate", response_model=ReportUploadRecord)
def activate_report_upload(upload_id: int, user: SessionUser = Depends(current_user)) -> ReportUploadRecord:
    require_permission(user, "can_rescan_reports")
    upload_store = ReportUploadStore(settings.db_path)
    try:
        record = upload_store.activate(upload_id, user)
        upload_store.materialize_effective_report(upload_id, settings.reports_dir)
        _refresh_decision_snapshots()
        return record
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="上传版本不存在") from exc


@router.get("/dashboard/overview", response_model=DashboardOverviewResponse)
def dashboard_overview() -> DashboardOverviewResponse:
    return current_overview()


@router.get("/metrics/periods", response_model=MetricLayerResponse)
def metric_periods() -> MetricLayerResponse:
    extractor = FinancialMetricExtractor(settings.reports_dir)
    return extractor.build_metric_layer()


@router.post("/metrics/snapshots/refresh", response_model=MetricSnapshotSummary)
def refresh_metric_snapshot() -> MetricSnapshotSummary:
    return _refresh_decision_snapshots()


@router.get("/metrics/snapshots", response_model=list[MetricSnapshotSummary])
def metric_snapshots() -> list[MetricSnapshotSummary]:
    return MetricSnapshotStore(settings.db_path).list_summaries()


@router.get("/metrics/snapshots/latest", response_model=MetricLayerResponse)
def latest_metric_snapshot() -> MetricLayerResponse:
    snapshot = MetricSnapshotStore(settings.db_path).load_latest()
    if snapshot is None:
        raise HTTPException(status_code=404, detail="尚未生成指标快照")
    return snapshot


@router.get("/insights/business", response_model=BusinessInsightResponse)
def business_insights() -> BusinessInsightResponse:
    return BusinessInsightService().build(current_overview())


@router.get("/insights/business/snapshots", response_model=list[BusinessInsightSnapshotSummary])
def business_insight_snapshots() -> list[BusinessInsightSnapshotSummary]:
    return BusinessInsightSnapshotStore(settings.db_path).list_summaries()


@router.get("/insights/business/snapshots/{period_key}", response_model=BusinessInsightResponse)
def business_insight_snapshot(period_key: str) -> BusinessInsightResponse:
    snapshot = BusinessInsightSnapshotStore(settings.db_path).load(period_key)
    if snapshot is None:
        raise HTTPException(status_code=404, detail="该期间尚未生成经营洞察快照")
    return snapshot


@router.get("/actions/center", response_model=ActionCenterResponse)
def action_center() -> ActionCenterResponse:
    overview = current_overview()
    insight = BusinessInsightService(persist_snapshots=False).build(overview)
    app_store = store()
    return ActionCenterService().build(overview, insight, app_store.get_action_states(), app_store.list_manual_actions())


@router.post("/actions/items", response_model=ActionItem)
def create_action_item(payload: ActionItemCreate, user: SessionUser = Depends(current_user)) -> ActionItem:
    require_permission(user, "can_manage_settings")
    return store().create_manual_action(payload, user)


@router.patch("/actions/items/{action_id}", response_model=ActionItem)
def update_action_item(action_id: str, payload: ActionItemUpdate, user: SessionUser = Depends(current_user)) -> ActionItem:
    require_permission(user, "can_manage_settings")
    app_store = store()
    app_store.update_action_state(action_id, payload, user)
    center = _current_action_center()
    action = next((item for item in center.items if item.id == action_id), None)
    if action is None:
        raise HTTPException(status_code=404, detail="行动项不存在或已不在当前经营上下文")
    return action


@router.get("/statement-tables/lens", response_model=StatementTableLensResponse)
def statement_table_lens() -> StatementTableLensResponse:
    builder = StatementTableLensBuilder(settings.reports_dir)
    return builder.build()


@router.get("/settings/management", response_model=ManagementSettings)
def get_management_settings(user: SessionUser = Depends(current_user)) -> ManagementSettings:
    return store().load_settings()


@router.put("/settings/management", response_model=ManagementSettings)
def put_management_settings(payload: ManagementSettings, user: SessionUser = Depends(current_user)) -> ManagementSettings:
    require_permission(user, "can_manage_settings")
    return store().save_settings(payload, user)


@router.get("/ai/providers", response_model=list[AiProviderPreset])
def ai_providers() -> list[AiProviderPreset]:
    return [
        AiProviderPreset(
            provider=preset.provider,
            label=preset.label,
            base_url=preset.base_url,
            wire_api=preset.wire_api,
            recommended_models=list(preset.recommended_models),
            api_key_hint=preset.api_key_hint,
            docs_url=preset.docs_url,
        )
        for preset in PROVIDER_PRESETS
    ]


@router.post("/ai/connection-test", response_model=AiConnectionTestResponse)
def ai_connection_test(
    payload: AiConnectionTestRequest, user: SessionUser = Depends(current_user)
) -> AiConnectionTestResponse:
    """Send one throwaway prompt so the user can validate their key before asking anything.

    Nothing about this call is stored: no audit row, no snapshot, no log line.
    """
    require_permission(user, "can_use_ai")
    config = payload.ai_config
    started = time.perf_counter()
    try:
        provider = build_provider(config)
        answer = provider.complete(
            [
                {"role": "system", "content": "你是连通性测试助手，只回复两个字：可用。"},
                {"role": "user", "content": "连通性测试"},
            ]
        )
    except AiProviderError as exc:
        return AiConnectionTestResponse(
            ok=False,
            message=redact_secrets(str(exc), config),
            provider=config.provider,
            model=config.model,
            latency_ms=int((time.perf_counter() - started) * 1000),
        )
    except Exception as exc:  # noqa: BLE001 - never let a raw provider error escape unredacted
        return AiConnectionTestResponse(
            ok=False,
            message=redact_secrets(f"调用模型服务失败：{exc}", config),
            provider=config.provider,
            model=config.model,
            latency_ms=int((time.perf_counter() - started) * 1000),
        )
    latency_ms = int((time.perf_counter() - started) * 1000)
    preview = answer.strip().replace("\n", " ")[:40]
    return AiConnectionTestResponse(
        ok=True,
        message=f"连接成功，模型已返回内容：{preview}" if preview else "连接成功。",
        provider=config.provider,
        model=config.model,
        latency_ms=latency_ms,
    )


@router.post("/ai/diagnosis", response_model=AiDiagnosisResponse)
def ai_diagnosis(payload: AiDiagnosisRequest, user: SessionUser = Depends(current_user)) -> AiDiagnosisResponse:
    require_permission(user, "can_use_ai")
    extractor = FinancialMetricExtractor(settings.reports_dir)
    overview = extractor.build_overview()
    diagnosis = AiDiagnosisService(payload.ai_config).diagnose(
        overview, payload.question, payload.period_key, payload.messages
    )
    store().record_ai_run(user, payload.question, diagnosis)
    return diagnosis


@router.get("/ai/runs", response_model=list[AiRunAuditEntry])
def ai_runs(user: SessionUser = Depends(current_user)) -> list[AiRunAuditEntry]:
    require_permission(user, "can_export_reports")
    return store().list_ai_runs()


@router.post("/ai/diagnosis/stream")
def ai_diagnosis_stream(payload: AiDiagnosisRequest, user: SessionUser = Depends(current_user)) -> StreamingResponse:
    require_permission(user, "can_use_ai")
    extractor = FinancialMetricExtractor(settings.reports_dir)
    overview = extractor.build_overview()
    service = AiDiagnosisService(payload.ai_config)

    def event_stream():
        try:
            for event in service.stream_diagnose(overview, payload.question, payload.period_key, payload.messages):
                event_type = event.get("type", "message")
                data = json.dumps(event, ensure_ascii=False)
                yield f"event: {event_type}\ndata: {data}\n\n"
        except Exception as exc:
            data = json.dumps({"type": "error", "message": f"AI 流式诊断失败：{exc}"}, ensure_ascii=False)
            yield f"event: error\ndata: {data}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/exports/management-report", response_model=ManagementReportExportResponse)
def export_management_report(payload: ManagementReportExportRequest, user: SessionUser = Depends(current_user)) -> ManagementReportExportResponse:
    require_permission(user, "can_export_reports")
    context = _management_report_context(payload, user)
    file_name = f"经营诊断报告-{context.period_key}.md"
    content = ManagementReportBuilder(context).build_markdown()
    audit_id = store().record_export(user, "markdown", context.period_key, file_name)
    return ManagementReportExportResponse(
        audit_id=audit_id,
        file_name=file_name,
        content_type="text/markdown",
        content=content,
        generated_at=context.generated_at,
    )


@router.post("/exports/management-report/file")
def export_management_report_file(payload: ManagementReportExportRequest, user: SessionUser = Depends(current_user)) -> StreamingResponse:
    require_permission(user, "can_export_reports")
    context = _management_report_context(payload, user)
    builder = ManagementReportBuilder(context)
    export_format = payload.format.lower()
    if export_format == "pdf":
        content = builder.build_pdf()
        file_name = f"经营诊断报告-{context.period_key}.pdf"
        content_type = "application/pdf"
    elif export_format in {"excel", "xlsx"}:
        content = builder.build_excel()
        file_name = f"经营诊断报告-{context.period_key}.xlsx"
        content_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        export_format = "excel"
    else:
        raise HTTPException(status_code=400, detail="仅支持 pdf / excel 导出")
    store().record_export(user, export_format, context.period_key, file_name)
    return StreamingResponse(
        BytesIO(content),
        media_type=content_type,
        headers={"Content-Disposition": _download_header(file_name)},
    )


@router.get("/exports/audit", response_model=list[ExportAuditEntry])
def export_audit(user: SessionUser = Depends(current_user)) -> list[ExportAuditEntry]:
    require_permission(user, "can_export_reports")
    return store().list_exports()


@router.get("/audit/events", response_model=list[AuditEvent])
def audit_events(user: SessionUser = Depends(current_user)) -> list[AuditEvent]:
    require_permission(user, "can_export_reports")
    app_store = store()
    events = app_store.list_audit_events(limit=50)
    events.extend(
        AuditEvent(
            event_type="export",
            actor=item.user_id,
            role=item.role,
            target=item.file_name,
            period_key=item.period_key,
            status=item.export_type,
            created_at=item.created_at,
        )
        for item in store().list_exports(limit=50)
    )
    events.extend(
        AuditEvent(
            event_type="report_upload",
            actor=item.uploaded_by,
            role="finance",
            target=item.file_name,
            period_key=item.period_key,
            status=item.review_status,
            created_at=item.reviewed_at or item.uploaded_at,
        )
        for item in ReportUploadStore(settings.db_path).list_uploads()
    )
    return sorted(events, key=lambda item: item.created_at, reverse=True)


def _current_action_center() -> ActionCenterResponse:
    overview = current_overview()
    insight = BusinessInsightService(persist_snapshots=False).build(overview)
    app_store = store()
    return ActionCenterService().build(overview, insight, app_store.get_action_states(), app_store.list_manual_actions())


def _management_report_context(payload: ManagementReportExportRequest, user: SessionUser) -> ManagementReportContext:
    overview = current_overview()
    insight = BusinessInsightService(persist_snapshots=False).build(overview)
    metric_snapshot = MetricSnapshotStore(settings.db_path).list_summaries(limit=1)
    metric = next((item for item in overview.period_metrics if item.period_key == payload.period_key), overview.latest_metric)
    period_key = metric.period_key if metric else overview.latest_period or "unknown"
    return ManagementReportContext(
        overview=overview,
        metric=metric,
        insight=insight,
        metric_snapshot=metric_snapshot[0] if metric_snapshot else None,
        period_key=period_key,
        user_name=user.name,
        generated_at=datetime.now().isoformat(timespec="seconds"),
    )


def _refresh_decision_snapshots() -> MetricSnapshotSummary:
    extractor = FinancialMetricExtractor(settings.reports_dir)
    layer = extractor.build_metric_layer()
    metric_store = MetricSnapshotStore(settings.db_path)
    snapshot_id = metric_store.save(layer)
    overview = extractor.build_overview_from_metric_layer(layer)
    BusinessInsightService(persist_snapshots=True).build(overview)
    return next(item for item in metric_store.list_summaries() if item.id == snapshot_id)


def _download_header(file_name: str) -> str:
    ascii_name = file_name.encode("ascii", "ignore").decode("ascii") or "management-report"
    return f"attachment; filename={ascii_name}; filename*=UTF-8''{quote(file_name)}"
