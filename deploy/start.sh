#!/usr/bin/env bash
set -euo pipefail
cd /app/backend
: "${JWT_SECRET:?Set a unique JWT_SECRET in the hosting environment}"
alembic upgrade head
uvicorn app.main:app --host 127.0.0.1 --port 8000 &
api=$!
HOSTNAME=0.0.0.0 PORT="${PORT:-10000}" node /app/web/server.js &
web=$!
trap 'kill "$api" "$web" 2>/dev/null || true' EXIT
trap 'exit 0' TERM INT
wait -n "$api" "$web"
