#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_DIR="${ROOT_DIR}/backups/${STAMP}"

mkdir -p "${BACKUP_DIR}"

if [ -f "${ROOT_DIR}/data/app.db" ]; then
  cp "${ROOT_DIR}/data/app.db" "${BACKUP_DIR}/app.db"
fi

if [ -d "${ROOT_DIR}/app/backend/data/uploads" ]; then
  tar -czf "${BACKUP_DIR}/uploads.tar.gz" -C "${ROOT_DIR}/app/backend/data" uploads
fi

echo "备份完成：${BACKUP_DIR}"
