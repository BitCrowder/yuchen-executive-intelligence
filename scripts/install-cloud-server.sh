#!/usr/bin/env bash
set -Eeuo pipefail

APP_NAME="${APP_NAME:-yuchen-executive-intelligence}"
APP_USER="${APP_USER:-yuchen}"
APP_ROOT="${APP_ROOT:-/opt/${APP_NAME}}"
REPORTS_DIR="${REPORTS_DIR:-${APP_ROOT}/reports}"
BACKEND_HOST="${BACKEND_HOST:-127.0.0.1}"
BACKEND_PORT="${BACKEND_PORT:-8000}"
SERVER_NAME="${SERVER_NAME:-_}"
CORS_ORIGINS="${CORS_ORIGINS:-http://localhost,http://127.0.0.1}"
APP_LOGIN_USERNAME="${APP_LOGIN_USERNAME:-demo_owner}"
APP_LOGIN_PASSWORD="${APP_LOGIN_PASSWORD:-demo-password-change-me}"
PYTHON_BIN="${PYTHON_BIN:-}"

log() {
  printf '\033[1;32m[deploy]\033[0m %s\n' "$*"
}

die() {
  printf '\033[1;31m[deploy:error]\033[0m %s\n' "$*" >&2
  exit 1
}

require_root() {
  if [[ "$(id -u)" != "0" ]]; then
    die "请用 root 执行，或使用 sudo bash scripts/install-cloud-server.sh"
  fi
}

detect_pkg_manager() {
  if command -v dnf >/dev/null 2>&1; then
    echo dnf
  elif command -v yum >/dev/null 2>&1; then
    echo yum
  elif command -v apt-get >/dev/null 2>&1; then
    echo apt
  else
    die "未找到 dnf/yum/apt-get，无法自动安装依赖"
  fi
}

install_system_packages() {
  local pm
  pm="$(detect_pkg_manager)"
  log "安装系统依赖：nginx、python、node、npm、rsync"
  if [[ "$pm" == "apt" ]]; then
    apt-get update
    DEBIAN_FRONTEND=noninteractive apt-get install -y nginx python3 python3-venv python3-pip nodejs npm rsync curl
  elif [[ "$pm" == "dnf" ]]; then
    dnf install -y nginx python3.11 python3.11-pip nodejs npm rsync curl
  else
    yum install -y nginx python3.11 python3.11-pip nodejs npm rsync curl || yum install -y nginx python3 python3-pip nodejs npm rsync curl
  fi
}

detect_python_bin() {
  if [[ -n "$PYTHON_BIN" ]]; then
    command -v "$PYTHON_BIN" >/dev/null 2>&1 || die "指定的 PYTHON_BIN 不存在：${PYTHON_BIN}"
    return
  fi
  if command -v python3.11 >/dev/null 2>&1; then
    PYTHON_BIN="python3.11"
  elif command -v python3.10 >/dev/null 2>&1; then
    PYTHON_BIN="python3.10"
  elif command -v python3 >/dev/null 2>&1; then
    PYTHON_BIN="python3"
  else
    die "未找到 Python 3"
  fi
  log "使用 Python：$($PYTHON_BIN --version)"
}

ensure_user_and_dirs() {
  if ! id "$APP_USER" >/dev/null 2>&1; then
    log "创建运行用户：${APP_USER}"
    useradd --system --home "$APP_ROOT" --shell /sbin/nologin "$APP_USER"
  fi
  mkdir -p "$APP_ROOT" "$REPORTS_DIR" "${APP_ROOT}/data" "${APP_ROOT}/logs"
  chown -R "$APP_USER:$APP_USER" "$APP_ROOT"
}

write_env_file_if_missing() {
  local env_file="${APP_ROOT}/app/backend/.env"
  if [[ -f "$env_file" ]]; then
    log "保留已有后端环境文件：${env_file}"
    ensure_env_key "$env_file" "REPORTS_DIR" "\"${REPORTS_DIR}\""
    ensure_env_key "$env_file" "APP_DB_PATH" "\"${APP_ROOT}/data/app.db\""
    ensure_env_key "$env_file" "CORS_ORIGINS" "\"${CORS_ORIGINS}\""
    ensure_env_key "$env_file" "APP_LOGIN_USERNAME" "\"${APP_LOGIN_USERNAME}\""
    ensure_env_key "$env_file" "APP_LOGIN_PASSWORD" "\"${APP_LOGIN_PASSWORD}\""
    return
  fi
  log "创建后端环境文件：${env_file}"
  cat >"$env_file" <<EOF
REPORTS_DIR="${REPORTS_DIR}"
APP_DB_PATH="${APP_ROOT}/data/app.db"
CORS_ORIGINS="${CORS_ORIGINS}"
APP_LOGIN_USERNAME="${APP_LOGIN_USERNAME}"
APP_LOGIN_PASSWORD="${APP_LOGIN_PASSWORD}"
EOF
  chown "$APP_USER:$APP_USER" "$env_file"
  chmod 600 "$env_file"
  warn "已写入示例登录凭据，请立即修改 ${env_file} 中的 APP_LOGIN_PASSWORD。"
}

