/**
 * Backend Gateway & WebSocket URL configuration for both Browser PWA and Native Android APK.
 */

const STORAGE_KEY = "heritagepulse_backend_url";

export function isNativeRuntime() {
  if (typeof window === "undefined") return false;
  return Boolean(window.Capacitor?.isNativePlatform?.());
}

export function normalizeBaseUrl(rawUrl = "") {
  const trimmed = String(rawUrl || "").trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  if (!/^https?:\/\//i.test(trimmed)) {
    return `http://${trimmed}`;
  }
  return trimmed;
}

export function getBackendBaseUrl() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return normalizeBaseUrl(saved);
  } catch {
    // ignore storage errors
  }
  // In browser dev/prod web mode, relative paths use same-origin / webpack proxy
  // In native Capacitor Android APK, user configures LAN/hosted backend URL (e.g. http://192.168.1.100:4000)
  return isNativeRuntime() ? "http://10.0.2.2:4000" : "";
}

export function setBackendBaseUrl(rawUrl) {
  const normalized = normalizeBaseUrl(rawUrl);
  try {
    if (normalized) {
      localStorage.setItem(STORAGE_KEY, normalized);
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // ignore
  }
  return normalized;
}

export function hasConfiguredBackendUrl() {
  if (!isNativeRuntime()) return true;
  try {
    return Boolean(localStorage.getItem(STORAGE_KEY));
  } catch {
    return false;
  }
}

export function apiUrl(path) {
  const base = getBackendBaseUrl();
  if (!base) return path;
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

export function wsUrl(path = "/ws") {
  const base = getBackendBaseUrl();
  if (!base) {
    const proto = window.location.protocol === "https:" ? "wss" : "ws";
    return `${proto}://${window.location.host}${path}`;
  }
  const url = new URL(base);
  const wsProto = url.protocol === "https:" ? "wss:" : "ws:";
  return `${wsProto}//${url.host}${path}`;
}

export async function apiFetch(path, options = {}) {
  const res = await fetch(apiUrl(path), options);
  return res;
}
