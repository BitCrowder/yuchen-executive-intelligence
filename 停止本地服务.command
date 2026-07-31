#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

clear
printf '昱辰精密经营智能驾驶舱 - 停止本地服务\n'
printf '====================================\n\n'

bash "${SCRIPT_DIR}/scripts/stop-local.sh"

printf '\n按任意键关闭此窗口。'
read -r -n 1 _ || true
