#!/usr/bin/env bash
# scripts/api.sh — 对外统一入口，一个端口
#
#   :3856  Fastify —— /api/v1/* 走原生 API 路由（虚拟目录）
#                    其余路径交给同进程内的 Next.js 渲染站点
#
# 单进程、单端口：不需要 Nginx、不需要第二个内部端口。
# 实际构建/启动逻辑统一委托给 scripts/start.mjs：
#   - 依赖缺失或与锁文件不一致时执行 npm ci；
#   - 构建产物缺失或源码指纹变化时自动完整构建（含站点前端）；
#   - 站点构建产物缺失时只启动 API（警告但不影响 API 可用）。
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

export PORT HOST LOG_LEVEL WEB_APP_DIR DB_PATH
exec node "$REPO_ROOT/scripts/start.mjs"
