#!/usr/bin/env bash
set -euo pipefail
cd /app/backend
: "${JWT_SECRET:?Set a unique JWT_SECRET in the hosting environment}"
alembic upgrade head
uvicorn app.main:app --host 127.0.0.1 --port 8000 &
api=$!
web=""
cleanup() {
  kill "$api" 2>/dev/null || true
  if [[ -n "$web" ]]; then kill "$web" 2>/dev/null || true; fi
}
trap cleanup EXIT
trap 'exit 0' TERM INT

# Don't expose the frontend's public port while the API is still starting.
python - <<'PY'
import time
from urllib.request import urlopen

deadline = time.monotonic() + 45
while time.monotonic() < deadline:
    try:
        with urlopen("http://127.0.0.1:8000/health", timeout=1) as response:
            if response.status == 200:
                break
    except OSError:
        pass
    time.sleep(0.25)
else:
    raise SystemExit("GrowthPilot API did not become ready before frontend startup")
PY
HOSTNAME=0.0.0.0 PORT="${PORT:-10000}" node /app/web/server.js &
web=$!
wait -n "$api" "$web"
