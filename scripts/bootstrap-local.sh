#!/usr/bin/env bash
set -Eeuo pipefail

APP_NAME="昱辰精密经营智能驾驶舱"
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND_DIR="${PROJECT_ROOT}/app/backend"
FRONTEND_DIR="${PROJECT_ROOT}/app/frontend"
RUNTIME_DIR="${PROJECT_ROOT}/.local-runtime"
LOG_DIR="${RUNTIME_DIR}/logs"
PID_DIR="${RUNTIME_DIR}/pids"
BACKEND_HOST="${BACKEND_HOST:-127.0.0.1}"
BACKEND_PORT="${BACKEND_PORT:-8000}"
FRONTEND_PORT="${FRONTEND_PORT:-5173}"
LOGIN_USERNAME="${LOGIN_USERNAME:-demo_owner}"
LOGIN_PASSWORD="${LOGIN_PASSWORD:-demo-password-change-me}"
OPEN_BROWSER="${OPEN_BROWSER:-1}"

COLOR_GREEN=$'\033[1;32m'
COLOR_BLUE=$'\033[1;34m'
COLOR_YELLOW=$'\033[1;33m'
COLOR_RED=$'\033[1;31m'
COLOR_RESET=$'\033[0m'

log() {
  printf '%s[local-deploy]%s %s\n' "$COLOR_GREEN" "$COLOR_RESET" "$*"
}

warn() {
  printf '%s[local-deploy:warn]%s %s\n' "$COLOR_YELLOW" "$COLOR_RESET" "$*" >&2
}

die() {
  printf '%s[local-deploy:error]%s %s\n' "$COLOR_RED" "$COLOR_RESET" "$*" >&2
  exit 1
}

command_exists() {
  command -v "$1" >/dev/null 2>&1
}

version_major() {
  "$1" --version 2>/dev/null | sed -E 's/[^0-9]*([0-9]+).*/\1/'
}

hash_file() {
  if command_exists shasum; then
    shasum -a 256 "$1" | awk '{print $1}'
  elif command_exists sha256sum; then
    sha256sum "$1" | awk '{print $1}'
  else
    stat -f '%m-%z' "$1" 2>/dev/null || stat -c '%Y-%s' "$1"
  fi
}

open_url() {
  local url="$1"
  if command_exists open; then
    open "$url" >/dev/null 2>&1 || true
  elif command_exists xdg-open; then
    xdg-open "$url" >/dev/null 2>&1 || true
  elif command_exists start; then
    start "$url" >/dev/null 2>&1 || true
  fi
}

detect_python() {
  if [[ -n "${PYTHON_BIN:-}" ]] && command_exists "$PYTHON_BIN"; then
    echo "$PYTHON_BIN"
    return
  fi
  for candidate in python3.12 python3.11 python3.10 python3; do
    if command_exists "$candidate"; then
      local major
      major="$(version_major "$candidate")"
      if [[ "$major" -ge 3 ]]; then
        echo "$candidate"
        return
      fi
    fi
  done
  die "未找到 Python 3。请先安装 Python 3.10+，再重新双击本脚本。"
}

detect_node() {
  command_exists node || die "未找到 Node.js。请先安装 Node.js 18+，再重新双击本脚本。"
  command_exists npm || die "未找到 npm。请重新安装 Node.js 18+，确认 npm 可用。"
  local node_major
  node_major="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
  if [[ "$node_major" -lt 18 ]]; then
    die "当前 Node.js 版本过低：$(node --version)。请安装 Node.js 18+。"
  fi
}

detect_reports_dir() {
  if [[ -n "${REPORTS_DIR:-}" ]]; then
    mkdir -p "$REPORTS_DIR"
    cd "$REPORTS_DIR" && pwd
    return
  fi

  local candidates=(
    "${PROJECT_ROOT}/demo_reports"
    "${PROJECT_ROOT}/reports"
  )

  for candidate in "${candidates[@]}"; do
    if [[ -d "$candidate" ]]; then
      cd "$candidate" && pwd
      return
    fi
  done

  mkdir -p "${PROJECT_ROOT}/demo_reports"
  warn "未找到报表目录，已创建：${PROJECT_ROOT}/demo_reports。请运行 python scripts/generate_demo_reports.py 生成演示数据，或放入自己的 Excel 报表后点击页面里的“重新扫描”。"
  cd "${PROJECT_ROOT}/demo_reports" && pwd
}

