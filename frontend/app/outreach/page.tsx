"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { api, messageOf } from "@/lib/api";

type Draft = {
  id: string;
  lead_id: string;
  subject: string;
  body: string;
  source: string;
  status: "draft" | "approved" | "sent_mock" | "cancelled";
  drafted_by: string | null;
  approved_by: string | null;
};
type LeadOption = { id: string; name: string; email: string | null };

export default function OutreachPage() {
  return (
    <AppShell title="Follow-up outreach">
      <OutreachView />
    </AppShell>
  );
}

function OutreachView() {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [leads, setLeads] = useState<LeadOption[]>([]);
  const [leadId, setLeadId] = useState("");
  const [purpose, setPurpose] = useState("");
  const [suppressEmail, setSuppressEmail] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [draftPage, leadPage] = await Promise.all([
        api<{ items: Draft[] }>("/api/v1/outreach/drafts?limit=50", { org: true }),
        api<{ items: LeadOption[] }>("/api/v1/leads?limit=100", { org: true }),
      ]);
      setDrafts(draftPage.items);
      setLeads(leadPage.items);
    } catch (err) {
      setError(messageOf(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function act(path: string, success: string, body?: unknown) {
    setError(null);
    setNotice(null);
    try {
      await api(path, { method: "POST", org: true, body: body ? JSON.stringify(body) : undefined });
      setNotice(success);
      await load();
    } catch (err) {
      setError(messageOf(err));
    }
  }

  return (
    <>
      <p className="panel muted">
        Sending only records the send in this app (mock transport). No email leaves GrowthPilot. Drafts come from a
        template with placeholders you must complete, and a different team member must approve each one before it can be sent.
      </p>
      {notice && <p className="muted">{notice}</p>}
      {error && <p className="error">{error}</p>}

      <div className="grid-2" style={{ marginTop: 16 }}>
        <section className="panel">
          <h2>New draft</h2>
          <form
            className="stack"
            onSubmit={(event) => {
              event.preventDefault();
              act("/api/v1/outreach/drafts/generate", "Draft created from a template. Complete the placeholders, then ask a colleague to approve it.", {
                lead_id: leadId,
                purpose: purpose || undefined,
              });
            }}
          >
            <label>
              Lead
              <select required value={leadId} onChange={(e) => setLeadId(e.target.value)}>
                <option value="">Choose a lead</option>
                {leads.map((lead) => (
                  <option key={lead.id} value={lead.id}>
                    {lead.name}{lead.email ? "" : " (no email)"}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Reason for following up (optional)
              <input value={purpose} onChange={(e) => setPurpose(e.target.value)} />
            </label>
            <button className="primary" type="submit" disabled={!leadId}>Create template draft</button>
          </form>
        </section>

        <section className="panel">
          <h2>Suppression list</h2>
          <p className="muted">Addresses here never receive follow-ups.</p>
          <form
            className="stack"
            onSubmit={(event) => {
              event.preventDefault();
              act("/api/v1/outreach/suppression", "Added to the suppression list.", { email: suppressEmail });
              setSuppressEmail("");
            }}
          >
            <label>
              Email
              <input type="email" required value={suppressEmail} onChange={(e) => setSuppressEmail(e.target.value)} />
            </label>
            <button type="submit">Suppress address</button>
          </form>
        </section>
      </div>

      <section className="panel" style={{ marginTop: 16 }} data-tour="outreach-drafts">
        <h2>Drafts</h2>
        {drafts.length === 0 && <p className="muted">No drafts yet.</p>}
        <ul className="list">
          {drafts.map((draft) => {
            const lead = leads.find((item) => item.id === draft.lead_id);
            return (
              <li key={draft.id}>
                <div className="row spread">
                  <strong>{draft.subject}</strong>
                  <span className="badge">{draft.status === "sent_mock" ? "recorded (mock)" : draft.status}</span>
                </div>
                <p className="muted">
                  To {lead?.name ?? "lead"} · {draft.source === "template" ? "template draft" : "written by hand"}
                </p>
                <pre style={{ whiteSpace: "pre-wrap", fontFamily: "inherit" }}>{draft.body}</pre>
                <div className="row">
                  {draft.status === "draft" && (
                    <button onClick={() => act(`/api/v1/outreach/drafts/${draft.id}/approve`, "Approved.")}>Approve</button>
                  )}
                  {draft.status === "approved" && (
                    <button className="primary" onClick={() => act(`/api/v1/outreach/drafts/${draft.id}/send`, "Recorded by the mock transport. Nothing was sent to a real inbox.")}>
                      Record send (mock)
                    </button>
                  )}
                  {(draft.status === "draft" || draft.status === "approved") && (
                    <button onClick={() => act(`/api/v1/outreach/drafts/${draft.id}/cancel`, "Cancelled.")}>Cancel</button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
