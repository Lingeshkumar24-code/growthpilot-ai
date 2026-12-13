import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, ApiError, loadSession, saveSession } from "@/lib/api";
import { mockFetch } from "./fetchMock";

describe("api client", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it("sends the bearer token and organization header when a session exists", async () => {
    saveSession({ token: "tok", orgId: "org-1", email: "a@b.c", name: "A" });
    const fetchMock = mockFetch({ "GET /api/v1/pipeline": { body: { total: 0, stages: [] } } });

    await api("/api/v1/pipeline", { org: true });

    const headers = new Headers(fetchMock.mock.calls[0][1]?.headers);
    expect(headers.get("Authorization")).toBe("Bearer tok");
    expect(headers.get("X-Organization-Id")).toBe("org-1");
  });

  it("omits auth when auth is disabled", async () => {
    saveSession({ token: "tok", orgId: "org-1", email: "a@b.c", name: "A" });
    const fetchMock = mockFetch({ "POST /api/v1/auth/login": { body: { access_token: "x" } } });

    await api("/api/v1/auth/login", { method: "POST", body: "{}", auth: false });

    const headers = new Headers(fetchMock.mock.calls[0][1]?.headers);
    expect(headers.get("Authorization")).toBeNull();
  });

  it("turns validation error lists into readable messages", async () => {
    mockFetch({
      "POST /api/v1/leads": {
        status: 422,
        body: { detail: [{ msg: "Input should be a valid number" }, { msg: "name is required" }] },
      },
    });

    let caught: unknown;
    try {
      await api("/api/v1/leads", { method: "POST", body: "{}", auth: false });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).message).toBe("Input should be a valid number; name is required");
  });

  it("clears the stored session when the server returns 401", async () => {
    saveSession({ token: "expired", orgId: "org-1", email: "a@b.c", name: "A" });
    mockFetch({ "GET /api/v1/pipeline": { status: 401, body: { detail: "Not authenticated" } } });

    await expect(api("/api/v1/pipeline", { org: true })).rejects.toBeInstanceOf(ApiError);
    expect(loadSession()).toBeNull();
  });

  it("returns undefined for 204 responses", async () => {
    mockFetch({ "DELETE /api/v1/tasks/t1": { status: 204 } });
    await expect(api("/api/v1/tasks/t1", { method: "DELETE", auth: false })).resolves.toBeUndefined();
  });
});
