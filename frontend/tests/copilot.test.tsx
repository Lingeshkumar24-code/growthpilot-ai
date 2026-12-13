import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CopilotPage from "@/app/copilot/page";
import { saveSession } from "@/lib/api";
import { mockFetch } from "./fetchMock";

const mocks = vi.hoisted(() => {
  const replace = vi.fn();
  return { replace, router: { replace, push: vi.fn() } };
});
vi.mock("next/navigation", () => ({ useRouter: () => mocks.router, usePathname: () => "/copilot", useParams: () => ({}) }));

describe("growth copilot page", () => {
  beforeEach(() => {
    localStorage.clear();
    saveSession({ token: "tok", orgId: "org-1", email: "a@b.c", name: "Asha" });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("sends the question to the supervisor and shows the specialist, trace and queued approvals", async () => {
    const fetchMock = mockFetch({
      "POST /api/v1/agents/run": {
        body: {
          intent: "follow_up", classifier: "deterministic", status: "done",
          result: { lead: "Ravi Kumar", draft_id: "d1", status: "draft", sent: false },
          approvals_queued: [{ type: "follow_up", id: "d1", next: "A different team member must approve it." }],
          trace: [
            { node: "supervisor", status: "routed", at: "t", intent: "follow_up" },
            { node: "follow_up", status: "done", at: "t" },
          ],
        },
      },
    });
    render(<CopilotPage />);
    fireEvent.change(screen.getByLabelText("Ask the copilot"), { target: { value: "Draft a follow-up for Ravi Kumar" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));

    expect(await screen.findByText("Waiting for approval")).toBeTruthy();
    expect(screen.getByText(/A different team member must approve it/)).toBeTruthy();
    expect(screen.getByText("sent:")).toBeTruthy();
    expect(screen.getByText("supervisor")).toBeTruthy();
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ message: "Draft a follow-up for Ravi Kumar" });
  });

  it("shows the server's error instead of a blank panel", async () => {
    mockFetch({ "POST /api/v1/agents/run": { status: 422, body: { detail: "message too long" } } });
    render(<CopilotPage />);
    fireEvent.change(screen.getByLabelText("Ask the copilot"), { target: { value: "hi" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    await waitFor(() => expect(screen.getByText("message too long")).toBeTruthy());
  });
});