ensure_env_key() {
  local env_file="$1"
  local key="$2"
  local value="$3"
  if grep -q "^${key}=" "$env_file"; then
    return
  fi
  printf '%s=%s\n' "$key" "$value" >>"$env_file"
}

build_frontend() {
  log "构建前端静态资源，API 使用 /api"
  cd "${APP_ROOT}/app/frontend"
  npm ci
  VITE_API_BASE_URL="/api" npm run build
}

setup_backend() {
  log "创建 Python 虚拟环境并安装后端依赖"
  cd "${APP_ROOT}/app/backend"
  rm -rf .venv
  "$PYTHON_BIN" -m venv .venv
  .venv/bin/pip install --upgrade pip
  .venv/bin/pip install -r requirements.txt
  chown -R "$APP_USER:$APP_USER" "${APP_ROOT}/app/backend/.venv" "${APP_ROOT}/data" "${APP_ROOT}/logs"
}

write_systemd_service() {
  log "写入 systemd 服务：${APP_NAME}.service"
  cat >"/etc/systemd/system/${APP_NAME}.service" <<EOF
[Unit]
Description=Yuchen Executive Intelligence FastAPI backend
After=network.target

[Service]
Type=simple
User=${APP_USER}
Group=${APP_USER}
WorkingDirectory=${APP_ROOT}/app/backend
EnvironmentFile=${APP_ROOT}/app/backend/.env
ExecStart=${APP_ROOT}/app/backend/.venv/bin/uvicorn app.main:app --host ${BACKEND_HOST} --port ${BACKEND_PORT}
Restart=always
RestartSec=5
StandardOutput=append:${APP_ROOT}/logs/backend.log
StandardError=append:${APP_ROOT}/logs/backend-error.log

[Install]
WantedBy=multi-user.target
EOF
  systemctl daemon-reload
  systemctl enable "${APP_NAME}.service"
  systemctl restart "${APP_NAME}.service"
}

write_nginx_site() {
  log "配置 nginx：前端静态文件 + /api 反向代理"
  local nginx_conf="/etc/nginx/conf.d/${APP_NAME}.conf"
  cat >"$nginx_conf" <<EOF
server {
    listen 80;
    server_name ${SERVER_NAME};

    client_max_body_size 64m;
    root ${APP_ROOT}/app/frontend/dist;
    index index.html;

    location /api/ {
        proxy_pass http://${BACKEND_HOST}:${BACKEND_PORT}/api/;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 120s;
    }

    location / {
        try_files \$uri \$uri/ /index.html;
    }
}
EOF
  nginx -t
  systemctl enable nginx
  systemctl restart nginx
}

verify_install() {
  log "验证后端健康检查"
  local attempt
  for attempt in $(seq 1 30); do
    if curl -fsS "http://${BACKEND_HOST}:${BACKEND_PORT}/api/health" >/tmp/${APP_NAME}-health.json 2>/dev/null; then
      break
    fi
    if [[ "$attempt" == "30" ]]; then
      systemctl status "${APP_NAME}.service" --no-pager -l || true
      journalctl -u "${APP_NAME}.service" -n 80 --no-pager || true
      die "后端健康检查失败，请查看上方服务日志。"
    fi
    sleep 1
  done
  log "验证 nginx 入口"
  curl -fsS "http://127.0.0.1/" >/dev/null
  log "部署完成：请通过服务器公网地址访问，例如 http://<your-server-host>/"
  log "后端日志：journalctl -u ${APP_NAME}.service -f"
}

main() {
  require_root
  [[ -d "${APP_ROOT}/app/backend" ]] || die "未找到 ${APP_ROOT}/app/backend。请先把项目上传到 ${APP_ROOT}"
  [[ -d "${APP_ROOT}/app/frontend" ]] || die "未找到 ${APP_ROOT}/app/frontend。请先把项目上传到 ${APP_ROOT}"
  install_system_packages
  detect_python_bin
  ensure_user_and_dirs
  write_env_file_if_missing
  build_frontend
  setup_backend
  write_systemd_service
  write_nginx_site
  verify_install
}

main "$@"