write_backend_env() {
  local reports_dir="$1"
  local env_file="${BACKEND_DIR}/.env"

  if [[ ! -f "$env_file" ]]; then
    cp "${BACKEND_DIR}/.env.example" "$env_file"
  fi

  set_env_value "$env_file" "REPORTS_DIR" "$reports_dir"
  set_env_value "$env_file" "APP_LOGIN_USERNAME" "$LOGIN_USERNAME"
  set_env_value "$env_file" "APP_LOGIN_PASSWORD" "$LOGIN_PASSWORD"
}

write_frontend_env() {
  local env_file="${FRONTEND_DIR}/.env"
  set_env_value "$env_file" "VITE_API_BASE_URL" "http://${BACKEND_HOST}:${BACKEND_PORT}/api"
}

set_env_value() {
  local file="$1"
  local key="$2"
  local value="$3"
  touch "$file"
  if grep -qE "^${key}=" "$file"; then
    local escaped
    escaped="$(printf '%s' "$value" | sed 's/[\/&]/\\&/g')"
    sed -i.bak -E "s/^${key}=.*/${key}=\"${escaped}\"/" "$file"
    rm -f "${file}.bak"
  else
    printf '%s="%s"\n' "$key" "$value" >> "$file"
  fi
}

install_backend_deps() {
  local python_bin="$1"
  local venv_dir="${BACKEND_DIR}/.venv"
  local requirements="${BACKEND_DIR}/requirements.txt"
  local stamp="${RUNTIME_DIR}/backend-requirements.sha256"
  local current_hash
  current_hash="$(hash_file "$requirements")"

  if [[ ! -x "${venv_dir}/bin/python" ]]; then
    log "创建 Python 虚拟环境"
    "$python_bin" -m venv "$venv_dir"
  fi

  "${venv_dir}/bin/python" -m pip install --upgrade pip setuptools wheel >/dev/null

  if [[ ! -f "$stamp" ]] || [[ "$(cat "$stamp")" != "$current_hash" ]]; then
    log "安装后端依赖"
    "${venv_dir}/bin/python" -m pip install -r "$requirements"
    printf '%s' "$current_hash" > "$stamp"
  else
    log "后端依赖已是最新"
  fi
}

install_frontend_deps() {
  local package_json="${FRONTEND_DIR}/package.json"
  local stamp="${RUNTIME_DIR}/frontend-package.sha256"
  local current_hash
  current_hash="$(hash_file "$package_json")"

  if [[ ! -d "${FRONTEND_DIR}/node_modules" ]] || [[ ! -f "$stamp" ]] || [[ "$(cat "$stamp")" != "$current_hash" ]]; then
    log "安装前端依赖"
    (cd "$FRONTEND_DIR" && npm install)
    printf '%s' "$current_hash" > "$stamp"
  else
    log "前端依赖已是最新"
  fi
}

pid_is_alive() {
  local pid="$1"
  [[ -n "$pid" ]] && kill -0 "$pid" >/dev/null 2>&1
}

stop_old_processes() {
  for name in backend frontend; do
    local pid_file="${PID_DIR}/${name}.pid"
    if [[ -f "$pid_file" ]]; then
      local pid
      pid="$(cat "$pid_file" || true)"
      if pid_is_alive "$pid"; then
        log "停止旧的 ${name} 进程：${pid}"
        kill "$pid" >/dev/null 2>&1 || true
        sleep 1
      fi
      rm -f "$pid_file"
    fi
  done
}

port_is_busy() {
  local port="$1"
  if command_exists lsof; then
    lsof -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1
  else
    return 1
  fi
}

