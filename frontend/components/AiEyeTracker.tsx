"use client";

import dynamic from "next/dynamic";
import { FormEvent, useEffect, useState } from "react";
import { api, loadSession } from "@/lib/api";

const ThreeRobotScene = dynamic(
  () => import("@/components/ThreeRobotScene").then((m) => m.ThreeRobotScene),
  { ssr: false },
);

type PageGuide = {
  title: string;
  summary: string;
  steps: string[];
};

const PAGE_GUIDES: Record<string, PageGuide> = {
  "/dashboard": {
    title: "Sales Pipeline & Lead Management",
    summary: "This is your main command center. Track every lead across 7 deal stages from New to Won/Lost and monitor upcoming tasks.",
    steps: [
      "Click 'Add lead' to create a lead and enter scoring factors (0–100) for an instant AI score.",
      "Drag and drop lead cards between columns as deals progress.",
      "Click any lead's name to open its detail page, score breakdown, notes, and tasks.",
      "Check the Reminders panel on the right for overdue or due-soon tasks.",
    ],
  },
  "/analytics": {
    title: "Business Analytics & Detailed Reports",
    summary: "View real-time conversion rates, pipeline funnel charts, lead sources, and generate executive reports.",
    steps: [
      "Filter metrics by date range using From / To.",
      "Click 'Generate Detailed Report' to create an executive summary with KPIs, funnel tables, and recommendations.",
      "Export your report with 'Download Markdown (.md)' or 'Print / Save PDF'.",
    ],
  },
  "/outreach": {
    title: "Automated Follow-up Assistant",
    summary: "Generate personalized follow-up drafts for leads with human-in-the-loop approval before sending.",
    steps: [
      "Select a lead and click 'Generate template draft' (or write a manual draft).",
      "A different team member must click 'Approve' before a draft can be sent.",
      "Click 'Send' to deliver via configured SMTP/Gmail or record via mock transport.",
    ],
  },
  "/content": {
    title: "AI Content Marketing Assistant",
    summary: "Create blog posts, ad copy, landing pages, and press releases with OpenRouter AI and full version history.",
    steps: [
      "Choose a content type, enter a title, audience, tone, and CTA, then generate.",
      "Open 'Version history' to compare or restore previous drafts.",
    ],
  },
  "/planner": {
    title: "Social Media Content Planner",
    summary: "Schedule and organize your LinkedIn, Instagram, and X posts on a monthly visual calendar.",
    steps: [
      "Pick a platform, write your post body, and choose a scheduled date/time.",
      "Track scheduled vs. published posts directly on the calendar grid.",
    ],
  },
  "/campaigns": {
    title: "AI Marketing Campaign Generator",
    summary: "Plan multi-channel campaigns with budget allocation, personas, funnel stages, and Bright Data competitor research.",
    steps: [
      "Optionally expand 'Research Product or Competitor URL' to scrape a website into RAG and pre-fill context.",
      "Enter your budget and channel weights (totaling 100) to generate a complete strategy.",
    ],
  },
  "/copilot": {
    title: "9-Agent LangGraph Copilot & RAG",
    summary: "Ask anything — the Supervisor routes your question to Lead, Scoring, Follow-up, Content, Social, Campaign, Analytics, Growth, or Research specialists.",
    steps: [
      "Ask a question or paste a website URL (e.g. 'Research https://example.com') to scrape and analyze it.",
      "Expand 'Knowledge Base (RAG) & Web Scraper' to index documents or scrape URLs.",
    ],
  },
  "/team": {
    title: "Team, Roles & Permissions",
    summary: "Invite teammates and manage role-based access (Owner, Admin, Marketing Manager, Sales Rep, Analyst).",
    steps: [
      "Enter a teammate's email and role to generate a one-time invite link.",
      "Share the invite link so they can join your organization.",
    ],
  },
  "/register": {
    title: "Create Your Business Account",
    summary: "Set up your organization workspace in seconds to unlock all 7 growth modules and the 9-agent AI Copilot.",
    steps: [
      "Enter your name, business name, email, and an 8+ character password.",
      "You'll land directly on your Pipeline Dashboard ready to add leads.",
    ],
  },
  "/login": {
    title: "Sign In to GrowthPilot AI",
    summary: "Access your organization's pipeline, leads, campaigns, analytics, and AI Copilot.",
    steps: [
      "Enter your registered email and password.",
      "Need an account? Click 'Create one' below the form.",
    ],
  },
};

