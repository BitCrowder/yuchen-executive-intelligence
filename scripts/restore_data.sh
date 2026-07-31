#!/usr/bin/env bash
set -euo pipefail

if [ $# -ne 1 ]; then
  echo "用法：scripts/restore_data.sh backups/YYYYMMDD-HHMMSS"
  exit 1
fi

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKUP_DIR="$1"

mkdir -p "${ROOT_DIR}/data"

if [ -f "${BACKUP_DIR}/app.db" ]; then
  cp "${BACKUP_DIR}/app.db" "${ROOT_DIR}/data/app.db"
fi

if [ -f "${BACKUP_DIR}/uploads.tar.gz" ]; then
  mkdir -p "${ROOT_DIR}/app/backend/data"
  tar -xzf "${BACKUP_DIR}/uploads.tar.gz" -C "${ROOT_DIR}/app/backend/data"
fi

echo "恢复完成：${BACKUP_DIR}"
