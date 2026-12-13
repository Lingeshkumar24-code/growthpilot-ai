"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { api, ApiError, clearSession } from "@/lib/api";
import { buildLeadUpdate, draftFromLead, EMPTY_DRAFT, FACTOR_KEYS, FACTOR_LABELS, FactorKey, LeadDraft, LeadFormError } from "@/lib/leadForm";
import { Activity, Lead, ScoreExplanation, Stage, STAGE_LABELS, STAGES, Task } from "@/lib/types";
import { useSession } from "@/lib/useSession";
import { leadAvatarUrl } from "@/lib/avatar";

type Paged<T> = { items: T[]; total: number };

export default function LeadDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const leadId = String(params.id);
  const { session, ready } = useSession();

  const [lead, setLead] = useState<Lead | null>(null);
  const [draft, setDraft] = useState<LeadDraft>(EMPTY_DRAFT);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [explain, setExplain] = useState<ScoreExplanation | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [note, setNote] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDue, setTaskDue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) {
        clearSession();
        router.replace("/login");
        return;
      }
      setError(err instanceof Error ? err.message : "Something went wrong");
    },
    [router],
  );

  const load = useCallback(async () => {
    try {
      const [leadData, timeline, leadTasks, explanation] = await Promise.all([
        api<Lead>(`/api/v1/leads/${leadId}`, { org: true }),
        api<Paged<Activity>>(`/api/v1/leads/${leadId}/activities`, { org: true }),
        api<Paged<Task>>(`/api/v1/tasks?lead_id=${leadId}`, { org: true }),
        api<ScoreExplanation>(`/api/v1/leads/${leadId}/score`, { org: true }),
      ]);
      setLead(leadData);
      setExplain(explanation);
      setDraft(draftFromLead(leadData));
      setActivities(timeline.items);
      setTasks(leadTasks.items);
      setError(null);
    } catch (err) {
      handleError(err);
    }
  }, [leadId, handleError]);

  useEffect(() => {
    if (ready && session) load();
  }, [ready, session, load]);

  async function changeStage(stage: Stage) {
    try {
      await api(`/api/v1/leads/${leadId}`, { method: "PATCH", org: true, body: JSON.stringify({ stage }) });
      await load();
    } catch (err) {
      handleError(err);
    }
  }

  async function saveLead(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    try {
      const update = buildLeadUpdate(draft);
      await api(`/api/v1/leads/${leadId}`, { method: "PATCH", org: true, body: JSON.stringify(update) });
      setNotice("Lead saved.");
      await load();
    } catch (err) {
      if (err instanceof LeadFormError) {
        setError(err.message);
      } else {
        handleError(err);
      }
    }
  }

  async function removeLead() {
    if (!window.confirm("Delete this lead? Its timeline is deleted; its tasks stay but lose the lead link.")) return;
    try {
      await api(`/api/v1/leads/${leadId}`, { method: "DELETE", org: true });
      router.replace("/dashboard");
    } catch (err) {
      handleError(err);
    }
  }

  async function addNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!note.trim()) return;
    try {
      await api(`/api/v1/leads/${leadId}/activities`, {
        method: "POST",
        org: true,
        body: JSON.stringify({ body: note.trim() }),
      });
      setNote("");
      await load();
    } catch (err) {
      handleError(err);
    }
  }

  async function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api("/api/v1/tasks", {
        method: "POST",
        org: true,
        body: JSON.stringify({
          title: taskTitle.trim(),
          lead_id: leadId,
          due_at: taskDue ? new Date(taskDue).toISOString() : undefined,
        }),
      });
      setTaskTitle("");
      setTaskDue("");
      await load();
    } catch (err) {
      handleError(err);
    }
  }

  async function toggleTask(task: Task) {
    try {
      await api(`/api/v1/tasks/${task.id}`, {
        method: "PATCH",
        org: true,
        body: JSON.stringify({ completed: task.status !== "completed" }),
      });
      await load();
    } catch (err) {
      handleError(err);
    }
  }

  if (!ready || !session) {
    return <p className="container">Loading…</p>;
  }

  return (
    <>
      <header className="topbar">
        <Link href="/dashboard" className="brand">← Pipeline</Link>
        <span className="muted">{session.name || session.email}</span>
      </header>

      <main className="container">
        {error && <p className="error">{error}</p>}
        {notice && <p className="muted">{notice}</p>}
        {!lead ? (
          !error && <p>Loading lead…</p>
        ) : (
          <>
            <div className="row spread">
              <div className="row" style={{ gap: 14 }}>
                <img src={leadAvatarUrl(lead.name, lead.company)} alt="" className="lead-avatar-lg" />
                <div>
                  <h1 style={{ margin: 0 }}>{lead.name}</h1>
                  <p className="muted" style={{ margin: "4px 0 0" }}>
                    {[lead.company, lead.email, lead.source].filter(Boolean).join(" · ") || "No contact details"}
                  </p>
                </div>
              </div>
              <label style={{ minWidth: 200 }}>
                Stage
                <select value={lead.stage} onChange={(e) => changeStage(e.target.value as Stage)}>
                  {STAGES.map((stage) => (
                    <option key={stage} value={stage}>
                      {STAGE_LABELS[stage]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid-2" style={{ marginTop: 16 }}>
              <section className="panel">
                <h2>Scoring</h2>
                {explain && <ScoreBreakdown explain={explain} />}
                <p className="muted">
                  Rule-based heuristic. It is not a statistically calibrated probability.
                </p>
              </section>

              <section className="panel">
                <h2>Tasks</h2>
                <ul className="list">
                  {tasks.length === 0 && <li className="muted">No tasks for this lead.</li>}
                  {tasks.map((task) => (
                    <li key={task.id} className={task.status === "overdue" ? "overdue" : undefined}>
                      <label className="row" style={{ flexDirection: "row", color: "inherit" }}>
                        <input
                          type="checkbox"
                          style={{ width: "auto" }}
                          checked={task.status === "completed"}
                          onChange={() => toggleTask(task)}
                        />
                        <span style={{ textDecoration: task.status === "completed" ? "line-through" : "none" }}>
                          {task.title}
                        </span>
                        {task.due_at && <span className="muted">{new Date(task.due_at).toLocaleString()}</span>}
                      </label>
                    </li>
                  ))}
                </ul>
                <form className="stack" onSubmit={addTask} style={{ marginTop: 12 }}>
                  <input required placeholder="New task" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} />
                  <input type="datetime-local" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} />
                  <button type="submit">Add task</button>
                </form>
              </section>
            </div>

            <section className="panel" style={{ marginTop: 16 }}>
              <h2>Edit lead</h2>
              <form className="stack" onSubmit={saveLead}>
                <div className="grid-2">
                  <label>
                    Name
                    <input required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                  </label>
                  <label>
                    Email
                    <input type="email" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} />
                  </label>
                  <label>
                    Company
                    <input value={draft.company} onChange={(e) => setDraft({ ...draft, company: e.target.value })} />
                  </label>
                  <label>
                    Source
                    <input value={draft.source} onChange={(e) => setDraft({ ...draft, source: e.target.value })} />
                  </label>
                </div>
                <div className="grid-2">
                  {FACTOR_KEYS.map((key) => (
                    <label key={key}>
                      {FACTOR_LABELS[key]} (0–100)
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="any"
                        value={draft[key]}
                        onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                      />
                    </label>
                  ))}
                </div>
                <div className="row">
                  <button className="primary" type="submit">Save changes</button>
                  <button type="button" onClick={removeLead}>Delete lead</button>
                </div>
              </form>
            </section>

            <div className="grid-2" style={{ marginTop: 16 }}>
              <section className="panel">
                <h2>Add note</h2>
                <form className="stack" onSubmit={addNote}>
                  <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What happened on the call?" />
                  <button className="primary" type="submit">Save note</button>
                </form>
              </section>

              <section className="panel">
                <h2>Timeline</h2>
                <ul className="list timeline">
                  {activities.length === 0 && <li className="muted">No activity yet.</li>}
                  {activities.map((entry) => (
                    <li key={entry.id}>
                      <span className="muted">{new Date(entry.created_at).toLocaleString()}</span>
                      <div>
                        {entry.type === "created" && "Lead created"}
                        {entry.type === "stage_changed" &&
                          `Stage moved from ${STAGE_LABELS[entry.from_stage as Stage] ?? entry.from_stage} to ${STAGE_LABELS[entry.to_stage as Stage] ?? entry.to_stage}`}
                        {entry.type === "note" && entry.body}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </>
        )}
      </main>
    </>
  );
}

function signalFor(key: FactorKey, explain: ScoreExplanation): string {
  if (explain.factors[key] === null) return "missing";
  if (explain.positive_signals.includes(key)) return "helps";
  if (explain.negative_signals.includes(key)) return "hurts";
  return "neutral";
}

/** Each factor's value, its weighted contribution to the score, and whether it helps or hurts. */
function ScoreBreakdown({ explain }: { explain: ScoreExplanation }) {
  if (explain.score === null) {
    return <p className="muted">Not scored yet. Fill in at least one scoring factor in the edit form below.</p>;
  }
  return (
    <>
      <p>
        <strong>{explain.score}</strong> · <span className={`badge ${explain.classification}`}>{explain.classification}</span>
      </p>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.92rem" }}>
        <thead>
          <tr className="muted" style={{ textAlign: "left" }}>
            <th>Factor</th>
            <th>Value</th>
            <th>Contributes</th>
            <th>Effect</th>
          </tr>
        </thead>
        <tbody>
          {FACTOR_KEYS.map((key) => {
            const signal = signalFor(key, explain);
            return (
              <tr key={key} style={{ borderTop: "1px solid var(--border)" }}>
                <td>{FACTOR_LABELS[key]}</td>
                <td>{explain.factors[key] === null ? "not set" : explain.factors[key]}</td>
                <td>{explain.contributions[key] !== undefined ? `${explain.contributions[key]} pts` : "—"}</td>
                <td className={signal === "hurts" ? "overdue" : undefined}>{signal}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {explain.missing_factors.length > 0 && (
        <p className="muted">
          Missing factors are left out and the rest are re-weighted, so the score is not pulled toward zero.
        </p>
      )}
    </>
  );
}
