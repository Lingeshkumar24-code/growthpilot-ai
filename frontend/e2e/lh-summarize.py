"""Summarize Lighthouse runs: lh-summarize.py <label> <runs>. Writes frontend/e2e/lighthouse-<label>.json."""
import json, statistics, sys
label, count = sys.argv[1], int(sys.argv[2])
audits = {"tbt_ms": "total-blocking-time", "lcp_ms": "largest-contentful-paint",
          "fcp_ms": "first-contentful-paint", "si_ms": "speed-index", "cls": "cumulative-layout-shift"}
rows = []
for i in range(1, count + 1):
    try:
        data = json.load(open(f"/tmp/lh-{label}-{i}.json"))
    except (OSError, ValueError) as exc:
        print(f"run {i}: missing ({exc})")
        continue
    row = {"performance": round(data["categories"]["performance"]["score"] * 100)}
    for key, audit in audits.items():
        row[key] = data["audits"][audit]["numericValue"]
    rows.append(row)
if not rows:
    sys.exit("no completed runs")
median = {key: statistics.median([r[key] for r in rows]) for key in rows[0]}
summary = {"label": label, "runs": rows, "median": median,
           "conditions": "Lighthouse 12.2.2, performance only, simulated throttling (default), headless Chromium 131 via @sparticuz/chromium, --disable-gpu, same server build, localhost:3000 next start"}
import os
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), f"lighthouse-{label}.json")
json.dump(summary, open(out, "w"), indent=2)
print(json.dumps(median, indent=2))
print("wrote", out)
