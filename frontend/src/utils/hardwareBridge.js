/**
 * HeritagePulse Pure-Software Device & Offline Wi-Fi Router Bridge
 * Combines:
 *  - Offline Local Wi-Fi Router LAN Relay (zero internet / zero ESP32 or BLE hardware)
 *  - Native Android Camera (@capacitor/camera) + browser file/camera prompt
 *  - Native Android GPS (@capacitor/geolocation) + browser geolocation fallback
 *  - Native Android Network status (@capacitor/network) + browser navigator.onLine
 */

import { Capacitor } from "@capacitor/core";
import { Camera, CameraResultType, CameraSource } from "@capacitor/camera";
import { Geolocation } from "@capacitor/geolocation";
import { Network } from "@capacitor/network";

export const DEFAULT_WIFI_ROUTER_URL = "http://192.168.1.100:4000";
export const COMMON_WIFI_ROUTER_URLS = [
  "http://192.168.1.100:4000",
  "http://192.168.0.100:4000",
  "http://192.168.43.1:4000",
  "http://192.168.1.1:4000",
  "http://localhost:4000",
];

export function normalizeWifiRouterUrl(raw) {
  let clean = String(raw || "").trim().replace(/\/+$/, "");
  if (!clean) return DEFAULT_WIFI_ROUTER_URL;
  if (!/^https?:\/\//i.test(clean)) clean = `http://${clean}`;
  return clean;
}

export function getHardwareCapabilities() {
  const isNative = Capacitor.isNativePlatform();
  const hasWifiRouterRelay = true;
  const hasCamera = isNative || (typeof navigator !== "undefined" && Boolean(navigator.mediaDevices));
  return { isNative, hasWifiRouterRelay, hasCamera };
}

/**
 * Queries native/browser network status.
 */
export async function getNetworkOnlineStatus() {
  try {
    const status = await Network.getStatus();
    return Boolean(status.connected);
  } catch {
    return typeof navigator !== "undefined" ? navigator.onLine : true;
  }
}

export async function subscribeNetworkChanges(onChange) {
  try {
    const handle = await Network.addListener("networkStatusChange", (status) => {
      onChange?.(Boolean(status.connected), status.connectionType);
    });
    return () => handle.remove();
  } catch {
    const onOnline = () => onChange?.(true, "unknown");
    const onOffline = () => onChange?.(false, "none");
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }
}

/**
 * Captures a monument photo via native Android Camera (or browser file/camera prompt).
 */
export async function captureMonumentPhoto() {
  const photo = await Camera.getPhoto({
    quality: 75,
    width: 1024,
    allowEditing: false,
    resultType: CameraResultType.DataUrl,
    source: CameraSource.Prompt,
  });
  return photo.dataUrl;
}

/**
 * Reads current GPS coordinates via native Android Geolocation or browser Geolocation.
 */
export async function getCurrentCoords() {
  try {
    const pos = await Geolocation.getCurrentPosition({
      enableHighAccuracy: true,
      timeout: 6000,
    });
    return {
      lat: Number(pos.coords.latitude.toFixed(5)),
      lng: Number(pos.coords.longitude.toFixed(5)),
      accuracyM: Math.round(pos.coords.accuracy || 0),
    };
  } catch {
    return null;
  }
}

/**
 * Probes local Wi-Fi router LAN endpoints running HeritagePulse Backend (no internet required).
 */
export async function probeWifiRouterGateway(preferredUrl) {
  const candidates = Array.from(
    new Set([normalizeWifiRouterUrl(preferredUrl), ...COMMON_WIFI_ROUTER_URLS])
  );
  for (const url of candidates) {
    try {
      const res = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(1800) });
      if (res.ok) {
        return {
          online: true,
          activeUrl: url,
          message: `Wi-Fi Router LAN connected at ${url} (no internet needed)`,
        };
      }
    } catch {
      // try next candidate
    }
  }
  return {
    online: false,
    activeUrl: null,
    message: "No local Wi-Fi router HeritagePulse server detected yet (SMS/112 & IndexedDB standby)",
  };
}

/**
 * Relays an offline SOS or damage report directly over local Wi-Fi router LAN.
 */
export async function relayViaWifiRouter({ path, body, preferredUrl }) {
  const candidates = Array.from(
    new Set([normalizeWifiRouterUrl(preferredUrl), ...COMMON_WIFI_ROUTER_URLS])
  );
  for (const url of candidates) {
    try {
      const res = await fetch(`${url}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(3000),
      });
      if (res.ok) {
        return { delivered: true, routerUrl: url, data: await res.json() };
      }
    } catch {
      // try next LAN gateway
    }
  }
  return { delivered: false, routerUrl: null, data: null };
}
