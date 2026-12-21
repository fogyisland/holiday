#!/usr/bin/env bash
# scripts/api.sh — 对外统一入口，一个端口
#
#   :3856  Fastify —— /api/v1/* 走原生 API 路由（虚拟目录）
#                    其余路径交给同进程内的 Next.js 渲染站点
#
# 单进程、单端口：不需要 Nginx、不需要第二个内部端口。
# 站点构建产物缺失时只启动 API（警告但不影响 API 可用）。
#
# 端口的真相源是仓库根 package.json 的 config.port——环境变量 PORT 可覆盖。
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO_ROOT"

PORT="${PORT:-$(node -p "require('$REPO_ROOT/package.json').config?.port ?? 3856")}"
LOG_LEVEL="${LOG_LEVEL:-info}"
HOST="${HOST:-0.0.0.0}"
# 站点目录；置空（WEB_APP_DIR=）则只提供 API。
WEB_APP_DIR="${WEB_APP_DIR-$(cd "$(dirname "$0")/.." && pwd)/apps/web}"

DB_PATH="${DB_PATH:-${REPO_ROOT}/data/holiday.db}"
mkdir -p "$(dirname "$DB_PATH")"

# Build on-demand if any required dist/ is missing (e.g., fresh clone, CI checkout).
if [[ ! -d apps/api/dist || ! -d packages/shared/dist || ! -d packages/db/dist ]]; then
  echo "[api] dist/ missing — building workspace packages ..."
  # frozen-lockfile is non-negotiable: if it's out of date, surface the failure loudly
  # rather than silently drifting the resolved set away from what's committed.
  npm ci
  npm run build --workspace @holiday/shared
  npm run build --workspace @holiday/db
  npm run build --workspace @holiday/api
fi

# 站点构建产物：没有也能起（只提供 API）。
if [[ ! -f "${WEB_APP_DIR}/.next/BUILD_ID" ]]; then
  echo "[api] 站点构建产物缺失（${WEB_APP_DIR}/.next/BUILD_ID）——本次只提供 API。"
  echo "[api] 需要站点请先执行：npm run build --workspace @holiday/web"
fi

echo "[api] starting on ${HOST}:${PORT} (db: ${DB_PATH}, log: ${LOG_LEVEL}, web: ${WEB_APP_DIR:-none})"

# exec so the Node process replaces this shell (clean PID, clean signals).
exec env \
  PORT="$PORT" \
  HOST="$HOST" \
  DB_PATH="$DB_PATH" \
  LOG_LEVEL="$LOG_LEVEL" \
  WEB_APP_DIR="$WEB_APP_DIR" \
  node apps/api/dist/server.js
