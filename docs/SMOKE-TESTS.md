# Manual smoke tests: audible narration and live AI

These two checks need things this project's automated tests cannot provide: a machine with speakers and speech voices, and a provider account with a real key. **Neither has been run for this release.** The automated tests use a fake speech engine and a mock HTTP transport. Their results say nothing about what a person hears or what a real provider returns.

Do not use real customer data in either check. Do not commit keys. Keep a record of each result (date, browser, operating system, provider, pass or fail, and what you saw).

## Start the app locally

```bash
cd backend
DATABASE_URL=sqlite:///./smoke.db python -m alembic upgrade head   # optional: explicit schema
DATABASE_URL=sqlite:///./smoke.db python -m uvicorn app.main:app --port 8000
# in a second terminal
cd frontend && npm install && npx next build && npx next start -p 3000
```

Open http://localhost:3000, register an account, and sign in.

## A. Audible narration (guided tour)

Requires: a browser with at least one speech voice installed (on Linux this usually means a speech engine such as speech-dispatcher; on macOS and Windows, the built-in voices). A visible tab and working speakers.

| # | Action | Expected | Result |
|---|---|---|---|
| A1 | Click **Guided tour** in the header | Step 1 title and caption appear, focus moves to the panel, and step 1 is spoken within about 1 second | |
| A2 | Click **Pause** | Speech stops; button label becomes **Resume** | |
| A3 | Click **Resume** | Speech continues from where it stopped, or restarts the sentence | |
| A4 | Click **Replay narration** | Step 1 is spoken again from the start | |
| A5 | Set **Speed** to 1.25x, then **Replay narration** | Speech is noticeably faster | |
| A6 | Click **Mute**, then **Next** | No speech; the caption still changes to step 2 | |
| A7 | Click **Unmute**, then **Replay narration** | Step 2 is spoken | |
| A8 | Click **Exit tour** | Speech stops immediately; focus returns to **Guided tour** | |

Notes:
- Browsers only speak after a user action. The tour starts from a button click, so narration never plays unprompted.
- If the panel says "Voice is not available in this browser", no speech voice was found. Install one, or try another browser. That result is itself a valid smoke-test result: record it.

## B. Live AI provider (content and campaign drafts)

Requires: an account with an OpenAI-compatible chat-completions service and a key you are willing to pay for. Choose a model with a low price per token. This project does not pay for, and never calls, a provider in its tests.

1. Set the environment (never put the key in a file that is committed):
   ```bash
   export LLM_PROVIDER=openai_compatible
   export LLM_BASE_URL=https://YOUR-PROVIDER/v1
   export LLM_API_KEY=...            # your key
   export LLM_MODEL=YOUR-MODEL-NAME
   ```
2. Restart the API. Then check the status (requires a signed-in session token):
   ```bash
   curl -H "Authorization: Bearer $TOKEN" -H "X-Organization-Id: $ORG" localhost:8000/api/v1/content/ai-status
   ```
   Expected: `"configured": true`, your model name, and `"live_verified": false`. The `live_verified` field stays false by design: it becomes true only when a person records a successful check here, and the code never sets it.
3. In the **Content studio**, create a draft without writing a body. Expected: the draft's version source is `llm`. The response's `generation` object shows `"source": "llm"` and your model. If it shows `"source": "template"` with a `fallback_reason`, the provider call failed. Record the reason (for example `provider returned HTTP 401` means the key is wrong).
4. Read the draft. It must not contain invented prices, statistics, testimonials or product specifications. Bracketed placeholders are correct. Record any invented fact as a failure.
5. In **Campaigns**, create a plan and open its **Strategy** section. Expected: the source label reads "LLM-generated draft". Check the same rule about invented facts.
6. Confirm the key is absent from every response and from the server log:
   ```bash
   grep -R "$LLM_API_KEY" backend/ || echo "key not found in project files"
   ```
7. Unset the variables when done (`unset LLM_API_KEY LLM_BASE_URL LLM_MODEL LLM_PROVIDER`).

Record for each run: provider, model, date, number of drafts generated, how many came from `llm` and how many fell back, and any invented facts found.

## What these checks do not prove

- Narration quality, voice choice, or how a voice sounds to a particular listener.
- That a particular provider or model gives good marketing copy. Only your own review of the output can show that.
- Anything about billing, rate limits or data retention at the provider. Read your provider's terms.
