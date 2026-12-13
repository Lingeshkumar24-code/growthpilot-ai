import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import InvitePage from "@/app/invite/page";
import { loadSession, saveSession } from "@/lib/api";
import { mockFetch } from "./fetchMock";

const TOKEN = "inv-token-0123456789-abcdef";

describe("invite acceptance page", () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.pushState({}, "", `/invite?token=${TOKEN}`);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.history.pushState({}, "", "/");
  });

  it("asks signed-out visitors to sign in first", async () => {
    mockFetch({});
    render(<InvitePage />);
    expect(await screen.findByText("Sign in")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Accept invitation" })).toBeNull();
  });

  it("accepts the invitation and switches the session to the new organization", async () => {
    saveSession({ token: "tok", orgId: "org-old", email: "new@x.com", name: "New" });
    const fetchMock = mockFetch({
      "POST /api/v1/invitations/accept": { body: { organization_id: "org-new", role: "analyst" } },
    });
    render(<InvitePage />);

    fireEvent.click(await screen.findByRole("button", { name: "Accept invitation" }));

    expect(await screen.findByText(/joined the organization as Analyst/)).toBeTruthy();
    expect(loadSession()?.orgId).toBe("org-new");
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ token: TOKEN });
  });

  it("shows the server's reason when the invitation is rejected", async () => {
    saveSession({ token: "tok", orgId: "org-old", email: "wrong@x.com", name: "Wrong" });
    mockFetch({
      "POST /api/v1/invitations/accept": {
        status: 403,
        body: { detail: "This invitation was sent to a different email address" },
      },
    });
    render(<InvitePage />);

    fireEvent.click(await screen.findByRole("button", { name: "Accept invitation" }));
    expect(await screen.findByText("This invitation was sent to a different email address")).toBeTruthy();
    expect(loadSession()?.orgId).toBe("org-old");
  });
});
