import { vi } from "vitest";

export type Route = { status?: number; body?: unknown };
export type RouteMap = Record<string, Route | ((init: RequestInit) => Route)>;

/**
 * Routes fetch calls by "METHOD /path?query". Unmocked requests throw so tests
 * fail loudly instead of silently passing.
 */
export function mockFetch(routes: RouteMap) {
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const parsed = new URL(url);
    const key = `${(init?.method ?? "GET").toUpperCase()} ${parsed.pathname}${parsed.search}`;
    const entry = routes[key];
    if (!entry) throw new Error(`Unmocked request: ${key}`);
    const route = typeof entry === "function" ? entry(init ?? {}) : entry;
    const status = route.status ?? 200;
    return new Response(status === 204 ? null : JSON.stringify(route.body ?? {}), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}
