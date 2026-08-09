import os
from pathlib import Path

from pydantic import BaseModel, Field

APP_VERSION = "0.1.0"

DEMO_LOGIN_USERNAME = "demo_owner"
DEMO_LOGIN_PASSWORD = "demo-password-change-me"
TRUE_ENV_VALUES = {"1", "true", "yes", "on"}


def _project_root() -> Path:
    return Path(__file__).resolve().parents[4]


def _backend_root() -> Path:
    return Path(__file__).resolve().parents[3]


def _env(name: str, default: str | None = None) -> str | None:
    """Read an environment variable, treating blank values as unset."""
    value = os.getenv(name)
    if value is None or not value.strip():
        return default
    return value.strip()


def _env_bool(name: str, default: bool = False) -> bool:
    value = _env(name)
    if value is None:
        return default
    return value.lower() in TRUE_ENV_VALUES


def _load_local_env() -> None:
    env_path = _backend_root() / ".env"
    if not env_path.exists():
        return
    for line in env_path.read_text(encoding="utf-8").splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or "=" not in stripped:
            continue
        key, value = stripped.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_local_env()


class Settings(BaseModel):
    app_env: str = Field(default_factory=lambda: _env("APP_ENV", "development") or "development")
    reports_dir: Path = Field(
        default_factory=lambda: Path(_env("REPORTS_DIR") or _project_root() / "demo_reports")
    )
    db_path: Path = Field(
        default_factory=lambda: Path(_env("APP_DB_PATH") or _backend_root() / "data" / "app.db")
    )
    cors_origins: list[str] = Field(
        default_factory=lambda: [
            origin.strip()
            for origin in (
                _env("CORS_ORIGINS", "http://127.0.0.1:5173,http://localhost:5173") or ""
            ).split(",")
            if origin.strip()
        ]
    )
    login_username: str = Field(
        default_factory=lambda: _env("APP_LOGIN_USERNAME", DEMO_LOGIN_USERNAME) or DEMO_LOGIN_USERNAME
    )
    login_password: str = Field(
        default_factory=lambda: _env("APP_LOGIN_PASSWORD", DEMO_LOGIN_PASSWORD) or DEMO_LOGIN_PASSWORD
    )
    allow_demo_credentials_in_production: bool = Field(
        default_factory=lambda: _env_bool("APP_ALLOW_DEMO_CREDENTIALS_IN_PRODUCTION")
    )

    @property
    def is_production(self) -> bool:
        return self.app_env.lower() in {"production", "prod"}

    @property
    def uses_demo_credentials(self) -> bool:
        return (
            self.login_username == DEMO_LOGIN_USERNAME
            or self.login_password == DEMO_LOGIN_PASSWORD
        )


def validate_settings(candidate: Settings) -> Settings:
    if (
        candidate.is_production
        and candidate.uses_demo_credentials
        and not candidate.allow_demo_credentials_in_production
    ):
        raise RuntimeError(
            "APP_ENV=production 时不允许使用示例登录凭据。"
            "请设置独立登录凭据；仅公开演示部署可显式开启 "
            "APP_ALLOW_DEMO_CREDENTIALS_IN_PRODUCTION=true。"
        )
    return candidate


settings = validate_settings(Settings())
