# GrowthPilot AI

An AI-assisted growth workspace for small businesses: leads with explainable scoring, a sales pipeline, tasks,
team roles, follow-up drafts that need approval, content and campaign drafts, a social planner, analytics with
charts, a guided product tour, and a LangGraph copilot that routes questions to specialists.

**What is real and what is not** is listed at the end. Read it before using the app for anything you care about.

## Requirements

- Python 3.12
- Node.js 20 or newer (tested with Node 22)
- Chromium is needed **only** for the browser test scripts, not to run the app

## 1. Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate                      # Windows: .venv\Scripts\activate
pip install -r requirements.lock.txt           # exact versions used for testing
# or, to resolve newer compatible versions: pip install -r requirements.txt

cp ../.env.example .env                        # edit values if needed; defaults are safe for local use
export $(grep -v '^#' .env | xargs)            # or set the variables by hand

alembic upgrade head                           # creates the database schema (migrations 0001 and 0002)
uvicorn app.main:app --port 8000               # API on http://localhost:8000, health at /health
```

Without `alembic upgrade head`, the app also creates missing tables when it starts, but migrations are the
supported path. Use `alembic stamp 0001` on a database that was created by an older release's `create_all`.

## 2. Frontend

In a second terminal:

```bash
cd frontend
npm ci                                         # uses package-lock.json exactly
npm run build
npm start                                      # serves on http://localhost:3000
# or for development with hot reload: npm run dev
```

Set `NEXT_PUBLIC_API_URL` in `frontend/.env.local` if the API is not at `http://localhost:8000`.
Set `CORS_ORIGINS` in `backend/.env` to include your frontend origin.

Open http://localhost:3000.

## 3. Demo: landing page to all seven modules

Follow these steps with disposable data. Nothing is sent to any real address.

1. **Landing page** (`/`): click **Get Started Free**.
2. **Register** a business. You land on the **Pipeline** (`/dashboard`).
3. **Add a lead**: click **Add lead**, enter a name, email, company, and an engagement and purchase-intent score. The card shows its score.
4. **Lead detail**: click the lead. The **Scoring** panel shows each factor, its contribution in points, and whether it helps or hurts.
5. **Guided tour**: click **Guided tour** in the header. Narration needs a speech voice (see the limits below). Captions always show.
6. **Follow-ups** (`/outreach`): create a template draft for the lead. Approval has to come from a *different* person: invite a teammate on `/team`, sign in as them, and approve. **Record send (mock)** only records the send.
7. **Content** (`/content`): generate a draft and open **Version history**.
8. **Planner** (`/planner`): save a post and check the month calendar.
9. **Campaigns** (`/campaigns`): save a plan. The budget is split across channels and the strategy is labeled as a template. Nothing is spent.
10. **Analytics** (`/analytics`): charts built from your stored leads.
11. **Copilot** (`/copilot`): ask "Which leads should I prioritize this week?" The answer shows which specialist ran and its trace.

A scripted version of this flow runs against a live stack:

```bash
cd frontend && node e2e/demo-flow.mjs        # needs the API on :8000, the app on :3000, and Chromium (see below)
```

## Tests and checks

Run each from the directory shown. Results from the release build are recorded in `PROGRESS.md`.

| Suite | Command | Needs |
|---|---|---|
| Backend (unit, API, integration, migrations, agents) | `cd backend && pytest -q` | nothing else |
| Frontend unit and component | `cd frontend && npx vitest run` | nothing else |
| Type check | `cd frontend && npm run typecheck` | nothing else |
| Production build | `cd frontend && npm run build` | nothing else |
| Browser end-to-end | `cd frontend && node e2e/run.mjs` | running API and app, and a Chromium binary |
| Browser demo | `cd frontend && node e2e/demo-flow.mjs` | same as above |
| Accessibility: landing and tour | `cd frontend && node e2e/a11y.mjs` | same as above |
| Accessibility: seven module pages | `cd frontend && node e2e/a11y-pages.mjs` | same as above |
| Lighthouse benchmark | `cd frontend && CHROME_PATH=/path/to/chromium e2e/lh-bench.sh <label> 3` | same as above |

