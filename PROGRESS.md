# GrowthPilot AI: final release checkpoint

Release: `growthpilot-ai-final.zip` (single self-contained archive). Everything below was run from a clean extraction of that archive.

## Clean-install procedure and results

The archive was extracted into an empty directory. The backend was installed from `backend/requirements.lock.txt` into a new virtual environment. The frontend was installed with `npm ci` from `frontend/package-lock.json`. Then the checks below were run.

| Check | Command | Result |
|---|---|---|
| Backend install | `python3 -m venv .venv && .venv/bin/pip install -r requirements.lock.txt` | **installed** (Python 3.12) |
| Backend tests | `.venv/bin/python -m pytest -q` | **128 passed** |
| Migrations on a new database | `DATABASE_URL=sqlite:///fresh.db alembic upgrade head` | **applied**; 15 tables; `ix_leads_created_at` present |
| Frontend install | `npm ci` | **added 300 packages**, exit 0 |
| Type check | `npm run typecheck` | **pass** |
| Frontend unit and component tests | `npx vitest run` | **59 passed** (15 files) |
| Production build | `npm run build` | **compiled** |
| **Landing-to-seven-module demo** | `node e2e/demo-flow.mjs` | **12 of 12 steps passed**, 0 page errors |
| Browser end-to-end suite | `node e2e/run.mjs` | **38 of 38 passed**, 0 page errors |
| Accessibility: landing and tour | `node e2e/a11y.mjs` | **10 of 10 passed** |
| Accessibility: seven module pages | `node e2e/a11y-pages.mjs` | **21 of 21 page-and-theme combinations, 0 violations** |

Hero mode in the browser run: **webgl** (the 3D scene rendered). Browser: Chromium 131 through `puppeteer-core` with the binary from `@sparticuz/chromium`.

Node version used: 22. Python: 3.12.

## What the demo covers (12 steps)

1. Landing page loads and links to registration.
2. Register a disposable owner account; redirect to the pipeline is checked.
3. Add a lead with scoring factors; score and class shown.
4. Lead detail shows the scoring breakdown.
5. Guided tour starts, highlights a real control, and steps forward.
6. Follow-up: template draft created, approved by a **different** teammate (invited through the API), then a **mock** send recorded. The page states nothing was sent.
7. Content: template draft, labeled as template, with version history.
8. Social planner: draft saved and calendar shown. Nothing is published.
9. Campaign: plan saved with budget split and template strategy. "Nothing has been spent."
10. Analytics: charts from stored records.
11. Growth copilot: question routed to the lead-intelligence specialist; trace shown.
12. Live AI reported as off (`configured: false`, `live_verified: false`).

## LangGraph: what was missing, what was built, what runs where

**Found at the start of this pass:** the codebase did not use LangGraph at all. The brief requires a LangGraph supervisor with specialist agents.

**Built:**
- A compiled LangGraph `StateGraph` (`backend/app/agents/graph.py`): `supervisor` → one of eight specialists (`lead_intelligence`, `lead_scoring`, `follow_up`, `content`, `social`, `campaign`, `analytics`, `growth_advisor`) or `unknown` → END.
- The supervisor routes with keyword rules. If an LLM provider is configured, it may choose the label, but only a known label is accepted, and any failure falls back to the rules. The trace records which classifier decided.
- Specialists check the caller's permission from their membership role. They read or write through the same logic the REST routes use. `follow_up` and `content` create **drafts** that need approval by a different person. No specialist sends email, publishes posts or spends money.
- A recursion limit of 6 steps per run.
- `POST /api/v1/agents/run` (used by the copilot page) and `GET /api/v1/agents/graph` (nodes and edges, read from LangGraph).

**Routing bug found by tests and fixed:** "Write a LinkedIn post" was routed to social because "LinkedIn" is a social word. Content (creation) is now checked before social (planning).

**Which routes use the graph:** only `POST /api/v1/agents/run` and `GET /api/v1/agents/graph`. Every other route calls services directly. `docs/LANGGRAPH.md` has the full table.

