/**
 * Zone Monitor / Wi-Fi Router Relay Authentication Helper (hp-api/1.0)
 * Supports optional shared key (X-HP-Node-Key) and HMAC-SHA256 request signing
 * (X-HP-Signature + X-HP-Timestamp) when NODE_SHARED_SECRET is configured.
 */

import crypto from "node:crypto";

const MAX_CLOCK_SKEW_MS = 5 * 60_000;

export function signHardwarePacket(nodeId, zoneId, timestampMs, secret) {
  const payload = `${timestampMs}:${nodeId}:${zoneId}`;
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

function safeEqualText(a, b) {
  const bufA = Buffer.from(String(a), "utf8");
  const bufB = Buffer.from(String(b), "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyHardwareAuth(req, { nodeId = "", zoneId = "" } = {}, secret = process.env.NODE_SHARED_SECRET || "") {
  const providedKey = req.get("x-hp-node-key");
  const providedSig = req.get("x-hp-signature");
  const providedTs = req.get("x-hp-timestamp");

  if (!secret) {
    return { authenticated: true, mode: "open_dev" };
  }

  if (providedKey) {
    if (safeEqualText(providedKey, secret)) {
      return { authenticated: true, mode: "node_key" };
    }
    return { authenticated: false, reason: "Invalid X-HP-Node-Key" };
  }

  if (providedSig && providedTs) {
    const tsNum = Number(providedTs);
    if (!Number.isFinite(tsNum) || Math.abs(Date.now() - tsNum) > MAX_CLOCK_SKEW_MS) {
      return { authenticated: false, reason: "Stale or invalid X-HP-Timestamp" };
    }
    const expected = signHardwarePacket(nodeId, zoneId, providedTs, secret);
    if (safeEqualText(providedSig.toLowerCase(), expected.toLowerCase())) {
      return { authenticated: true, mode: "hmac_sha256" };
    }
    return { authenticated: false, reason: "Invalid X-HP-Signature" };
  }

  return {
    authenticated: false,
    reason: "Missing hardware authentication headers (X-HP-Node-Key or X-HP-Signature)",
  };
}
