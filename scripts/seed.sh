#!/usr/bin/env bash
set -euo pipefail
DB_PATH="${DB_PATH:-data/holiday.db}"
mkdir -p "$(dirname "$DB_PATH")"
YEAR="${1:-$(date +%Y)}"
NEXT_YEAR=$((YEAR + 1))
NEXT_NEXT=$((YEAR + 2))
exec node packages/data-ingest/dist/index.js --regenerate --years "$YEAR" "$NEXT_YEAR" "$NEXT_NEXT"