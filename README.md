<p align="center">
  <img src="frontend/public/logo.jpg" alt="GrowthPilot AI" width="520" />
</p>

# GrowthPilot AI

**AI-Powered Business Growth & Marketing Automation Platform** — built with **Next.js 14 + React 18**, **FastAPI**, **LangGraph (9 Specialist Agents)**, **PostgreSQL + pgvector RAG**, **OpenRouter LLM**, **Bright Data Web Scraping**, **n8n Automation**, and **SMTP/Gmail + Webhooks**.

- **Live App (Render)**: https://growthpilot-ai-lingesh.onrender.com/
- **GitHub Repository**: https://github.com/Lingeshkumar24-code/growthpilot-ai

---

## Key Modules & Capabilities

| Module | Route | What It Does |
|---|---|---|
| **Intelligent Lead Management & Pipeline** | `/dashboard`, `/leads/[id]` | 7-stage drag-and-drop sales pipeline (`New` → `Won` / `Lost`), generated lead avatars, 1-click **Load Demo Data**, timelines, and task reminders. |
| **AI Lead Scoring** | `/dashboard`, `/leads/[id]` | Explainable 0–100 weighted scoring (`hot` / `warm` / `cold`) with factor-by-factor point contributions. |
| **Automated Follow-up Assistant** | `/outreach` | Template/AI follow-up email drafts with **two-person approval** before sending, suppression list, and optional **SMTP/Gmail** delivery. |
| **AI Content & Viral Caption Studio** | `/content` | **Viral Caption, Hashtags & Mentions Generator** (hooks, emoji storytelling, `@mentions`, 10+ hashtags) + 13 content types with version history. |
| **Social Media Content Planner** | `/planner` | Monthly visual calendar for scheduling LinkedIn, Instagram, X, YouTube, and Facebook posts. |
| **AI Marketing Campaign Generator** | `/campaigns` | Multi-channel budget allocation, funnel & email sequence strategy, plus **Bright Data** URL scraping to pre-fill campaign context. |
| **Business Analytics & Detailed Reports** | `/analytics` | Conversion rates, funnel & source charts, plus **Generate Detailed Report** with **Markdown (`.md`)** export and **Print / Save PDF**. |
| **9-Agent LangGraph Copilot & RAG** | `/copilot` | Supervisor routes requests across `lead_intelligence`, `lead_scoring`, `follow_up`, `content`, `social`, `campaign`, `analytics`, `growth_advisor`, and `research` (with RAG & URL scraping). |
| **Interactive 3D Robot Assistant** | All pages | Three.js 3D SocialPulse robot with cursor-tracking eyes, live analytics hologram, and click-to-chat page assistant. |
| **Team & Role-Based Access** | `/team`, `/invite` | Owner, Admin, Marketing Manager, Sales Rep, and Analyst roles with one-time hashed invitation links and audit logging. |

---

## Full-Screen Visual Walkthrough (Landing Page to End)

### 1. Landing Page (`/`)
Cream · Black · White editorial theme with custom logo, interactive 3D hero scene, and overview of all 8 platform capabilities.

![Landing Page](docs/screenshots/01-landing.png)

### 2. Create Account (`/register`)
Business workspace registration featuring the GrowthPilot AI logo and the interactive 3D SocialPulse Robot Assistant.

![Create Account](docs/screenshots/02-register.png)

### 3. Sales Pipeline & 1-Click Demo Data (`/dashboard`)
7-stage Kanban board with generated lead avatar badges, AI score classifications (`hot`, `warm`, `cold`), left sidebar navigation, and **Load Demo Data**.

![Sales Pipeline Dashboard](docs/screenshots/03-dashboard-pipeline.png)

### 4. Interactive 3D Robot Page Assistant
Clicking the 3D robot opens the context-aware **GrowthPilot Assistant** explaining the current page, step-by-step actions, and answering live questions.

![3D Robot Assistant](docs/screenshots/04-robot-assistant.png)

### 5. Lead Detail & Explainable AI Scoring (`/leads/[id]`)
Full lead profile with avatar, stage selector, point-by-point score explanation, timeline notes, and follow-up tasks.

