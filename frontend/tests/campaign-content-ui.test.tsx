import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CampaignsPage from "@/app/campaigns/page";
import PlannerPage from "@/app/planner/page";
import { saveSession } from "@/lib/api";
import { mockFetch } from "./fetchMock";

const mocks = vi.hoisted(() => {
  const replace = vi.fn();
  return { replace, router: { replace, push: vi.fn() } };
});
vi.mock("next/navigation", () => ({ useRouter: () => mocks.router, usePathname: () => "/", useParams: () => ({}) }));

describe("campaign strategy and planner calendar", () => {
  beforeEach(() => {
    localStorage.clear();
    saveSession({ token: "tok", orgId: "org-1", email: "a@b.c", name: "Asha" });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("shows the campaign strategy and its template note", async () => {
    mockFetch({
      "GET /api/v1/campaigns": {
        body: {
          total: 1, limit: 20, offset: 0,
          items: [{
            id: "c1", name: "Spring push", objective: null, budget_cents: 250000, currency: "USD", duration_days: 30,
            allocation: [{ name: "Email", weight: 100, amount_cents: 250000 }], status: "draft",
            strategy: {
              source: "template", note: "Template strategy. Replace the placeholders.", goal: "Book demos",
              value_proposition: "[State the benefit]", personas: [{ name: "Primary audience", description: "cafes" }],
              funnel: [{ stage: "Awareness", channels: ["Email"] }], email_sequence: [{ day: 0, purpose: "Introduce" }],
              kpis: ["Leads created"], ab_tests: ["Compare subject lines"],
            },
          }],
        },
      },
    });
    render(<CampaignsPage />);
    expect(await screen.findByText("Strategy (template)")).toBeTruthy();
    expect(screen.getByText(/Template strategy. Replace the placeholders./)).toBeTruthy();
    expect(screen.getByText(/Book demos/)).toBeTruthy();
    expect(screen.getByText(/Day 0: Introduce/)).toBeTruthy();
  });

  it("places scheduled posts on the month calendar", async () => {
    const scheduled = new Date();
    scheduled.setHours(12, 0, 0, 0);
    mockFetch({
      "GET /api/v1/social/calendar": {
        body: { items: [{ id: "p1", platform: "linkedin", body: "Calendar post", status: "scheduled", scheduled_for: scheduled.toISOString() }] },
      },
    });
    const { container } = render(<PlannerPage />);
    expect(await screen.findByRole("region", { name: "Content calendar" })).toBeTruthy();
    const today = container.querySelector(`[data-date="${[scheduled.getFullYear(), String(scheduled.getMonth() + 1).padStart(2, "0"), String(scheduled.getDate()).padStart(2, "0")].join("-")}"]`);
    expect(today?.textContent).toContain("linkedin: Calendar post");
  });
});