ensure_port_available() {
  local port="$1"
  local label="$2"
  if port_is_busy "$port"; then
    if release_project_port "$port"; then
      return
    fi
    die "${label} 端口 ${port} 已被其他程序占用。请关闭占用程序，或用 ${label}_PORT=新端口 运行脚本。"
  fi
}

release_project_port() {
  local port="$1"
  command_exists lsof || return 1
  local pids
  pids="$(lsof -tiTCP:"$port" -sTCP:LISTEN 2>/dev/null | tr '\n' ' ' || true)"
  [[ -n "$pids" ]] || return 1

  local released=0
  local pid
  for pid in $pids; do
    local command_line
    command_line="$(ps -p "$pid" -o command= 2>/dev/null || true)"
    if [[ "$command_line" == *"$PROJECT_ROOT"* ]]; then
      log "清理同项目旧进程：${pid}"
      kill "$pid" >/dev/null 2>&1 || true
      released=1
    fi
  done

  if [[ "$released" == "1" ]]; then
    sleep 1
    ! port_is_busy "$port"
  else
    return 1
  fi
}

start_backend() {
  log "启动后端服务：http://${BACKEND_HOST}:${BACKEND_PORT}"
  (
    cd "$BACKEND_DIR"
    nohup .venv/bin/python -m uvicorn app.main:app --host "$BACKEND_HOST" --port "$BACKEND_PORT" \
      > "${LOG_DIR}/backend.log" 2>&1 &
    echo $! > "${PID_DIR}/backend.pid"
  )
}

start_frontend() {
  log "启动前端服务：http://${BACKEND_HOST}:${FRONTEND_PORT}"
  (
    cd "$FRONTEND_DIR"
    nohup npm run dev -- --host "$BACKEND_HOST" --port "$FRONTEND_PORT" \
      > "${LOG_DIR}/frontend.log" 2>&1 &
    echo $! > "${PID_DIR}/frontend.pid"
  )
}

wait_for_url() {
  local url="$1"
  local label="$2"
  local max_attempts=45
  local attempt
  for ((attempt = 1; attempt <= max_attempts; attempt += 1)); do
    if command_exists curl && curl -fsS "$url" >/dev/null 2>&1; then
      log "${label} 已就绪"
      return
    fi
    sleep 1
  done
  warn "${label} 启动较慢，请查看日志：${LOG_DIR}"
}

print_done() {
  local reports_dir="$1"
  local app_url="http://${BACKEND_HOST}:${FRONTEND_PORT}/"
  printf '\n%s%s 本地部署完成%s\n' "$COLOR_BLUE" "$APP_NAME" "$COLOR_RESET"
  printf '访问地址：%s\n' "$app_url"
  printf '登录账号：%s\n' "$LOGIN_USERNAME"
  printf '登录密码：%s\n' "$LOGIN_PASSWORD"
  printf '报表目录：%s\n' "$reports_dir"
  printf '运行日志：%s\n' "$LOG_DIR"
  printf '\n关闭服务：双击或执行 scripts/stop-local.sh\n'
  printf '重新启动：再次双击 一键本地部署.command\n\n'
}

main() {
  cd "$PROJECT_ROOT"
  mkdir -p "$RUNTIME_DIR" "$LOG_DIR" "$PID_DIR"

  log "开始本地部署：${PROJECT_ROOT}"
  local python_bin
  python_bin="$(detect_python)"
  detect_node

  local reports_dir
  reports_dir="$(detect_reports_dir)"
  write_backend_env "$reports_dir"
  write_frontend_env

  install_backend_deps "$python_bin"
  install_frontend_deps

  stop_old_processes
  ensure_port_available "$BACKEND_PORT" "BACKEND"
  ensure_port_available "$FRONTEND_PORT" "FRONTEND"

  start_backend
  wait_for_url "http://${BACKEND_HOST}:${BACKEND_PORT}/api/health" "后端"
  start_frontend
  wait_for_url "http://${BACKEND_HOST}:${FRONTEND_PORT}/" "前端"

  print_done "$reports_dir"
  if [[ "$OPEN_BROWSER" != "0" ]]; then
    open_url "http://${BACKEND_HOST}:${FRONTEND_PORT}/"
  fi
}

main "$@"
