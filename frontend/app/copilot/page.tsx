"use client";

import { FormEvent, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { api, messageOf, setLiveAccessCode } from "@/lib/api";

type Trace = { node: string; status: string; at: string; [key: string]: unknown };
type AgentResponse = {
  intent: string | null;
  classifier: string;
  status: string;
  result: Record<string, unknown>;
  approvals_queued: { type: string; id: string; next: string }[];
  trace: Trace[];
};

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
  const [accessCode, setAccessCode] = useState("");
  const [accessStatus, setAccessStatus] = useState("");
  const [accessBusy, setAccessBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function unlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAccessBusy(true);
    setAccessStatus("");
    setLiveAccessCode(accessCode.trim());
    try {
      const status = await api<{ configured: boolean; access_required?: boolean }>("/api/v1/content/ai-status", { org: true });
      if (status.configured) {
        setAccessStatus("Live AI unlocked for this tab.");
        setAccessCode("");
      } else {
        setLiveAccessCode("");
        setAccessStatus(status.access_required ? "That code didn’t unlock live AI." : "Live AI isn’t configured. Template mode is available.");
      }
    } catch (err) {
      setLiveAccessCode("");
      setAccessStatus(messageOf(err));
    } finally {
      setAccessBusy(false);
    }
  }
  const [response, setResponse] = useState<AgentResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      <details className="panel" style={{ marginTop: 16 }}>
        <summary>Live AI access (optional)</summary>
        <p className="muted">Enter the judge access code, not an OpenRouter API key. Without it, Copilot still works with rules and templates.</p>
        <form className="stack" onSubmit={unlock}>
          <label>
            Judge access code
            <input type="password" autoComplete="off" maxLength={256} required value={accessCode} onChange={(e) => setAccessCode(e.target.value)} />
          </label>
          <div className="row">
            <button type="submit" disabled={accessBusy}>Unlock live AI</button>
            <button type="button" disabled={accessBusy} onClick={() => { setLiveAccessCode(""); setAccessCode(""); setAccessStatus("Template mode is on."); }}>Lock live AI</button>
          </div>
          {accessStatus && <p role="status">{accessStatus}</p>}
        </form>
      </details>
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
    </>
  );
}
