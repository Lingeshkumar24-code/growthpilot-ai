"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { api, messageOf } from "@/lib/api";
import { dollarsToCents, formatCents, parseChannels } from "@/lib/marketing";

type Strategy = {
  source?: string;
  note?: string;
  personas?: { name: string; description: string }[];
  value_proposition?: string;
  funnel?: { stage: string; channels: string[] }[];
  email_sequence?: { day: number; purpose: string }[];
  kpis?: string[];
  ab_tests?: string[];
  goal?: string;
};

type Campaign = {
  id: string;
  name: string;
  objective: string | null;
  strategy: Strategy;
  budget_cents: number;
  currency: string;
  duration_days: number;
  allocation: { name: string; weight: number; amount_cents: number }[];
  status: "draft" | "approved";
};

export default function CampaignsPage() {
  return (
    <AppShell title="Campaign planner">
      <CampaignsView />
    </AppShell>
  );
}

function CampaignsView() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [form, setForm] = useState({ name: "", product: "", audience: "", objective: "", budget: "", duration: "30", channels: "Email:50, LinkedIn:30, Search:20" });
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scrapeUrl, setScrapeUrl] = useState("");
  const [scraping, setScraping] = useState(false);

  async function scrapeForCampaign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setScraping(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api<{ title: string; provider: string; preview: string }>(
        "/api/v1/knowledge/scrape",
        { method: "POST", org: true, body: JSON.stringify({ url: scrapeUrl, save_to_rag: true, source_type: "research" }) },
      );
      setForm((prev) => ({
        ...prev,
        product: prev.product || res.title,
        objective: prev.objective || res.preview.slice(0, 180),
      }));
      setNotice(`Scraped "${res.title}" via ${res.provider}, indexed into RAG, and pre-filled campaign context.`);
      setScrapeUrl("");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setScraping(false);
    }
  }

  const load = useCallback(async () => {
    try {
      const page = await api<{ items: Campaign[] }>("/api/v1/campaigns", { org: true });
      setCampaigns(page.items);
    } catch (err) {
      setError(messageOf(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const channels = parseChannels(form.channels);
      const payload = {
        name: form.name,
        product: form.product || undefined,
        audience: form.audience || undefined,
        objective: form.objective || undefined,
        budget_cents: dollarsToCents(form.budget),
        duration_days: Number(form.duration),
        channels,
      };
      await api("/api/v1/campaigns", { method: "POST", org: true, body: JSON.stringify(payload) });
      setNotice("Campaign plan saved as a draft. Nothing has been spent.");
      await load();
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function approve(campaign: Campaign) {
    setError(null);
    try {
      await api(`/api/v1/campaigns/${campaign.id}/approve`, { method: "POST", org: true });
      setNotice(`${campaign.name} approved.`);
      await load();
    } catch (err) {
      setError(messageOf(err));
    }
  }

  return (
    <>
      <p className="panel muted">
        A campaign here is a plan: budget split, strategy template and timeline. This app never buys ads or spends money.
      </p>
      <details className="panel" style={{ marginTop: 12 }}>
        <summary><strong>Research Product or Competitor URL (Bright Data Web Scraper)</strong></summary>
        <form className="row" onSubmit={scrapeForCampaign} style={{ marginTop: 10 }}>
          <input
            type="url"
            required
            placeholder="https://example.com/product"
            value={scrapeUrl}
            onChange={(e) => setScrapeUrl(e.target.value)}
            style={{ flex: 1 }}
          />
          <button className="primary" type="submit" disabled={scraping}>{scraping ? "Scraping…" : "Scrape & Pre-fill"}</button>
        </form>
      </details>
      {notice && <p className="muted">{notice}</p>}
      {error && <p className="error">{error}</p>}

      <div className="grid-2" style={{ marginTop: 16 }}>
        <section className="panel">
          <h2>New campaign plan</h2>
          <form className="stack" onSubmit={create}>
            <label>
              Name
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </label>
            <label>
              Product or service
              <input value={form.product} onChange={(e) => setForm({ ...form, product: e.target.value })} />
            </label>
            <label>
              Audience
              <input value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })} />
            </label>
            <label>
              Objective
              <input value={form.objective} onChange={(e) => setForm({ ...form, objective: e.target.value })} />
            </label>
            <label>
              Budget (USD)
              <input type="number" min={0} step="0.01" required value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} />
            </label>
            <label>
              Duration (days)
              <input type="number" min={1} max={365} required value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} />
            </label>
            <label>
              Channels as name:weight (weights must total 100)
              <input required value={form.channels} onChange={(e) => setForm({ ...form, channels: e.target.value })} />
            </label>
            <button className="primary" type="submit">Save plan</button>
          </form>
        </section>

        <section className="panel">
          <h2>Plans</h2>
          {campaigns.length === 0 && <p className="muted">No campaign plans yet.</p>}
          <ul className="list">
            {campaigns.map((campaign) => (
              <li key={campaign.id}>
                <div className="row spread">
                  <strong>{campaign.name}</strong>
                  <span className="badge">{campaign.status}</span>
                </div>
                <p className="muted">
                  {formatCents(campaign.budget_cents, campaign.currency)} over {campaign.duration_days} days
                </p>
                <CampaignStrategy strategy={campaign.strategy} />
                <ul className="list">
                  {campaign.allocation.map((row) => (
                    <li key={row.name} className="row spread">
                      <span>{row.name} ({row.weight}%)</span>
                      <span>{formatCents(row.amount_cents, campaign.currency)}</span>
                    </li>
                  ))}
                </ul>
                {campaign.status === "draft" && (
                  <button onClick={() => approve(campaign)} style={{ marginTop: 8 }}>Approve plan</button>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

function CampaignStrategy({ strategy }: { strategy: Strategy }) {
  return (
    <details style={{ margin: "8px 0" }}>
      <summary>
        Strategy ({strategy.source === "llm" ? "LLM-generated draft" : strategy.source === "template" ? "template" : "unknown source"})
      </summary>
      {strategy.note && <p className="muted">{strategy.note}</p>}
      {strategy.goal && <p><strong>Goal:</strong> {strategy.goal}</p>}
      {strategy.value_proposition && <p><strong>Value proposition:</strong> {strategy.value_proposition}</p>}
      {strategy.personas && strategy.personas.length > 0 && (
        <>
          <p><strong>Audience</strong></p>
          <ul className="list">
            {strategy.personas.map((persona) => <li key={persona.name}>{persona.name}: {persona.description}</li>)}
          </ul>
        </>
      )}
      {strategy.funnel && strategy.funnel.length > 0 && (
        <>
          <p><strong>Funnel</strong></p>
          <ul className="list">
            {strategy.funnel.map((step) => <li key={step.stage}>{step.stage}: {step.channels.join(", ")}</li>)}
          </ul>
        </>
      )}
      {strategy.email_sequence && strategy.email_sequence.length > 0 && (
        <>
          <p><strong>Email sequence</strong></p>
          <ul className="list">
            {strategy.email_sequence.map((item) => <li key={item.day}>Day {item.day}: {item.purpose}</li>)}
          </ul>
        </>
      )}
      {strategy.kpis && strategy.kpis.length > 0 && <p><strong>KPIs:</strong> {strategy.kpis.join(", ")}</p>}
      {strategy.ab_tests && strategy.ab_tests.length > 0 && <p><strong>A/B tests:</strong> {strategy.ab_tests.join("; ")}</p>}
    </details>
  );
}
