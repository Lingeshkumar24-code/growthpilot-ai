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

type DetailedReport = {
  generated_at: string;
  organization: string;
  range: { from: string | null; to: string | null };
  executive_summary: string;
  summary_source: string;
  summary_model: string | null;
  kpis: {
    total_leads: number;
    scored_leads: number;
    average_score: number | null;
    conversion_rate_percent: number | null;
    open_tasks: number;
    overdue_tasks: number;
    followups_draft: number;
    followups_approved: number;
    followups_sent: number;
    content_items: number;
    content_approved: number;
    social_posts: number;
    campaign_plans: number;
    planned_budget_cents: number;
    knowledge_documents: number;
  };
  pipeline_funnel: { stage: string; count: number; share_percent: number }[];
  scoring_breakdown: { hot: number; warm: number; cold: number; unscored: number };
  top_leads: { name: string; company: string; stage: string; score: number | null; classification: string }[];
  campaigns: { name: string; status: string; budget_cents: number; duration_days: number }[];
  social_by_platform: Record<string, number>;
  recommendations: string[];
  markdown: string;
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
  const [report, setReport] = useState<DetailedReport | null>(null);
  const [reportBusy, setReportBusy] = useState(false);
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

  async function generateReport() {
    setReportBusy(true);
    setError(null);
    const query = new URLSearchParams();
    if (from) query.set("from", from);
    if (to) query.set("to", to);
    const suffix = query.toString() ? `?${query}` : "";
    try {
      setReport(await api<DetailedReport>(`/api/v1/analytics/report${suffix}`, { org: true }));
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setReportBusy(false);
    }
  }

  function downloadMarkdown() {
    if (!report) return;
    const blob = new Blob([report.markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `growthpilot-report-${report.organization.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`;
    link.click();
    URL.revokeObjectURL(url);
  }

  useEffect(() => {
    load();
  }, [load]);

  return (
    <>
      <div className="row no-print" style={{ marginBottom: 16, alignItems: "flex-end" }}>
        <label>
          From (lead created)
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          To
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <button className="primary" type="button" onClick={generateReport} disabled={reportBusy}>
          {reportBusy ? "Generating Report…" : "Generate Detailed Report"}
        </button>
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

      {report && (
        <article className="report-sheet" aria-label="Detailed Business Growth Report">
          <header className="report-header">
            <div>
              <p className="eyebrow">Executive Growth Report</p>
              <h2 style={{ margin: "4px 0" }}>{report.organization} — Growth &amp; Marketing Report</h2>
              <p className="muted" style={{ margin: 0 }}>
                Generated {new Date(report.generated_at).toLocaleString()} · Source: {report.summary_source}
                {report.summary_model ? ` (${report.summary_model})` : ""}
              </p>
            </div>
            <div className="row no-print">
              <button type="button" onClick={downloadMarkdown}>Download Markdown (.md)</button>
              <button className="primary" type="button" onClick={() => window.print()}>Print / Save PDF</button>
            </div>
          </header>

          <section className="report-summary-box">
            <h3 style={{ marginTop: 0 }}>Executive Summary</h3>
            <p style={{ marginBottom: 0 }}>{report.executive_summary}</p>
          </section>

          <div className="report-kpi-grid">
            <div className="report-kpi">
              <span className="muted">Total Leads (Avg Score)</span>
              <div className="kpi-value">{report.kpis.total_leads}</div>
              <span className="muted">Avg: {report.kpis.average_score ?? "N/A"} / 100</span>
            </div>
            <div className="report-kpi">
              <span className="muted">Win Conversion</span>
              <div className="kpi-value">{report.kpis.conversion_rate_percent !== null ? `${report.kpis.conversion_rate_percent}%` : "N/A"}</div>
              <span className="muted">Hot: {report.scoring_breakdown.hot} · Warm: {report.scoring_breakdown.warm}</span>
            </div>
            <div className="report-kpi">
              <span className="muted">Follow-ups &amp; Tasks</span>
              <div className="kpi-value">{report.kpis.followups_sent} sent</div>
              <span className="muted">{report.kpis.followups_draft} drafts · {report.kpis.overdue_tasks} overdue</span>
            </div>
            <div className="report-kpi">
              <span className="muted">Content &amp; Social</span>
              <div className="kpi-value">{report.kpis.content_items} / {report.kpis.social_posts}</div>
              <span className="muted">{report.kpis.content_approved} content approved</span>
            </div>
            <div className="report-kpi">
              <span className="muted">Campaign Budget</span>
              <div className="kpi-value">{formatCents(report.kpis.planned_budget_cents)}</div>
              <span className="muted">{report.kpis.campaign_plans} plan(s)</span>
            </div>
            <div className="report-kpi">
              <span className="muted">RAG Knowledge Base</span>
              <div className="kpi-value">{report.kpis.knowledge_documents}</div>
              <span className="muted">Indexed docs &amp; scrapes</span>
            </div>
          </div>

          <div className="grid-2">
            <section>
              <h3>Pipeline Funnel Breakdown</h3>
              <table className="report-table">
                <thead>
                  <tr><th>Stage</th><th>Leads</th><th>Share</th></tr>
                </thead>
                <tbody>
                  {report.pipeline_funnel.map((row) => (
                    <tr key={row.stage}>
                      <td style={{ textTransform: "capitalize" }}>{row.stage.replace(/_/g, " ")}</td>
                      <td>{row.count}</td>
                      <td style={{ width: "45%" }}>
                        <div className="row" style={{ gap: 8 }}>
                          <div className="report-bar-track" style={{ flex: 1 }}>
                            <div className="report-bar-fill" style={{ width: `${row.share_percent}%` }} />
                          </div>
                          <span>{row.share_percent}%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section>
              <h3>Top Scored Leads</h3>
              {report.top_leads.length === 0 ? (
                <p className="muted">No leads recorded yet.</p>
              ) : (
                <table className="report-table">
                  <thead>
                    <tr><th>Lead</th><th>Stage</th><th>Score</th></tr>
                  </thead>
                  <tbody>
                    {report.top_leads.map((lead) => (
                      <tr key={`${lead.name}-${lead.stage}`}>
                        <td><strong>{lead.name}</strong><div className="muted">{lead.company}</div></td>
                        <td style={{ textTransform: "capitalize" }}>{lead.stage}</td>
                        <td>
                          {lead.score ?? "—"} <span className={`badge ${lead.classification}`}>{lead.classification}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>

          <section style={{ marginTop: 20 }}>
            <h3>Prioritized Recommendations</h3>
            <ul className="list">
              {report.recommendations.map((rec, idx) => (
                <li key={idx}>{rec}</li>
              ))}
            </ul>
          </section>
        </article>
      )}
    </>
  );
}
