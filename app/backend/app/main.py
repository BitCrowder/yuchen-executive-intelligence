from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router
from app.core.config import APP_VERSION, settings

app = FastAPI(
    title="Yuchen Executive Intelligence API",
    version=APP_VERSION,
    description="报表读取、统一指标、经营洞察、行动闭环、BYOK AI 诊断与导出审计接口。",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router, prefix="/api")


@app.get("/")
def root() -> dict[str, str]:
    return {"service": "yuchen-executive-intelligence", "status": "ok"}

