import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LoginPage from "@/app/login/page";
import { loadSession } from "@/lib/api";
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

describe("login page", () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.replace.mockReset();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("signs in, stores the session with the first organization, and goes to the dashboard", async () => {
    mockFetch({
      "POST /api/v1/auth/login": { body: { access_token: "tok-123" } },
      "GET /api/v1/auth/me": { body: { email: "a@b.c", name: "Asha" } },
      "GET /api/v1/organizations": { body: [{ id: "org-9", name: "Acme", role: "owner" }] },
    });
    render(<LoginPage />);

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "a@b.c" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "correct-horse" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/dashboard"));
    expect(loadSession()).toEqual({ token: "tok-123", orgId: "org-9", email: "a@b.c", name: "Asha" });
  });

  it("shows the server's message when credentials are wrong", async () => {
    mockFetch({ "POST /api/v1/auth/login": { status: 401, body: { detail: "Invalid email or password" } } });
    render(<LoginPage />);

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "a@b.c" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "wrong-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Invalid email or password")).toBeTruthy();
    expect(mocks.replace).not.toHaveBeenCalled();
    expect(loadSession()).toBeNull();
  });
});
