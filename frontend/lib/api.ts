export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export type Session = {
  token: string;
  orgId: string;
  email: string;
  name: string;
};

// The bearer token lives in localStorage for this MVP. Moving it to an httpOnly
// cookie set by the API is the planned hardening step.
const SESSION_KEY = "growthpilot.session";
const LIVE_ACCESS_KEY = "growthpilot.liveAccess";

let sessionWithoutStorage: Session | null = null;
let codeWithoutStorage = "";

export function setLiveAccessCode(value: string): void {
  codeWithoutStorage = "";
  try {
    if (value) window.sessionStorage.setItem(LIVE_ACCESS_KEY, value);
    else window.sessionStorage.removeItem(LIVE_ACCESS_KEY);
  } catch {
    codeWithoutStorage = value;
  }
}

function loadLiveAccessCode(): string {
  try {
    return window.sessionStorage.getItem(LIVE_ACCESS_KEY) || codeWithoutStorage;
  } catch {
    return codeWithoutStorage;
  }
}

export function saveSession(session: Session): void {
  sessionWithoutStorage = null;
  try {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    sessionWithoutStorage = session;
  }
}

export function loadSession(): Session | null {
  if (typeof window === "undefined") return null;
  if (sessionWithoutStorage) return sessionWithoutStorage;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as Partial<Session> | null;
    if (saved && typeof saved.token === "string" && saved.token &&
        typeof saved.orgId === "string" && typeof saved.email === "string" && typeof saved.name === "string") {
      return saved as Session;
    }
  } catch {
    // A stale value or a browser with blocked storage should not crash the app.
  }
  try { window.localStorage.removeItem(SESSION_KEY); } catch {}
  return null;
}

export function clearSession(): void {
  sessionWithoutStorage = null;
  try { window.localStorage.removeItem(SESSION_KEY); } catch {}
  setLiveAccessCode("");
}

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type RequestOptions = RequestInit & {
  auth?: boolean;
  org?: boolean;
};

function errorMessage(data: unknown, status: number): string {
  if (data && typeof data === "object" && "detail" in data) {
    const detail = (data as { detail: unknown }).detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) {
      return detail
        .map((item) => (item && typeof item === "object" && "msg" in item ? String(item.msg) : "Invalid input"))
        .join("; ");
    }
  }
  return `Request failed (${status})`;
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const session = loadSession();
  if (options.auth !== false && session) {
    headers.set("Authorization", `Bearer ${session.token}`);
    const code = loadLiveAccessCode();
    if (options.org && code) headers.set("X-GrowthPilot-AI-Access", code);
  }
  if (options.org && session) {
    headers.set("X-Organization-Id", session.orgId);
  }

  const response = await fetch(`${API_URL}${path}`, { ...options, headers });
  if (response.status === 204) {
    return undefined as T;
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401) clearSession();
    throw new ApiError(response.status, errorMessage(data, response.status));
  }
  return data as T;
}

/** Store a freshly issued token, then resolve the user and their first organization. */
export async function startSession(token: string): Promise<void> {
  saveSession({ token, orgId: "", email: "", name: "" });
  const me = await api<{ email: string; name: string }>("/api/v1/auth/me");
  const orgs = await api<{ id: string; name: string; role: string }[]>("/api/v1/organizations");
  if (orgs.length === 0) {
    clearSession();
    throw new ApiError(400, "This account has no organization");
  }
  saveSession({ token, orgId: orgs[0].id, email: me.email, name: me.name });
}

export function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : "Something went wrong";
}

/** Download a file from an authenticated endpoint (a plain link cannot send the auth headers). */
export async function downloadFile(path: string, filename: string): Promise<void> {
  const session = loadSession();
  const response = await fetch(`${API_URL}${path}`, {
    headers: {
      Authorization: `Bearer ${session?.token ?? ""}`,
      "X-Organization-Id": session?.orgId ?? "",
    },
  });
  if (!response.ok) throw new ApiError(response.status, "Download failed");
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
