#!/usr/bin/env bash
# scripts/api.sh — standalone production-ish entry for @holiday/api
# Intended for systemd / system-cron / direct invocation (no Docker).
set -euo pipefail

PORT="${PORT:-4000}"
LOG_LEVEL="${LOG_LEVEL:-info}"
HOST="${HOST:-0.0.0.0}"

# Resolve repo root from this script's location.
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO_ROOT"

DB_PATH="${DB_PATH:-${REPO_ROOT}/data/holiday.db}"
mkdir -p "$(dirname "$DB_PATH")"

# Build on-demand if any required dist/ is missing (e.g., fresh clone, CI checkout).
if [[ ! -d apps/api/dist || ! -d packages/shared/dist || ! -d packages/db/dist ]]; then
  echo "[api] dist/ missing — building workspace packages ..."
  if ! command -v pnpm >/dev/null 2>&1; then
    export PATH="$PATH:$(npm config get prefix)/bin"
  fi
  # frozen-lockfile is non-negotiable: if it's out of date, surface the failure loudly
  # rather than silently drifting the resolved set away from what's committed.
  pnpm install --frozen-lockfile
  pnpm --filter @holiday/shared build
  pnpm --filter @holiday/db build
  pnpm --filter @holiday/api build
fi

echo "[api] starting on ${HOST}:${PORT} (db: ${DB_PATH}, log: ${LOG_LEVEL})"

# exec so the Node process replaces this shell (clean PID, clean signals).
exec env \
  PORT="$PORT" \
  HOST="$HOST" \
  DB_PATH="$DB_PATH" \
  LOG_LEVEL="$LOG_LEVEL" \
  node apps/api/dist/server.js
