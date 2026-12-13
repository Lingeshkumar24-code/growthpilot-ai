"use client";

import { FormEvent, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { api, messageOf } from "@/lib/api";

type Trace = { node: string; status: string; at: string; [key: string]: unknown };
type AgentResponse = {
  intent: string | null;
  classifier: string;
  status: string;
  result: Record<string, unknown>;
  approvals_queued: { type: string; id: string; next: string }[];
  trace: Trace[];
};

type KnowledgeDoc = { id: string; title: string; source_type: string; content: string; created_at: string };

export default function CopilotPage() {
  return (
    <AppShell title="Growth copilot">
      <CopilotView />
    </AppShell>
  );
}

function render(value: unknown): string {
  if (value === null || value === undefined) return "none";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function CopilotView() {
  const [message, setMessage] = useState("");
  const [response, setResponse] = useState<AgentResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [docs, setDocs] = useState<KnowledgeDoc[]>([]);
  const [docTitle, setDocTitle] = useState("");
  const [docContent, setDocContent] = useState("");
  const [docBusy, setDocBusy] = useState(false);
  const [scrapeUrl, setScrapeUrl] = useState("");
  const [scrapeBusy, setScrapeBusy] = useState(false);
  const [scrapeStatus, setScrapeStatus] = useState<string | null>(null);

  async function scrapeWebsite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setScrapeBusy(true);
    setScrapeStatus(null);
    setError(null);
    try {
      const res = await api<{ url: string; title: string; provider: string; document_id: string | null }>(
        "/api/v1/knowledge/scrape",
        { method: "POST", org: true, body: JSON.stringify({ url: scrapeUrl, save_to_rag: true }) },
      );
      setScrapeStatus(`Scraped "${res.title}" via ${res.provider} and indexed into RAG.`);
      setScrapeUrl("");
      await loadDocs();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setScrapeBusy(false);
    }
  }

  async function loadDocs() {
    try {
      const data = await api<{ items: KnowledgeDoc[] }>("/api/v1/knowledge", { org: true });
      setDocs(data.items);
    } catch {
      /* ignore if user has no access or panel is closed */
    }
  }

  async function addDoc(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDocBusy(true);
    try {
      const created = await api<KnowledgeDoc>("/api/v1/knowledge", {
        method: "POST",
        org: true,
        body: JSON.stringify({ title: docTitle, source_type: "research", content: docContent }),
      });
      setDocs((prev) => [created, ...prev]);
      setDocTitle("");
      setDocContent("");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setDocBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setResponse(await api<AgentResponse>("/api/v1/agents/run", { method: "POST", org: true, body: JSON.stringify({ message }) }));
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p className="panel muted">
        The copilot routes your question to one specialist. It reads your records, or creates a draft that a different
        team member must approve. It never sends email, publishes posts or spends money.
      </p>
      <form className="panel stack" onSubmit={submit} style={{ marginTop: 16 }}>
        <label>
          Ask the copilot
          <textarea rows={3} maxLength={500} required value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Which leads should I prioritize this week?" />
        </label>
        <div>
          <button className="primary" type="submit" disabled={busy}>{busy ? "Working…" : "Ask"}</button>
        </div>
      </form>
      {error && <p className="error">{error}</p>}
      {response && (
        <div className="grid-2" style={{ marginTop: 16 }}>
          <section className="panel">
            <h2>Answer</h2>
            <p>
              <strong>Specialist:</strong> {response.intent ? response.intent.replace(/_/g, " ") : "none"} · <strong>Status:</strong> {response.status}
            </p>
            <p className="muted">Routing: {response.classifier}</p>
            <ul className="list">
              {Object.entries(response.result).map(([key, value]) => (
                <li key={key}><strong>{key.replace(/_/g, " ")}:</strong> {render(value)}</li>
              ))}
            </ul>
            {response.approvals_queued.length > 0 && (
              <>
                <h3>Waiting for approval</h3>
                <ul className="list">
                  {response.approvals_queued.map((item) => (
                    <li key={item.id}>{item.type.replace(/_/g, " ")}: {item.next}</li>
                  ))}
                </ul>
              </>
            )}
          </section>
          <section className="panel">
            <h2>Trace</h2>
            <ol className="list">
              {response.trace.map((step, index) => (
                <li key={`${step.node}-${index}`}>
                  <code>{step.node}</code> · {step.status}
                  {step.intent ? ` · intent ${String(step.intent)}` : ""}
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
      <details className="panel" style={{ marginTop: 16 }} onToggle={(e) => { if ((e.currentTarget as HTMLDetailsElement).open) loadDocs(); }}>
        <summary><strong>Knowledge Base (RAG) &amp; Web Scraper (Bright Data)</strong></summary>
        <form className="stack" onSubmit={scrapeWebsite} style={{ marginTop: 12 }}>
          <label>
            Scrape website URL (Bright Data / direct HTTP into RAG)
            <input type="url" required maxLength={1000} value={scrapeUrl} onChange={(e) => setScrapeUrl(e.target.value)} placeholder="https://example.com/pricing" />
          </label>
          <div>
            <button className="primary" type="submit" disabled={scrapeBusy}>{scrapeBusy ? "Scraping…" : "Scrape & Index URL"}</button>
          </div>
          {scrapeStatus && <p className="muted">{scrapeStatus}</p>}
        </form>
        <hr style={{ border: 0, borderTop: "1px solid var(--border)", margin: "16px 0" }} />
        <form className="stack" onSubmit={addDoc}>
          <label>
            Document title
            <input required maxLength={200} value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder="ICP & Competitor Notes" />
          </label>
          <label>
            Content
            <textarea rows={3} required maxLength={12000} value={docContent} onChange={(e) => setDocContent(e.target.value)} placeholder="Paste product details, competitor notes, or FAQs..." />
          </label>
          <div>
            <button className="primary" type="submit" disabled={docBusy}>{docBusy ? "Indexing…" : "Save to Knowledge Base"}</button>
          </div>
        </form>
        {docs.length > 0 && (
          <ul className="list" style={{ marginTop: 12 }}>
            {docs.map((d) => (
              <li key={d.id}><strong>{d.title}</strong> ({d.source_type}): {d.content.slice(0, 120)}{d.content.length > 120 ? "…" : ""}</li>
            ))}
          </ul>
        )}
      </details>
    </>
  );
}
