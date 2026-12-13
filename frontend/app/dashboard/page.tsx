"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { api, ApiError, clearSession } from "@/lib/api";
import { Pipeline, Reminders, STAGE_LABELS, Stage } from "@/lib/types";
import { buildLeadPayload, EMPTY_DRAFT, FACTOR_KEYS, FACTOR_LABELS, LeadDraft, LeadFormError } from "@/lib/leadForm";
import { useSession } from "@/lib/useSession";
import { AiEyeTracker } from "@/components/AiEyeTracker";
import { Sidebar } from "@/components/Sidebar";
import { leadAvatarUrl } from "@/lib/avatar";

export default function DashboardPage() {
  const router = useRouter();
  const { session, ready } = useSession();
  const [pipeline, setPipeline] = useState<Pipeline | null>(null);
  const [reminders, setReminders] = useState<Reminders | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [lead, setLead] = useState<LeadDraft>(EMPTY_DRAFT);
  const [dropTarget, setDropTarget] = useState<Stage | null>(null);
  const [demoBusy, setDemoBusy] = useState(false);

  async function loadDemo() {
    setDemoBusy(true);
    setError(null);
    try {
      await api("/api/v1/pipeline/demo", { method: "POST", org: true });
      await load();
    } catch (err) {
      handleError(err);
    } finally {
      setDemoBusy(false);
    }
  }

  const handleError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(err instanceof Error ? err.message : "Something went wrong");
    },
    [router],
  );

  const load = useCallback(async () => {
    try {
      const [board, upcoming] = await Promise.all([
        api<Pipeline>("/api/v1/pipeline", { org: true }),
        api<Reminders>("/api/v1/tasks/reminders", { org: true }),
      ]);
      setPipeline(board);
      setReminders(upcoming);
      setError(null);
    } catch (err) {
      handleError(err);
    }
  }, [handleError]);

  useEffect(() => {
    if (ready && session) load();
  }, [ready, session, load]);

  async function moveLead(leadId: string, stage: Stage) {
    try {
      await api(`/api/v1/leads/${leadId}`, { method: "PATCH", org: true, body: JSON.stringify({ stage }) });
      await load();
    } catch (err) {
      handleError(err);
    }
  }

  async function createLead(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const payload = buildLeadPayload(lead);
      await api("/api/v1/leads", { method: "POST", org: true, body: JSON.stringify(payload) });
      setLead(EMPTY_DRAFT);
      setShowForm(false);
      await load();
    } catch (err) {
      if (err instanceof LeadFormError) {
        setError(err.message);
      } else {
        handleError(err);
      }
    }
  }

  function signOut() {
    clearSession();
    router.replace("/login");
  }

  if (!ready || !session) {
    return <p className="container">Loading…</p>;
  }

  return (
    <div className="app-layout">
      <Sidebar userLabel={session.name || session.email} onSignOut={signOut} />
      <main className="app-main">
        <AiEyeTracker />
        <div className="row spread">
          <h1>Pipeline {pipeline && <span className="muted">({pipeline.total} leads)</span>}</h1>
          <div className="row">
            <button type="button" onClick={loadDemo} disabled={demoBusy}>
              {demoBusy ? "Loading demo…" : "Load Demo Data"}
            </button>
            <button className="primary" data-tour="add-lead" onClick={() => setShowForm((open) => !open)}>
              {showForm ? "Close" : "Add lead"}
            </button>
          </div>
        </div>

        {error && <p className="error">{error}</p>}

        {showForm && (
          <form className="panel stack" onSubmit={createLead} style={{ marginBottom: 16 }}>
            <div className="grid-2">
              <label>
                Name
                <input required value={lead.name} onChange={(e) => setLead({ ...lead, name: e.target.value })} />
              </label>
              <label>
                Email
                <input type="email" value={lead.email} onChange={(e) => setLead({ ...lead, email: e.target.value })} />
              </label>
              <label>
                Company
                <input value={lead.company} onChange={(e) => setLead({ ...lead, company: e.target.value })} />
              </label>
              <label>
                Source
                <input value={lead.source} onChange={(e) => setLead({ ...lead, source: e.target.value })} />
              </label>
            </div>
            <p className="muted">
              Scores are optional. A lead gets a score once at least one factor is filled in.
            </p>
            <div className="grid-2">
              {FACTOR_KEYS.map((key) => (
                <label key={key}>
                  {FACTOR_LABELS[key]} (0–100)
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    value={lead[key]}
                    onChange={(e) => setLead({ ...lead, [key]: e.target.value })}
                  />
                </label>
              ))}
            </div>
            <div>
              <button className="primary" type="submit">Save lead</button>
            </div>
          </form>
        )}

        {reminders && (reminders.overdue.length > 0 || reminders.due_soon.length > 0) && (
          <section className="panel" style={{ marginBottom: 16 }}>
            <h2>Your reminders</h2>
            <ul className="list">
              {reminders.overdue.map((task) => (
                <li key={task.id} className="overdue">
                  Overdue: {task.title} <span className="muted">({new Date(task.due_at ?? "").toLocaleString()})</span>
                </li>
              ))}
              {reminders.due_soon.map((task) => (
                <li key={task.id}>
                  Due soon: {task.title} <span className="muted">({new Date(task.due_at ?? "").toLocaleString()})</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {pipeline && (
          <section className="board" data-tour="pipeline" role="region" aria-label="Pipeline stages" tabIndex={0}>
            {pipeline.stages.map((column) => (
              <div
                key={column.stage}
                className={`column${dropTarget === column.stage ? " drop-target" : ""}`}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDropTarget(column.stage);
                }}
                onDragLeave={() => setDropTarget(null)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDropTarget(null);
                  const leadId = event.dataTransfer.getData("text/plain");
                  if (leadId) moveLead(leadId, column.stage);
                }}
              >
                <h3>
                  <span>{STAGE_LABELS[column.stage]}</span>
                  <span className="muted">{column.count}</span>
                </h3>
                <ul className="cards">
                  {column.leads.map((card) => (
                    <li
                      key={card.id}
                      className="card"
                      draggable
                      onDragStart={(event) => event.dataTransfer.setData("text/plain", card.id)}
                    >
                      <div className="card-head">
                        <img src={leadAvatarUrl(card.name, card.company)} alt="" className="lead-avatar" />
                        <div className="card-meta">
                          <Link href={`/leads/${card.id}`} className="name">
                            {card.name}
                          </Link>
                          {card.company && <div className="muted">{card.company}</div>}
                        </div>
                      </div>
                      {card.classification && (
                        <span className={`badge ${card.classification}`}>
                          {card.classification}
                          {card.score !== null ? ` · ${card.score}` : ""}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}
      </main>
    </div>
  );
}
