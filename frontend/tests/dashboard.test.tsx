import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DashboardPage from "@/app/dashboard/page";
import { saveSession } from "@/lib/api";
import { STAGES } from "@/lib/types";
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

const pipeline = {
  total: 1,
  stages: STAGES.map((stage) => ({
    stage,
    count: stage === "new" ? 1 : 0,
    leads: stage === "new"
      ? [{ id: "lead-1", name: "Ravi", company: "Initech", score: 78.2, classification: "hot", updated_at: "2026-01-01T00:00:00Z" }]
      : [],
  })),
};

const reminders = {
  window_hours: 24,
  overdue: [{ id: "t1", title: "Call back", due_at: "2020-01-01T00:00:00Z", lead_id: null, assignee_id: null, completed_at: null, status: "overdue" }],
  due_soon: [],
};

describe("dashboard", () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.replace.mockReset();
    saveSession({ token: "tok", orgId: "org-1", email: "a@b.c", name: "Asha" });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("renders stage columns, lead cards and overdue reminders", async () => {
    mockFetch({
      "GET /api/v1/pipeline": { body: pipeline },
      "GET /api/v1/tasks/reminders": { body: reminders },
    });
    render(<DashboardPage />);

    expect(await screen.findByText("Ravi")).toBeTruthy();
    expect(screen.getByText("Initech")).toBeTruthy();
    expect(screen.getByText("Won")).toBeTruthy();
    expect(await screen.findByText(/Overdue: Call back/)).toBeTruthy();
  });

  it("makes every workspace module reachable from the post-signup dashboard", async () => {
    mockFetch({
      "GET /api/v1/pipeline": { body: pipeline },
      "GET /api/v1/tasks/reminders": { body: reminders },
    });
    render(<DashboardPage />);
    await screen.findByText("Ravi");
    for (const [label, path] of [
      ["Analytics", "/analytics"], ["Outreach", "/outreach"], ["Content", "/content"],
      ["Planner", "/planner"], ["Campaigns", "/campaigns"], ["Copilot", "/copilot"], ["Team", "/team"],
    ]) {
      expect(screen.getByRole("link", { name: label, exact: true }).getAttribute("href")).toBe(path);
    }
    expect(screen.getByRole("link", { name: "Pipeline", exact: true }).getAttribute("aria-current")).toBe("page");
  });

  it("moves a lead to another stage when its card is dropped on a column", async () => {
    const fetchMock = mockFetch({
      "GET /api/v1/pipeline": { body: pipeline },
      "GET /api/v1/tasks/reminders": { body: reminders },
      "PATCH /api/v1/leads/lead-1": { body: { id: "lead-1", stage: "won" } },
    });
    render(<DashboardPage />);
    await screen.findByText("Ravi");

    const wonColumn = screen.getByText("Won").closest(".column") as HTMLElement;
    fireEvent.drop(wonColumn, { dataTransfer: { getData: () => "lead-1" } } as never);

    await waitFor(() => {
      const patch = fetchMock.mock.calls.find(([, init]) => init?.method === "PATCH");
      expect(patch).toBeTruthy();
      expect(JSON.parse(String(patch?.[1]?.body))).toEqual({ stage: "won" });
    });
  });

  it("sends the organization header on data requests", async () => {
    const fetchMock = mockFetch({
      "GET /api/v1/pipeline": { body: pipeline },
      "GET /api/v1/tasks/reminders": { body: reminders },
    });
    render(<DashboardPage />);
    await screen.findByText("Ravi");

    const headers = new Headers(fetchMock.mock.calls[0][1]?.headers);
    expect(headers.get("X-Organization-Id")).toBe("org-1");
  });

  it("redirects to login when there is no session", () => {
    localStorage.clear();
    mockFetch({});
    render(<DashboardPage />);
    expect(mocks.replace).toHaveBeenCalledWith("/login");
  });
});