![Lead Detail](docs/screenshots/05-lead-detail.png)

### 6. Automated Follow-up Mails & Approval (`/outreach`)
Draft follow-up emails for leads, enforce independent teammate approval, and send via configured SMTP/Gmail or mock transport.

![Outreach Follow-up Mails](docs/screenshots/06-outreach-mail.png)

### 7. Content Studio — Viral Captions, Hashtags & Mentions (`MS Dhoni` Example) (`/content`)
Generates scroll-stopping hooks, emotional emoji-rich captions, clickable viral `#hashtags`, and `@mentions` with one-click copy and **Save as Draft**.

![Content Studio MS Dhoni Viral Kit](docs/screenshots/07-content-msdhoni.png)

### 8. Social Media Content Planner (`/planner`)
Monthly social calendar showing scheduled and published posts across LinkedIn, Instagram, X, YouTube, and Facebook.

![Social Planner Calendar](docs/screenshots/08-planner-calendar.png)

### 9. AI Campaign Generator & Bright Data Web Scraper (`/campaigns`)
Generate channel budget splits and campaign strategies, with built-in **Bright Data** URL scraping to research products or competitors directly into RAG.

![Campaigns and Web Scraper](docs/screenshots/09-campaigns-scraper.png)

### 10. Business Analytics & Detailed Executive Report (`/analytics`)
Pipeline funnel charts, lead sources, scoring distribution, and one-click **Generate Detailed Report** with Markdown download and Print/PDF export.

![Analytics and Detailed Report](docs/screenshots/10-analytics-report.png)

### 11. 9-Agent LangGraph Copilot & RAG Knowledge Base (`/copilot`)
Supervisor routes queries to the right specialist (e.g., `research` querying the RAG knowledge base or scraping a URL) with full execution trace.

![AI Copilot and RAG](docs/screenshots/11-copilot-rag.png)

### 12. Team Roles & Invitations (`/team`)
Manage organization members, assign RBAC roles, and generate secure one-time invitation links.

![Team Roles](docs/screenshots/12-team-roles.png)

---

## Architecture

```
Next.js + React Dashboard (Cream · Black · White UI + Three.js 3D Robot)
        │
        ▼
FastAPI Backend (/api/v1/*)
        │
        ├──► LangGraph AI Supervisor (/api/v1/agents/run)
        │       ├── lead_intelligence   ├── scoring (lead_scoring)   ├── follow_up
        │       ├── content             ├── social                   ├── campaign
        │       ├── analytics           ├── research (RAG + Scraper) └── growth_advisor
        │
        ├──► PostgreSQL + pgvector / SQLite (Business Data + RAG Knowledge Base)
        ├──► OpenRouter LLM (openai_compatible) + Bright Data Web Scraper
        └──► n8n Scheduled Workflows + Webhooks + CRM Sync + SMTP/Gmail
```

---

## Local Setup

### Requirements
- **Python 3.12+**
- **Node.js 20+**

### 1. Backend
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate   |   macOS/Linux: source .venv/bin/activate
pip install -r requirements.lock.txt

cp ../.env.example .env            # Add your OpenRouter LLM_API_KEY (and optional BRIGHTDATA_API_KEY / SMTP_*)
python -m alembic upgrade head
python -m uvicorn app.main:app --port 8000
```

### 2. Frontend
```bash
cd frontend
npm ci
npm run build
npm start                          # http://localhost:3000 (or npm run dev for hot reload)
```

### 3. Docker Compose (PostgreSQL + pgvector & n8n)
```bash
docker compose up -d               # Starts pgvector/pgvector:pg16 (:5432) and n8n (:5678)
```
Import `n8n/workflows/growthpilot-daily-digest.json` into n8n for scheduled daily growth digests.

---

## Automated Tests

| Suite | Command | Result |
|---|---|---|
| Backend (`pytest`) | `cd backend && python -m pytest -q` | **134 passed** |
| Frontend Typecheck | `cd frontend && npm run typecheck` | **Passed** |
| Frontend Unit & UI (`vitest`) | `cd frontend && npx vitest run` | **59 passed** (15 files) |
| Frontend Production Build | `cd frontend && npm run build` | **Compiled** (15 routes) |