function getGuide(pathname: string): PageGuide {
  if (pathname.startsWith("/leads/")) {
    return {
      title: "Lead Detail & Score Breakdown",
      summary: "Inspect this lead's AI score factors, timeline activity, notes, and follow-up tasks.",
      steps: [
        "Review the Scoring panel to see which factors help or hurt the score.",
        "Update stage or factor scores, add timeline notes, or create a follow-up task.",
      ],
    };
  }
  return PAGE_GUIDES[pathname] ?? PAGE_GUIDES["/dashboard"];
}

type ChatMsg = { role: "bot" | "user"; text: string };

export function AiEyeTracker({ compact = false }: { compact?: boolean }) {
  const [pathname, setPathname] = useState("/dashboard");
  const guide = getGuide(pathname);

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setPathname(window.location.pathname || "/dashboard");
    }
  }, []);

  useEffect(() => {
    setMessages([
      {
        role: "bot",
        text: `Hi! I'm your GrowthPilot Assistant. You're on ${guide.title}. ${guide.summary}\n\nWhat to do here:\n${guide.steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}`,
      },
    ]);
  }, [pathname, guide.title, guide.summary, guide.steps]);

  async function ask(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    setMessages((prev) => [...prev, { role: "user", text: trimmed }]);
    setInput("");

    const lower = trimmed.toLowerCase();
    if (lower.includes("explain") || lower.includes("what should") || lower.includes("how to use") || lower.includes("this page")) {
      setMessages((prev) => [
        ...prev,
        {
          role: "bot",
          text: `${guide.title}: ${guide.summary}\n\nSteps:\n${guide.steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}`,
        },
      ]);
      return;
    }

    const session = loadSession();
    if (!session?.token || !session?.orgId) {
      setMessages((prev) => [
        ...prev,
        {
          role: "bot",
          text: `On ${guide.title}: ${guide.steps[0]} Once signed in, I can also run live queries across your leads, analytics, and RAG knowledge base.`,
        },
      ]);
      return;
    }

    setBusy(true);
    try {
      const res = await api<{ intent: string | null; status: string; result: Record<string, unknown> }>(
        "/api/v1/agents/run",
        { method: "POST", org: true, body: JSON.stringify({ message: trimmed }) },
      );
      const summary =
        typeof res.result?.summary === "string"
          ? res.result.summary
          : typeof res.result?.message === "string"
            ? res.result.message
            : JSON.stringify(res.result);
      setMessages((prev) => [
        ...prev,
        { role: "bot", text: `[${(res.intent || "assistant").replace(/_/g, " ")}] ${summary}` },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "bot", text: `Here's what you can do on ${guide.title}:\n${guide.steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}` },
      ]);
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    ask(input);
  }

  const width = compact ? 210 : 280;
  const height = compact ? 140 : 185;

  return (
    <div className="robo-dock">
      <button
        type="button"
        className={`robo-trigger${compact ? " compact" : ""}`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Open GrowthPilot AI Robot Assistant"
        title="Click to chat with GrowthPilot Assistant"
      >
        <ThreeRobotScene width={width} height={height} />
      </button>

      {open && (
        <div className="robo-chat-panel" role="dialog" aria-label="GrowthPilot Assistant">
          <div className="robo-chat-head">
            <div>
              <strong>GrowthPilot Assistant</strong>
              <div className="muted" style={{ fontSize: "0.78rem" }}>{guide.title}</div>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close assistant">✕</button>
          </div>
          <div className="robo-chat-body">
            {messages.map((m, idx) => (
              <div key={idx} className={`robo-msg ${m.role}`}>
                {m.text.split("\n").map((line, i) => (
                  <p key={i} style={{ margin: "2px 0" }}>{line}</p>
                ))}
              </div>
            ))}
            {busy && <p className="muted">Thinking…</p>}
          </div>
          <div className="row" style={{ gap: 6, padding: "0 12px 8px" }}>
            <button type="button" className="robo-chip" onClick={() => ask("Explain this page")}>Explain page</button>
            <button type="button" className="robo-chip" onClick={() => ask("What should I do next?")}>What to do?</button>
          </div>
          <form className="robo-chat-form" onSubmit={onSubmit}>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about this page or your data…"
              aria-label="Ask assistant"
            />
            <button className="primary" type="submit" disabled={busy}>Send</button>
          </form>
        </div>
      )}
    </div>
  );
}
