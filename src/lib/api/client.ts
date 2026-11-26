import { useAuthStore } from "@/stores/auth";
import { ApiError } from "./errors";
import type { Page, PageMeta, TokenResponse } from "./types";

// Same-origin: vite proxies /api/* to the backend (see vite.config.ts).
const API_BASE = "/api/v1";

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  headers?: Record<string, string>;
  /** send the access token and refresh once on 401 (default true) */
  auth?: boolean;
  /** return the whole `{ status, data, meta }` envelope instead of `data` */
  envelope?: boolean;
  signal?: AbortSignal;
};

async function parse(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}

/** account routes keep their path; every other route is reached through /workspaces/<ref>/... */
const ACCOUNT_API = /^\/(auth|workspaces|team|platform)(\/|\?|$)/;

function send(path: string, opts: RequestOptions, token: string | null): Promise<Response> {
  const headers = new Headers(opts.headers);
  if (opts.body !== undefined) headers.set("Content-Type", "application/json");
  let url = path;
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
    const organization = useAuthStore.getState().organization;
    if (organization) {
      if (!ACCOUNT_API.test(path)) url = `/workspaces/${organization.ref}${path}`;
      // account routes that also answer for a workspace (/auth/me) take it as a header
      else if (!headers.has("X-Organization-Id")) headers.set("X-Organization-Id", organization.ref);
    }
  }
  return fetch(`${API_BASE}${url}`, {
    method: opts.method ?? "GET",
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    credentials: "same-origin",
    signal: opts.signal,
  });
}

// ---- refresh -----------------------------------------------------------------
// The backend rotates the refresh token on every use and revokes the session if an
// old one is sent again (REFRESH_TOKEN_REUSED): one refresh at a time in this tab
// (shared promise) and across tabs (Web Locks).
let refreshing: Promise<TokenResponse | null> | null = null;

async function doRefresh(): Promise<TokenResponse | null> {
  const res = await fetch(`${API_BASE}/auth/refresh`, { method: "POST", credentials: "same-origin" });
  const body = await parse(res);
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      useAuthStore.getState().clear();
      return null;
    }
    throw new ApiError(res.status, body);
  }
  const data = (body as { data: TokenResponse }).data;
  useAuthStore.getState().setSession(data.access_token, data.organizations);
  return data;
}

/** a new access token from the refresh cookie; null when signed out */
export function refreshSession(): Promise<TokenResponse | null> {
  if (!refreshing) {
    const locked = async (): Promise<TokenResponse | null> =>
      "locks" in navigator ? await navigator.locks.request("klung-auth-refresh", doRefresh) : doRefresh();
    refreshing = locked().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

// ---- requests ----------------------------------------------------------------

/** call the API and return `data` of the envelope; throws ApiError */
export async function api<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const useAuth = opts.auth !== false;
  const token = useAuth ? useAuthStore.getState().accessToken : null;
  let res = await send(path, opts, token);
  if (res.status === 401 && useAuth && token) {
    const refreshed = await refreshSession();
    if (refreshed) res = await send(path, opts, refreshed.access_token);
  }
  const body = await parse(res);
  if (!res.ok) {
    const err = new ApiError(res.status, body);
    if (err.code === "NO_ORGANIZATION" || err.code === "USER_NOT_REGISTERED" || err.code === "TENANT_UNAVAILABLE") {
      useAuthStore.getState().dropOrganization();
    }
    throw err;
  }
  return (opts.envelope ? body : (body as { data: T }).data) as T;
}

/** GET a paged list: `?filters=<json>&page=&limit=` → `{ data, meta }` */
export async function fetchPage<T>(path: string, filters: Record<string, unknown>, page = 1, limit = 20): Promise<Page<T>> {
  const clean = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== undefined && v !== ""));
  const qs = new URLSearchParams({ page: String(page), limit: String(limit), filters: JSON.stringify(clean) });
  const body = await api<{ data: T[]; meta: PageMeta }>(`${path}?${qs}`, { envelope: true });
  return { items: body.data, meta: body.meta };
}
