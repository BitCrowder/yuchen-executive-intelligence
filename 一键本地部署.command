#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

clear
printf '昱辰精密经营智能驾驶舱 - 本地一键部署\n'
printf '====================================\n\n'

bash "${SCRIPT_DIR}/scripts/bootstrap-local.sh"

printf '\n部署窗口可以保持打开；如需关闭服务，请双击“停止本地服务.command”。\n'
printf '按任意键关闭此窗口。'
read -r -n 1 _ || true
