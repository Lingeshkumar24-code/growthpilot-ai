#!/bin/bash
# Repeatable Lighthouse performance benchmark for the landing page.
# Usage (from frontend/): e2e/lh-bench.sh <label> <runs>
#   Needs: the app served on http://localhost:3000, and CHROME_PATH pointing at a Chromium binary (default /tmp/chromium).
# Writes e2e/lighthouse-<label>.json with every run and the median.
set -u
LABEL=$1; RUNS=${2:-3}
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE/.."
for i in $(seq 1 "$RUNS"); do
  CHROME_PATH="${CHROME_PATH:-/tmp/chromium}" timeout 240 npx lighthouse http://localhost:3000 --only-categories=performance \
    --chrome-flags="--headless=new --no-sandbox --disable-gpu --disable-dev-shm-usage" \
    --output=json --output-path="/tmp/lh-$LABEL-$i.json" --quiet > "/tmp/lh-$LABEL-$i.log" 2>&1
  echo "run $i exit=$?"
done
python3 "$HERE/lh-summarize.py" "$LABEL" "$RUNS"
