import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TeamPage from "@/app/team/page";
import { saveSession } from "@/lib/api";
import { mockFetch } from "./fetchMock";

const mocks = vi.hoisted(() => {
  const replace = vi.fn();
  return { replace, router: { replace, push: vi.fn() } };
});
vi.mock("next/navigation", () => ({ useRouter: () => mocks.router, useParams: () => ({}) }));

const members = (myRole: string) => ({
  items: [
    { membership_id: "m-owner", user_id: "u1", name: "Olive Owner", email: "owner@x.com", role: "owner" },
    { membership_id: "m-me", user_id: "u2", name: "Me", email: "me@x.com", role: myRole },
    { membership_id: "m-rep", user_id: "u3", name: "Rita Rep", email: "rep@x.com", role: "sales_rep" },
  ],
});

describe("team page", () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.replace.mockReset();
    vi.stubGlobal("confirm", vi.fn(() => true));
    saveSession({ token: "tok", orgId: "org-1", email: "me@x.com", name: "Me" });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("shows invite controls and pending invitations to admins", async () => {
    mockFetch({
      "GET /api/v1/members": { body: members("admin") },
      "GET /api/v1/invitations": { body: [{ id: "i1", email: "new@x.com", role: "analyst", expires_at: "2030-01-01T00:00:00Z" }] },
    });
    render(<TeamPage />);

    expect(await screen.findByRole("button", { name: "Send invitation" })).toBeTruthy();
    expect(await screen.findByText(/new@x\.com/)).toBeTruthy();
    // Admins cannot touch the owner row.
    const ownerRemove = screen.getAllByRole("button", { name: "Remove" })[0] as HTMLButtonElement;
    expect(ownerRemove.disabled).toBe(true);
  });

  it("creates an invitation and shows the one-time link", async () => {
    const token = "tok-for-invite-0123456789abcdef";
    const fetchMock = mockFetch({
      "GET /api/v1/members": { body: members("admin") },
      "GET /api/v1/invitations": { body: [] },
      "POST /api/v1/invitations": {
        status: 201,
        body: { id: "i2", email: "fresh@x.com", role: "sales_rep", expires_at: "2030-01-01T00:00:00Z", token },
      },
    });
    render(<TeamPage />);
    await screen.findByRole("button", { name: "Send invitation" });

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "fresh@x.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send invitation" }));

    expect(await screen.findByText(new RegExp(`invite\\?token=${token}`))).toBeTruthy();
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ email: "fresh@x.com", role: "sales_rep" });
  });

  it("hides management controls from sales reps", async () => {
    const fetchMock = mockFetch({
      "GET /api/v1/members": { body: members("sales_rep") },
    });
    render(<TeamPage />);

    expect(await screen.findByText("Rita Rep")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Send invitation" })).toBeNull();
    const invitationCalls = fetchMock.mock.calls.filter(([url]) => String(url).includes("/api/v1/invitations"));
    expect(invitationCalls.length).toBe(0);
  });
});
