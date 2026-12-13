import Link from "next/link";
import { HeroVisual } from "@/components/HeroVisual";

const CAPABILITIES = [
  {
    title: "Intelligent lead management",
    body: "Add leads by hand, import CSV, or sync from webhooks and CRM. Each lead keeps a full timeline of stage changes and notes.",
  },
  {
    title: "Explainable lead scoring",
    body: "A weighted AI scoring model rates each lead from 0 to 100 and explains every factor behind the score.",
  },
  {
    title: "Automated follow-up assistant",
    body: "Generate follow-up drafts with human-in-the-loop approval and optional SMTP/Gmail delivery.",
  },
  {
    title: "AI content & social planner",
    body: "Draft blogs, ad copy, and landing pages with version history, then schedule posts on the monthly social calendar.",
  },
  {
    title: "AI marketing campaign generator",
    body: "Build full campaign strategies, channel budget allocations, and funnel sequences in one workspace.",
  },
  {
    title: "Business analytics & detailed reports",
    body: "Track pipeline funnels, conversion rates, and generate executive-ready Markdown or PDF reports.",
  },
  {
    title: "9-agent LangGraph copilot & RAG",
    body: "Route questions across Lead, Scoring, Follow-up, Content, Social, Campaign, Analytics, Growth, and Research agents.",
  },
  {
    title: "Bright Data web scraping & n8n",
    body: "Scrape competitor or product URLs directly into the RAG knowledge base and automate workflows via webhooks and n8n.",
  },
];

const ROADMAP = [
  "Native OAuth direct publishing for LinkedIn and Instagram",
  "Live ad-network spend connectors",
  "Dedicated iOS and Android mobile apps",
];

export default function HomePage() {
  return (
    <>
      <header className="topbar landing-nav">
        <span className="brand">
          <img src="/logo-icon.png" alt="" className="brand-logo" />
          <span>GrowthPilot AI</span>
        </span>
        <nav className="row" aria-label="Main">
          <a href="#features">Features</a>
          <a href="#roadmap">Roadmap</a>
          <Link href="/login">Sign in</Link>
          <Link href="/register" className="button-link primary">Get Started Free</Link>
        </nav>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow">Your Intelligent Business Growth Engine</p>
            <h1>Turn Intelligence Into Business Growth.</h1>
            <p className="lead-text">
              Manage leads, track deals through your pipeline, assign follow-ups and keep your team working from one shared view.
            </p>
            <div className="row">
              <Link href="/register" className="button-link primary">Get Started Free</Link>
              <a href="#features" className="button-link">Explore features</a>
            </div>
          </div>
          <div className="hero-visual">
            <HeroVisual />
          </div>
        </section>

        <section id="features" className="landing-section">
          <h2>What you can do today</h2>
          <div className="feature-grid">
            {CAPABILITIES.map((item) => (
              <article key={item.title} className="panel">
                <h3>{item.title}</h3>
                <p className="muted">{item.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="roadmap" className="landing-section">
          <h2>On the roadmap</h2>
          <p className="muted">These are not available yet.</p>
          <ul className="list">
            {ROADMAP.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <section className="landing-section cta">
          <h2>Start with your leads</h2>
          <p className="muted">Create a free account, add your first lead and see its score in seconds.</p>
          <Link href="/register" className="button-link primary">Get Started Free</Link>
        </section>
      </main>

      <footer className="landing-footer muted">
        <span>GrowthPilot AI</span>
      </footer>
    </>
  );
}