**Mock integration tests** (`backend/tests/test_agents.py`, 28 tests): routing for each specialist and the unknown branch; real-data behavior for scoring, priority, follow-up drafts, content drafts, analytics and advice; the analyst is denied writes; organizations are isolated; the LLM classifier with a **mock transport only**, covering a valid label, an invalid label, an HTTP 503, a network timeout, and a check that the request text is sent as data.

## Fixes made during this release pass

- **Demo registration break:** the first demo run stopped at registration. It typed into the form before the page had hydrated after client-side navigation, and it did not check that the redirect happened. The demo now waits for hydration and requires a redirect to `/dashboard`.
- **False-positive text checks:** the earlier browser suite and the demo matched text with `textContent`, which includes embedded `<script>` data. Both now use visible text (`innerText`). This exposed one check that had been passing only because it read hidden content: the campaign strategy note sits in a closed `<details>`. The test now opens the section first, the way a user would.
- **Clean install:** `requirements.txt` omitted Alembic and LangGraph, and the old README described the foundation build. Both are fixed, and `.env.example` now lists only variables the code reads.

## Mocked, labeled or absent (not real)

- **Follow-up sending:** mock transport only. Nothing reaches an inbox. No email integration exists.
- **Social posting:** not implemented. Posts are planned, and people mark them published.
- **Campaign spending:** not implemented. Budgets are numbers entered by people.
- **Invitations:** the link is shown once to the inviter. No email is sent.
- **Content and campaign text:** templates with bracketed placeholders, unless an LLM provider is configured.
- **Copilot reasoning:** rule-based routing and deterministic specialists. No model reasons over the answers unless a provider is configured.

## Not verified, and why

- **Audible narration: not tested.** The test environment has no speech engine (`espeak`, `spd-say` and similar are absent) and the browser does not expose `speechSynthesis`, so no voice can be heard. Automated checks use a fake speech engine that records calls (Pause, Resume, Replay, Speed, Mute and Unmute were checked that way). **Manual check needed:** `docs/SMOKE-TESTS.md`, section A.
- **Live AI provider: not tested, and kept off.** No provider was called. The status endpoint reports `live_verified: false`. **Manual check needed:** `docs/SMOKE-TESTS.md`, section B, with your own key.
- **Firefox and WebKit: not run.** Browser binaries cannot be downloaded from this sandbox.
- **Screen readers: not tested** with NVDA, JAWS, VoiceOver or TalkBack.
- **Performance on real hardware: not measured.** The Lighthouse results come from the v14 build (blocking time 1,402 ms → 705 ms median, same conditions) and are software-rendered WebGL in the sandbox. The hero code has not changed since that benchmark.
- **Landing page has no sample-data demo.** The brief asks for a demo that works without an account. This release does not have one. The tour needs a signed-in account, and the demo flow registers a disposable account first.
- **Alembic:** tested on SQLite only. The 0001 baseline uses `create_all` and must stay frozen. Existing databases from older releases should be marked with `alembic stamp 0001`.
- **LangGraph:** no conversation memory between requests. Specialists are deterministic. The LLM classifier is only tested against mock responses.
- **Not deployed.** No public URL, no hosted database, no secrets management beyond `.env` files.

## Startup steps (from the archive)

See `README.md`. In short:

```bash
# backend
cd backend && python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.lock.txt
cp ../.env.example .env && export $(grep -v '^#' .env | xargs)
alembic upgrade head && uvicorn app.main:app --port 8000

# frontend, second terminal
cd frontend && npm ci && npm run build && npm start      # http://localhost:3000
```

## Exact commands to re-run every check

```bash
cd backend  && .venv/bin/python -m pytest -q
cd frontend && npx vitest run && npm run typecheck && npm run build
cd frontend && node e2e/demo-flow.mjs && node e2e/run.mjs && node e2e/a11y.mjs && node e2e/a11y-pages.mjs
```
The browser scripts need the API on `:8000` and `npm start` on `:3000`.
