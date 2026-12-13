"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { api, messageOf } from "@/lib/api";
import { formatCents } from "@/lib/marketing";
import { BarChart } from "@/components/BarChart";
import { STAGE_LABELS, STAGES, Stage } from "@/lib/types";

type Summary = {
  leads: {
    total: number;
    by_stage: Record<string, number>;
    by_classification: Record<string, number>;
    conversion_rate_percent: number | null;
    sources: { source: string; count: number }[];
  };
  tasks: { open: number; overdue: number };
  outreach: { drafts_awaiting_approval: number; approved_not_sent: number; recorded_by_mock_transport: number; note: string };
  content: { items: number; approved: number };
  campaigns: { plans: number; approved: number; planned_budget_cents: number; note: string };
};

export default function AnalyticsPage() {
  return (
    <AppShell title="Analytics">
      <AnalyticsView />
    </AppShell>
  );
}

function AnalyticsView() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const query = new URLSearchParams();
    if (from) query.set("from", from);
    if (to) query.set("to", to);
    const suffix = query.toString() ? `?${query}` : "";
    try {
      setData(await api<Summary>(`/api/v1/analytics/summary${suffix}`, { org: true }));
      setError(null);
    } catch (err) {
      setError(messageOf(err));
    }
  }, [from, to]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <>
      <div className="row" style={{ marginBottom: 16 }}>
        <label>
          From (lead created)
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          To
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>
      {error && <p className="error">{error}</p>}
      {data && (
        <>
          <div className="feature-grid" style={{ marginBottom: 16 }} data-tour="analytics-metrics">
            <div className="panel">
              <p className="muted">Total leads</p>
              <h2>{data.leads.total}</h2>
            </div>
            <div className="panel">
              <p className="muted">Conversion (won ÷ won + lost)</p>
              <h2>
                {data.leads.conversion_rate_percent === null
                  ? "No won or lost leads yet"
                  : `${data.leads.conversion_rate_percent}%`}
              </h2>
            </div>
            <div className="panel">
              <p className="muted">Open tasks</p>
              <h2>{data.tasks.open}</h2>
              <p className="overdue">{data.tasks.overdue} overdue</p>
            </div>
            <div className="panel">
              <p className="muted">Planned campaign budget</p>
              <h2>{formatCents(data.campaigns.planned_budget_cents)}</h2>
              <p className="muted">{data.campaigns.note}</p>
            </div>
          </div>

          <div className="grid-2">
            <section className="panel">
              <h2>Pipeline funnel (current stage)</h2>
              <BarChart
                title="Pipeline funnel"
                data={STAGES.map((stage: Stage) => ({ label: STAGE_LABELS[stage], value: data.leads.by_stage[stage] ?? 0 }))}
              />
            </section>
            <section className="panel">
              <h2>Lead sources</h2>
              <BarChart
                title="Lead sources"
                data={data.leads.sources.map((row) => ({ label: row.source, value: row.count }))}
              />
            </section>
          </div>
          <section className="panel" style={{ marginTop: 16 }}>
            <h2>Scoring classification</h2>
            <BarChart
              title="Scoring classification"
              data={["hot", "warm", "cold", "unscored"].map((label) => ({ label, value: data.leads.by_classification[label] ?? 0 }))}
            />
          </section>

          <section className="panel" style={{ marginTop: 16 }}>
            <h2>Outreach and content</h2>
            <p className="muted">{data.outreach.note}</p>
            <ul className="list">
              <li>Drafts awaiting approval: {data.outreach.drafts_awaiting_approval}</li>
              <li>Approved, not yet sent: {data.outreach.approved_not_sent}</li>
              <li>Recorded by mock transport: {data.outreach.recorded_by_mock_transport}</li>
              <li>Content items approved: {data.content.approved} of {data.content.items}</li>
            </ul>
          </section>
        </>
      )}
    </>
  );
}
