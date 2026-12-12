import type { Tokens } from "./types";

const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") || "/api";
const REFRESH_KEY = "presensync.refresh";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// The access token lives in memory only. The refresh token is kept in
// localStorage so a reload keeps you signed in; it rotates on every use.
let accessToken: string | null = null;
let refreshing: Promise<boolean> | null = null;
let onSignedOut: (() => void) | null = null;

export const tokens = {
  set(t: Tokens) {
    accessToken = t.access_token;
    localStorage.setItem(REFRESH_KEY, t.refresh_token);
  },
  clear() {
    accessToken = null;
    localStorage.removeItem(REFRESH_KEY);
  },
  refreshToken: () => localStorage.getItem(REFRESH_KEY),
  hasSession: () => accessToken !== null || localStorage.getItem(REFRESH_KEY) !== null,
  onSignedOut(fn: () => void) {
    onSignedOut = fn;
  },
};

async function readError(res: Response): Promise<string> {
  try {
    const body = await res.json();
    if (typeof body.detail === "string") return body.detail;
    if (Array.isArray(body.detail) && body.detail[0]?.msg) {
      // Pydantic validation error: "Value error, latitude and..." -> readable sentence
      return String(body.detail[0].msg).replace(/^Value error, /, "");
    }
  } catch {
    /* not JSON */
  }
  if (res.status === 429) return "Too many attempts. Try again shortly.";
  return res.status >= 500 ? "The server had a problem. Try again." : `Request failed (${res.status})`;
}

async function refresh(): Promise<boolean> {
  const rt = tokens.refreshToken();
  if (!rt) return false;
  // Several requests can hit a 401 at once; they share one refresh call.
  refreshing ??= (async () => {
    try {
      const res = await fetch(`${BASE}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: rt }),
      });
      if (!res.ok) {
        tokens.clear();
        return false;
      }
      tokens.set(await res.json());
      return true;
    } catch {
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

type Method = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

async function request<T>(method: Method, path: string, body?: unknown, retry = true): Promise<T> {
  if (!accessToken && retry && tokens.refreshToken() && !path.startsWith("/auth/")) {
    await refresh();
  }
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your connection.");
  }

  if (res.status === 401 && retry && !path.startsWith("/auth/")) {
    if (await refresh()) return request<T>(method, path, body, false);
    tokens.clear();
    onSignedOut?.();
  }
  if (!res.ok) throw new ApiError(res.status, await readError(res));
  if (res.status === 204) return undefined as T;
  const type = res.headers.get("content-type") ?? "";
  return (type.includes("application/json") ? res.json() : res.text()) as Promise<T>;
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body ?? {}),
  patch: <T>(path: string, body: unknown) => request<T>("PATCH", path, body),
  put: <T>(path: string, body?: unknown) => request<T>("PUT", path, body),
  del: <T = void>(path: string) => request<T>("DELETE", path),
};

/** Download a file from an authenticated endpoint. */
export async function download(path: string, filename: string) {
  const text = await request<string>("GET", path);
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
}
