#!/usr/bin/env bash
set -Eeuo pipefail

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PID_DIR="${PROJECT_ROOT}/.local-runtime/pids"

COLOR_GREEN=$'\033[1;32m'
COLOR_YELLOW=$'\033[1;33m'
COLOR_RESET=$'\033[0m'

log() {
  printf '%s[local-stop]%s %s\n' "$COLOR_GREEN" "$COLOR_RESET" "$*"
}

warn() {
  printf '%s[local-stop:warn]%s %s\n' "$COLOR_YELLOW" "$COLOR_RESET" "$*"
}

stop_one() {
  local name="$1"
  local pid_file="${PID_DIR}/${name}.pid"
  if [[ ! -f "$pid_file" ]]; then
    warn "${name} 没有运行记录"
    return
  fi

  local pid
  pid="$(cat "$pid_file" || true)"
  if [[ -n "$pid" ]] && kill -0 "$pid" >/dev/null 2>&1; then
    log "停止 ${name}：${pid}"
    kill "$pid" >/dev/null 2>&1 || true
    sleep 1
    if kill -0 "$pid" >/dev/null 2>&1; then
      kill -9 "$pid" >/dev/null 2>&1 || true
    fi
  else
    warn "${name} 进程已不存在"
  fi
  rm -f "$pid_file"
}

stop_one frontend
stop_one backend
log "本地服务已停止"
