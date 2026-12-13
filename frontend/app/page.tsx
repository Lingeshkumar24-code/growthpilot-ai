import Link from "next/link";
import { HeroVisual } from "@/components/HeroVisual";

const CAPABILITIES = [
  {
    title: "Lead management",
    body: "Add leads by hand or import them from CSV. Each lead keeps a timeline of stage changes and notes.",
  },
  {
    title: "Explainable lead scoring",
    body: "A weighted model scores each lead from 0 to 100 and shows the factors behind the score. It is a rule-based heuristic, not a calibrated probability.",
  },
  {
    title: "Sales pipeline",
    body: "Seven stages from New to Lost. Drag leads between columns as deals move forward.",
  },
  {
    title: "Tasks and reminders",
    body: "Attach follow-ups to leads, set due dates, and see what is overdue or due soon.",
  },
  {
    title: "Team and roles",
    body: "Invite teammates by email with owner, admin, marketing, sales and analyst roles. Each organization's data stays separate.",
  },
  {
    title: "Audit trail",
    body: "Important changes are logged. The log records what changed, never customer names, emails or notes.",
  },
];

const DEMO_STEPS = [
  "Open the five-step guided tour from the pipeline, with captions and voice where supported.",
  "Draft a follow-up and send it for teammate approval. Sending is simulated.",
  "Create content drafts and plan social posts without publishing them.",
  "Build a campaign with budget allocations and see activity in Analytics.",
  "Ask Growth Copilot to prioritize leads and see which LangGraph specialist answered.",
];

export default function HomePage() {
  return (
    <>
      <header className="topbar landing-nav">
        <span className="brand">GrowthPilot AI</span>
        <nav className="row" aria-label="Main">
          <a href="#features">Features</a>
          <a href="#demo">Try the demo</a>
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

        <section id="demo" className="landing-section">
          <h2>What to try in the demo</h2>
          <p className="muted">Create a free account to try these features. Templates and rule-based Copilot routing work without an AI key.</p>
          <ul className="list">
            {DEMO_STEPS.map((item) => (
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