The browser scripts use `puppeteer-core` with the Chromium binary from `@sparticuz/chromium`. Set `CHROME_PATH` to use your own Chromium instead.

## Security and data handling

- Passwords are salted PBKDF2-SHA256 hashes. Sessions use signed JWT bearer tokens.
- Every record belongs to an organization. Requests name the organization in `X-Organization-Id`, and the server checks membership.
- Invitation tokens are shown once and stored only as hashes.
- Audit entries store field names and counts, never customer names, emails or notes.
- Set a strong `JWT_SECRET` before any shared deployment. The default exists only for local use.
- Never commit `.env` files. `.env.example` contains only placeholders.

## Where the AI is, and where it is not

- **LangGraph** runs in one place: `POST /api/v1/agents/run` (used by the copilot) and `GET /api/v1/agents/graph`. See `docs/LANGGRAPH.md`. All other routes call services directly.
- **Scoring** is a weighted rule model. It is a heuristic, not a calibrated probability.
- **Content and campaign text** comes from templates unless you configure an LLM provider. Templates leave bracketed placeholders for facts only you can supply.
- **Live AI is off by default.** The test suite never calls a provider. `docs/SMOKE-TESTS.md` explains how to test with your own key.

## Limitations (read these)

- **No email is sent.** Follow-up sends are recorded by a mock transport only. Gmail and any other mail provider are not integrated.
- **No social posting.** Posts are planned and marked published by people.
- **No spending.** Campaigns are plans. Budgets are numbers you enter.
- **Invitations are not emailed.** The inviter copies the link.
- **Narration is unverified.** The guided tour speaks with the browser's speech voices. The release was tested with simulated speech only, because the test environment has no voices. Run `docs/SMOKE-TESTS.md` section A to check it yourself.
- **Live AI is unverified.** No live provider call has been made for this release.
- **Single-process, SQLite-friendly.** Analytics and task overdue checks run in Python over one organization's records. Fine for small teams; not tuned for large data sets.
- **Firefox and WebKit were not tested.** Only Chromium was used.
- **3D hero** uses WebGL. Without WebGL, a static SVG diagram is shown. Its performance was measured only in a software-rendered sandbox.
- **Not deployed.** This release is for local use and evaluation.

## Render deployment (demo)
Deploy the root Dockerfile as a free Render Web Service. It serves both the Next.js frontend and the FastAPI backend on the same hostname. Set a unique, random `JWT_SECRET` in Render. Verify `/health` before using the app.

This free demo uses SQLite on an ephemeral disk: a restart, spin-down, or deploy can erase its data. Use sample data only. Template mode needs no API key, and external sends stay mocked. Do not enable a shared OpenRouter key on an instance with open registration. Restrict instance access and use a key with a spending limit before enabling live AI. Set `LLM_PROVIDER=openai_compatible`, `LLM_BASE_URL=https://openrouter.ai/api/v1`, `LLM_MODEL`, and `LLM_API_KEY` only in the backend runtime environment. Never put a real key in this repository.

### Judge-only live AI
1. Set a **new** OpenRouter key with a budget limit under Render → Environment as `LLM_API_KEY` (never in chat or GitHub).
2. Set `LLM_PROVIDER=openai_compatible`, `LLM_BASE_URL=https://openrouter.ai/api/v1` and `LLM_MODEL=openrouter/free`. Free models may be rate-limited; templates remain available.
3. Set `LLM_ACCESS_CODE` to a random value of at least 32 characters (for example, generate one locally with `python -c 'import secrets; print(secrets.token_urlsafe(32))'`). Share only the access code with judges privately. Never share the provider key.
4. Sign in to GrowthPilot, open **Copilot → Live AI access**, and unlock that browser tab. Generate a sample draft and look for the **LLM** source label. Signing out or clicking **Lock live AI** removes access from that tab. Requests without the code remain in template mode even if a key is configured.

For persistent deployment storage, set `DATABASE_URL` to the internal Render Postgres URL from the same region. The startup script applies migrations. If using free Render Postgres, export anything you want to keep before the database expires after 30 days.
