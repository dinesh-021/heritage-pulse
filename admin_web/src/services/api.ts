const DEFAULT_EDGE_URL = "https://heritagepulse-api.heritagepulse-ad08.workers.dev";
const STORAGE_API_KEY = "hp_cc_api_url";
const STORAGE_AUTH_KEY = "hp_cc_session";
const STORAGE_STEPUP_KEY = "hp_cc_stepup";

export interface StoredSession {
  accessToken: string;
  refreshToken: string;
  user: any;
}

export function getApiBaseUrl(): string {
  const envUrl = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_HP_API_URL;
  return localStorage.getItem(STORAGE_API_KEY) || envUrl || DEFAULT_EDGE_URL;
}

export function setApiBaseUrl(url: string) {
  localStorage.setItem(STORAGE_API_KEY, url.replace(/\/+$/, ""));
}

export function getWsUrl(): string {
  const base = getApiBaseUrl();
  if (base.startsWith("https://")) return base.replace("https://", "wss://") + "/ws";
  return base.replace("http://", "ws://") + "/ws";
}

export function loadSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_AUTH_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSession(session: StoredSession | null) {
  if (!session) {
    localStorage.removeItem(STORAGE_AUTH_KEY);
    localStorage.removeItem(STORAGE_STEPUP_KEY);
    return;
  }
  localStorage.setItem(STORAGE_AUTH_KEY, JSON.stringify(session));
}

export function getStepUpToken(): string | null {
  return localStorage.getItem(STORAGE_STEPUP_KEY);
}

export function setStepUpToken(tok: string | null) {
  if (!tok) localStorage.removeItem(STORAGE_STEPUP_KEY);
  else localStorage.setItem(STORAGE_STEPUP_KEY, tok);
}

export async function apiRequest<T = any>(
  method: string,
  path: string,
  opts: { body?: unknown; auth?: boolean; stepUp?: boolean } = {}
): Promise<T> {
  const base = getApiBaseUrl();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const sess = loadSession();
  if (opts.auth !== false && sess?.accessToken) {
    headers["Authorization"] = `Bearer ${sess.accessToken}`;
  }
  if (opts.stepUp) {
    const stepTok = getStepUpToken();
    if (stepTok) headers["X-HP-Admin-StepUp"] = stepTok;
  }
  const res = await fetch(`${base}${path}`, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let parsed: any = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { raw: text };
  }
  if (!res.ok) {
    const msg = parsed?.error?.message || parsed?.message || `HTTP ${res.status}`;
    const err = new Error(msg) as Error & { status?: number; code?: string };
    err.status = res.status;
    err.code = parsed?.error?.code;
    throw err;
  }
  return parsed as T;
}

export async function apiFetchCsv(path: string): Promise<string> {
  const base = getApiBaseUrl();
  const sess = loadSession();
  const res = await fetch(`${base}${path}`, {
    headers: sess?.accessToken ? { Authorization: `Bearer ${sess.accessToken}` } : {},
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}
