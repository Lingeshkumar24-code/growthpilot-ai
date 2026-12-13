"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { api, messageOf } from "@/lib/api";

type Item = {
  id: string;
  title: string;
  content_type: string;
  audience: string | null;
  tone: string | null;
  keywords: string | null;
  cta: string | null;
  body: string;
  status: "draft" | "approved";
};

type Version = { version: number; source: string; body: string; created_at: string };
type AiStatus = { provider: string; configured: boolean; model: string | null; live_verified: boolean; note: string };

export default function ContentPage() {
  return (
    <AppShell title="Content studio">
      <ContentView />
    </AppShell>
  );
}

function ContentView() {
  const [items, setItems] = useState<Item[]>([]);
  const [types, setTypes] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState("");
  const [versions, setVersions] = useState<Version[]>([]);
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);
  const [form, setForm] = useState({ title: "", content_type: "", audience: "", tone: "", keywords: "", cta: "" });
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [list, typeList, status] = await Promise.all([
        api<{ items: Item[] }>("/api/v1/content?limit=50", { org: true }),
        api<{ types: string[] }>("/api/v1/content/types", { org: true }),
        api<AiStatus>("/api/v1/content/ai-status", { org: true }),
      ]);
      setAiStatus(status);
      setItems(list.items);
      setTypes(typeList.types);
      setForm((current) => (current.content_type ? current : { ...current, content_type: typeList.types[0] ?? "" }));
    } catch (err) {
      setError(messageOf(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const selected = items.find((item) => item.id === selectedId) ?? null;

  function open(item: Item) {
    setSelectedId(item.id);
    setEditBody(item.body);
    api<{ versions: Version[] }>(`/api/v1/content/${item.id}`, { org: true })
      .then((detail) => setVersions(detail.versions))
      .catch((err) => setError(messageOf(err)));
  }

  async function run(path: string, success: string, method = "POST", body?: unknown) {
    setError(null);
    setNotice(null);
    try {
      const updated = await api<Item>(path, { method, org: true, body: body ? JSON.stringify(body) : undefined });
      setNotice(success);
      await load();
      if (updated && updated.id) open(updated);
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payload = Object.fromEntries(Object.entries(form).filter(([, value]) => value.trim() !== ""));
    await run("/api/v1/content", "Draft generated from a template. Replace the placeholders with your facts, then request approval.", "POST", payload);
  }

  return (
    <>
      <p className="panel muted">
        Generator:{" "}
        {aiStatus === null
          ? "checking…"
          : aiStatus.configured
            ? `LLM provider (${aiStatus.model}). Output is not verified live in this build. Each draft shows its source.`
            : "template (no LLM provider configured). Bracketed placeholders mark facts only you can supply."}
      </p>
      {notice && <p className="muted">{notice}</p>}
      {error && <p className="error">{error}</p>}

      <div className="grid-2" style={{ marginTop: 16 }}>
        <section className="panel">
          <h2>New content</h2>
          <form className="stack" onSubmit={create}>
            <label>
              Title
              <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </label>
            <label>
              Type
              <select value={form.content_type} onChange={(e) => setForm({ ...form, content_type: e.target.value })}>
                {types.map((type) => (
                  <option key={type} value={type}>{type.replace(/_/g, " ")}</option>
                ))}
              </select>
            </label>
            <label>
              Audience
              <input value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })} />
            </label>
            <label>
              Tone
              <input value={form.tone} onChange={(e) => setForm({ ...form, tone: e.target.value })} />
            </label>
            <label>
              Keywords
              <input value={form.keywords} onChange={(e) => setForm({ ...form, keywords: e.target.value })} />
            </label>
            <label>
              Call to action
              <input value={form.cta} onChange={(e) => setForm({ ...form, cta: e.target.value })} />
            </label>
            <button className="primary" type="submit">Generate draft</button>
          </form>
        </section>

        <section className="panel">
          <h2>Library</h2>
          {items.length === 0 && <p className="muted">No content yet.</p>}
          <ul className="list">
            {items.map((item) => (
              <li key={item.id} className="row spread">
                <button onClick={() => open(item)} style={{ textAlign: "left" }}>
                  {item.title} <span className="muted">· {item.content_type.replace(/_/g, " ")}</span>
                </button>
                <span className="badge">{item.status}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {selected && (
        <section className="panel" style={{ marginTop: 16 }}>
          <h2>{selected.title}</h2>
          <textarea rows={10} value={editBody} onChange={(e) => setEditBody(e.target.value)} />
          <div className="row" style={{ marginTop: 8 }}>
            <button onClick={() => run(`/api/v1/content/${selected.id}`, "Saved as a new version. Approval is needed again.", "PATCH", { body: editBody })}>
              Save as new version
            </button>
            <button onClick={() => run(`/api/v1/content/${selected.id}/regenerate`, "New template version created.")}>Regenerate from template</button>
            <button className="primary" onClick={() => run(`/api/v1/content/${selected.id}/approve`, "Approved.")}>Approve</button>
          </div>
          <p className="muted">Approval must come from a different team member than the author.</p>
          <h3>Version history</h3>
          <ul className="list">
            {versions.map((version) => (
              <li key={version.version} className="row spread">
                <span>
                  v{version.version} <span className="muted">· {version.source} · {new Date(version.created_at).toLocaleString()}</span>
                </span>
                <button onClick={() => setEditBody(version.body)}>Load into editor</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
