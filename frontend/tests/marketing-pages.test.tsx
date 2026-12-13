import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AnalyticsPage from "@/app/analytics/page";
import OutreachPage from "@/app/outreach/page";
import { saveSession } from "@/lib/api";
import { mockFetch } from "./fetchMock";

const mocks = vi.hoisted(() => {
  const replace = vi.fn();
  return { replace, router: { replace, push: vi.fn() } };
});
vi.mock("next/navigation", () => ({ useRouter: () => mocks.router, useParams: () => ({}) }));

const summary = (conversion: number | null) => ({
  range: { from: null, to: null },
  leads: {
    total: 4,
    by_stage: { new: 1, contacted: 0, qualified: 1, proposal: 0, negotiation: 0, won: 1, lost: 1 },
    by_classification: { hot: 1, unscored: 3 },
    conversion_rate_percent: conversion,
    sources: [{ source: "referral", count: 3 }, { source: "unknown", count: 1 }],
  },
  tasks: { open: 2, overdue: 1 },
  outreach: { drafts_awaiting_approval: 1, approved_not_sent: 0, recorded_by_mock_transport: 2, note: "Mock transport only." },
  content: { items: 3, approved: 1 },
  campaigns: { plans: 1, approved: 0, planned_budget_cents: 250000, note: "Planned budgets only." },
});

describe("analytics page", () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.replace.mockReset();
    saveSession({ token: "tok", orgId: "org-1", email: "a@b.c", name: "Asha" });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("shows computed metrics from the API", async () => {
    mockFetch({ "GET /api/v1/analytics/summary": { body: summary(50) } });
    render(<AnalyticsPage />);
    expect(await screen.findByText("50%")).toBeTruthy();
    expect(screen.getByText("referral")).toBeTruthy();
    expect(screen.getByText("1 overdue")).toBeTruthy();
    expect(screen.getByText("$2,500.00")).toBeTruthy();
  });

  it("says plainly when conversion cannot be computed", async () => {
    mockFetch({ "GET /api/v1/analytics/summary": { body: summary(null) } });
    render(<AnalyticsPage />);
    expect(await screen.findByText("No won or lost leads yet")).toBeTruthy();
  });
});

describe("outreach page", () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.replace.mockReset();
    saveSession({ token: "tok", orgId: "org-1", email: "a@b.c", name: "Asha" });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("labels the send as a mock and approves through the API", async () => {
    const fetchMock = mockFetch({
      "GET /api/v1/outreach/drafts?limit=50": {
        body: {
          items: [{ id: "f1", lead_id: "l1", subject: "Following up", body: "Hi", source: "template", status: "draft", drafted_by: "u2", approved_by: null }],
          total: 1, limit: 50, offset: 0,
        },
      },
      "GET /api/v1/leads?limit=100": { body: { items: [{ id: "l1", name: "Ravi", email: "ravi@example.com" }], total: 1 } },
      "POST /api/v1/outreach/drafts/f1/approve": { body: { id: "f1", status: "approved" } },
    });
    render(<OutreachPage />);

    expect(await screen.findByText("Following up")).toBeTruthy();
    expect(screen.getByText(/Sending only records the send in this app/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));

    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([url, init]) => String(url).endsWith("/drafts/f1/approve") && init?.method === "POST")).toBe(true);
    });
  });
});
