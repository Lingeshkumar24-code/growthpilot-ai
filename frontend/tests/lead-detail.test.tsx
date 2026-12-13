import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LeadDetailPage from "@/app/leads/[id]/page";
import { saveSession } from "@/lib/api";
import { mockFetch } from "./fetchMock";

const mocks = vi.hoisted(() => {
  const replace = vi.fn();
  // One stable router object, like the real Next.js router. A new object per render would loop the hooks.
  return { replace, router: { replace, push: vi.fn() } };
});
vi.mock("next/navigation", () => ({
  useRouter: () => mocks.router,
  useParams: () => ({ id: "lead-1" }),
}));

const lead = {
  id: "lead-1", name: "Ravi", email: "ravi@example.com", company: "Initech", source: "referral",
  stage: "new", notes: null, profile_fit: null, engagement: 70, purchase_intent: 85,
  budget_suitability: null, recent_activity: null, score: 78.2, classification: "hot",
  created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z",
};

const explainBody = {
  score: 78.2, classification: "hot", method: "weighted_rules_v1",
  factors: { profile_fit: null, engagement: 70, purchase_intent: 85, budget_suitability: null, recent_activity: null },
  contributions: { engagement: 31.8, purchase_intent: 46.4 },
  missing_factors: ["profile_fit", "budget_suitability", "recent_activity"],
  positive_signals: ["purchase_intent"], negative_signals: [], calibrated_probability: null,
};

const timeline = {
  total: 1,
  items: [{ id: "a1", type: "created", body: null, from_stage: null, to_stage: "new", actor_id: null, created_at: "2026-01-01T00:00:00Z" }],
};

describe("lead detail page", () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.replace.mockReset();
    saveSession({ token: "tok", orgId: "org-1", email: "a@b.c", name: "Asha" });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("shows the lead, its score and its timeline", async () => {
    mockFetch({
      "GET /api/v1/leads/lead-1": { body: lead },
      "GET /api/v1/leads/lead-1/activities": { body: timeline },
      "GET /api/v1/tasks?lead_id=lead-1": { body: { items: [], total: 0 } },
      "GET /api/v1/leads/lead-1/score": { body: explainBody },
    });
    render(<LeadDetailPage />);

    expect(await screen.findByRole("heading", { name: "Ravi" })).toBeTruthy();
    expect(screen.getByText("Lead created")).toBeTruthy();
    expect(screen.getByText("78.2")).toBeTruthy();
  });

  it("shows each factor's contribution and whether it helps or hurts", async () => {
    mockFetch({
      "GET /api/v1/leads/lead-1": { body: lead },
      "GET /api/v1/leads/lead-1/activities": { body: timeline },
      "GET /api/v1/tasks?lead_id=lead-1": { body: { items: [], total: 0 } },
      "GET /api/v1/leads/lead-1/score": { body: explainBody },
    });
    render(<LeadDetailPage />);
    await screen.findByRole("heading", { name: "Ravi" });
    expect(screen.getByText("31.8 pts")).toBeTruthy();
    expect(screen.getByText("46.4 pts")).toBeTruthy();
    expect(screen.getAllByText("missing").length).toBe(3);
    expect(screen.getByText("helps")).toBeTruthy();
  });

  it("changes the stage through the stage selector", async () => {
    const fetchMock = mockFetch({
      "GET /api/v1/leads/lead-1": { body: lead },
      "GET /api/v1/leads/lead-1/activities": { body: timeline },
      "GET /api/v1/tasks?lead_id=lead-1": { body: { items: [], total: 0 } },
      "GET /api/v1/leads/lead-1/score": { body: explainBody },
      "PATCH /api/v1/leads/lead-1": { body: { ...lead, stage: "won" } },
    });
    render(<LeadDetailPage />);
    await screen.findByRole("heading", { name: "Ravi" });

    fireEvent.change(screen.getByLabelText("Stage"), { target: { value: "won" } });

    await waitFor(() => {
      const patch = fetchMock.mock.calls.find(([, init]) => init?.method === "PATCH");
      expect(JSON.parse(String(patch?.[1]?.body))).toEqual({ stage: "won" });
    });
  });

  it("saves a note to the timeline", async () => {
    const fetchMock = mockFetch({
      "GET /api/v1/leads/lead-1": { body: lead },
      "GET /api/v1/leads/lead-1/activities": { body: timeline },
      "GET /api/v1/tasks?lead_id=lead-1": { body: { items: [], total: 0 } },
      "GET /api/v1/leads/lead-1/score": { body: explainBody },
      "POST /api/v1/leads/lead-1/activities": { status: 201, body: { id: "a2", type: "note", body: "Called them" } },
    });
    render(<LeadDetailPage />);
    await screen.findByRole("heading", { name: "Ravi" });

    fireEvent.change(screen.getByPlaceholderText("What happened on the call?"), { target: { value: "Called them" } });
    fireEvent.click(screen.getByRole("button", { name: "Save note" }));

    await waitFor(() => {
      const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
      expect(JSON.parse(String(post?.[1]?.body))).toEqual({ body: "Called them" });
    });
  });
});

describe("lead edit form", () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.replace.mockReset();
    saveSession({ token: "tok", orgId: "org-1", email: "a@b.c", name: "Asha" });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("saves edited scores with a PATCH and clears unset ones", async () => {
    const fetchMock = mockFetch({
      "GET /api/v1/leads/lead-1": { body: lead },
      "GET /api/v1/leads/lead-1/activities": { body: timeline },
      "GET /api/v1/tasks?lead_id=lead-1": { body: { items: [], total: 0 } },
      "GET /api/v1/leads/lead-1/score": { body: explainBody },
      "PATCH /api/v1/leads/lead-1": { body: { ...lead, purchase_intent: 40 } },
    });
    render(<LeadDetailPage />);
    await screen.findByRole("heading", { name: "Ravi" });

    fireEvent.change(screen.getByLabelText("Purchase intent (0–100)"), { target: { value: "40" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      const patch = fetchMock.mock.calls.find(([, init]) => init?.method === "PATCH");
      const body = JSON.parse(String(patch?.[1]?.body));
      expect(body.purchase_intent).toBe(40);
      expect(body.budget_suitability).toBeNull();
    });
  });
});
