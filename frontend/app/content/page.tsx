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
type ViralKit = {
  platform: string;
  hooks: string[];
  caption: string;
  hashtags: string[];
  mentions: string[];
  best_time: string;
  source: string;
  model: string | null;
};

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
  const [viralForm, setViralForm] = useState({ topic: "", platform: "instagram", audience: "", tone: "Bold & Viral", keywords: "" });
  const [viralKit, setViralKit] = useState<ViralKit | null>(null);
  const [viralBusy, setViralBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function generateViral(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setViralBusy(true);
    setError(null);
    setCopied(null);
    try {
      const kit = await api<ViralKit>("/api/v1/content/viral-kit", {
        method: "POST",
        org: true,
        body: JSON.stringify({
          topic: viralForm.topic,
          platform: viralForm.platform,
          audience: viralForm.audience || undefined,
          tone: viralForm.tone || undefined,
          keywords: viralForm.keywords || undefined,
        }),
      });
      setViralKit(kit);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setViralBusy(false);
    }
  }

  function copyText(label: string, text: string) {
    navigator.clipboard?.writeText(text);
    setCopied(label);
    window.setTimeout(() => setCopied(null), 2000);
  }

  async function saveKitAsDraft() {
    if (!viralKit) return;
    const typeMap: Record<string, string> = {
      instagram: "instagram_caption",
      linkedin: "linkedin_post",
      facebook: "facebook_post",
      youtube: "video_script",
      x: "promo_message",
    };
    await run("/api/v1/content", "Saved viral caption as a content draft.", "POST", {
      title: viralForm.topic || "Viral Social Post",
      content_type: typeMap[viralKit.platform] ?? "instagram_caption",
      audience: viralForm.audience || undefined,
      tone: viralForm.tone || undefined,
      keywords: viralForm.keywords || undefined,
      body: viralKit.caption,
    });
  }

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

      <section className="panel" style={{ marginTop: 16 }}>
        <div className="row spread">
          <div>
            <p className="eyebrow">Reach &amp; Engagement Studio</p>
            <h2 style={{ margin: "4px 0" }}>Viral Caption, Hashtags &amp; Mentions Generator</h2>
          </div>
          {copied && <span className="badge hot">Copied {copied}!</span>}
        </div>
        <form className="grid-2" onSubmit={generateViral} style={{ marginTop: 12 }}>
          <label>
            Topic / Offer
            <input required value={viralForm.topic} onChange={(e) => setViralForm({ ...viralForm, topic: e.target.value })} placeholder="AI Lead Scoring for Small Businesses" />
          </label>
          <label>
            Platform
            <select value={viralForm.platform} onChange={(e) => setViralForm({ ...viralForm, platform: e.target.value })}>
              <option value="instagram">Instagram</option>
              <option value="linkedin">LinkedIn</option>
              <option value="x">X / Twitter</option>
              <option value="youtube">YouTube Shorts</option>
              <option value="facebook">Facebook</option>
            </select>
          </label>
          <label>
            Target audience
            <input value={viralForm.audience} onChange={(e) => setViralForm({ ...viralForm, audience: e.target.value })} placeholder="Founders & SaaS marketers" />
          </label>
          <label>
            Tone
            <select value={viralForm.tone} onChange={(e) => setViralForm({ ...viralForm, tone: e.target.value })}>
              <option value="Bold & Viral">Bold &amp; Viral</option>
              <option value="Friendly & Relatable">Friendly &amp; Relatable</option>
              <option value="Luxury & Editorial">Luxury &amp; Editorial</option>
              <option value="Educational & Tactical">Educational &amp; Tactical</option>
            </select>
          </label>
          <label style={{ gridColumn: "1 / -1" }}>
            Keywords (comma-separated)
            <input value={viralForm.keywords} onChange={(e) => setViralForm({ ...viralForm, keywords: e.target.value })} placeholder="AI marketing, lead scoring, automation" />
          </label>
          <div>
            <button className="primary" type="submit" disabled={viralBusy}>{viralBusy ? "Generating…" : "Generate Viral Kit"}</button>
          </div>
        </form>

        {viralKit && (
          <div className="viral-kit-grid" style={{ marginTop: 16 }}>
            <div className="viral-box">
              <div className="row spread">
                <strong>Scroll-Stopping Hooks</strong>
                <span className="muted">{viralKit.best_time}</span>
              </div>
              <ul className="list">
                {viralKit.hooks.map((h, i) => (
                  <li key={i}>{h}</li>
                ))}
              </ul>
            </div>

            <div className="viral-box">
              <div className="row spread">
                <strong>Ready-to-Post Caption</strong>
                <div className="row" style={{ gap: 6 }}>
                  <button type="button" onClick={() => copyText("caption", viralKit.caption)}>Copy Caption</button>
                  <button className="primary" type="button" onClick={saveKitAsDraft}>Save as Draft</button>
                </div>
              </div>
              <pre className="viral-caption-pre">{viralKit.caption}</pre>
            </div>

            <div className="viral-box">
              <div className="row spread">
                <strong>Viral Hashtags ({viralKit.hashtags.length})</strong>
                <button type="button" onClick={() => copyText("hashtags", viralKit.hashtags.join(" "))}>Copy Hashtags</button>
              </div>
              <div className="tag-cloud">
                {viralKit.hashtags.map((tag) => (
                  <button key={tag} type="button" className="tag-chip" onClick={() => copyText(tag, tag)}>{tag}</button>
                ))}
              </div>
            </div>

            <div className="viral-box">
              <div className="row spread">
                <strong>Viral @Mentions &amp; Tag Prompts</strong>
                <button type="button" onClick={() => copyText("mentions", viralKit.mentions.join("\n"))}>Copy Mentions</button>
              </div>
              <ul className="list">
                {viralKit.mentions.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </section>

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
