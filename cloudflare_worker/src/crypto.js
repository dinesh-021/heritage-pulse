/**
 * HeritagePulse Web Crypto Security Utilities for Cloudflare Workers
 * - PBKDF2-SHA256 salted password hashing
 * - Constant-time byte comparison via crypto.subtle.timingSafeEqual
 * - HS256 JWT, refresh tokens, Admin Step-Up tokens & HMAC QR signing
 */

const enc = new TextEncoder();

export function toHex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function fromHex(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

export function b64UrlEncode(input) {
  const bytes = typeof input === "string" ? enc.encode(input) : new Uint8Array(input);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function b64UrlDecodeString(b64u) {
  const b64 = b64u.replace(/-/g, "+").replace(/_/g, "/") + "==".slice(0, (4 - (b64u.length % 4)) % 4);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function safeEqualStr(a, b) {
  const ba = enc.encode(String(a || ""));
  const bb = enc.encode(String(b || ""));
  if (ba.byteLength !== bb.byteLength) return false;
  return crypto.subtle.timingSafeEqual(ba, bb);
}

export function getJwtSecret(env) {
  if (env.JWT_SECRET) return env.JWT_SECRET;
  if (env.ENVIRONMENT === "production") {
    throw new Error("JWT_SECRET must be configured in production");
  }
  return "heritagepulse-workers-dev-jwt-key-2026";
}

export function getHmacSecret(env) {
  if (env.HMAC_SECRET) return env.HMAC_SECRET;
  if (env.ENVIRONMENT === "production") {
    throw new Error("HMAC_SECRET must be configured in production");
  }
  return "heritage-pulse-dev-heritage-secret-2026";
}

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(String(text)));
  return toHex(digest);
}

export async function hmacSha256Hex(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return toHex(sig);
}

export async function hashPassword(password, saltHex = null) {
  const salt = saltHex || toHex(crypto.getRandomValues(new Uint8Array(16)));
  const keyMat = await crypto.subtle.importKey("raw", enc.encode(String(password)), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: enc.encode(salt), iterations: 100000, hash: "SHA-256" },
    keyMat,
    256
  );
  return { salt, hash: toHex(bits) };
}

export async function verifyPassword(password, salt, expectedHash) {
  if (!password || !salt || !expectedHash) return false;
  const { hash } = await hashPassword(password, salt);
  return safeEqualStr(hash, expectedHash);
}

export async function signJwt(payload, env, expiresInSec = 7200) {
  const header = b64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const nowSec = Math.floor(Date.now() / 1000);
  const body = b64UrlEncode(
    JSON.stringify({
      ...payload,
      iat: nowSec,
      exp: nowSec + expiresInSec,
      jti: crypto.randomUUID(),
    })
  );
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(getJwtSecret(env)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(`${header}.${body}`));
  return `${header}.${body}.${b64UrlEncode(sig)}`;
}

export async function verifyJwt(token, env) {
  if (!token || typeof token !== "string") return { valid: false, reason: "Missing token" };
  const parts = token.trim().split(".");
  if (parts.length !== 3) return { valid: false, reason: "Malformed JWT" };
  const [header, body, sig] = parts;

  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(getJwtSecret(env)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const expected = b64UrlEncode(await crypto.subtle.sign("HMAC", key, enc.encode(`${header}.${body}`)));
  if (!safeEqualStr(sig, expected)) {
    return { valid: false, reason: "Invalid token signature" };
  }
  try {
    const decoded = JSON.parse(b64UrlDecodeString(body));
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof decoded.exp === "number" && decoded.exp < nowSec) {
      return { valid: false, reason: "Token expired" };
    }
    return { valid: true, payload: decoded };
  } catch {
    return { valid: false, reason: "Corrupted token claims" };
  }
}

export function generateRandomHex(bytes = 32) {
  return toHex(crypto.getRandomValues(new Uint8Array(bytes)));
}

export function generateOtpCode() {
  const arr = crypto.getRandomValues(new Uint32Array(1));
  return String(100000 + (arr[0] % 900000));
}

export async function signTicketQr(ticketId, userId, monumentId, env) {
  const payload = `HP-TKT:${ticketId}:${userId}:${monumentId}`;
  const sig = (await hmacSha256Hex(getHmacSecret(env), payload)).slice(0, 16);
  return `${payload}:${sig}`;
}

export async function verifyTicketQr(qrToken, env) {
  if (!qrToken || typeof qrToken !== "string") return { valid: false, reason: "Missing ticket QR" };
  const parts = qrToken.trim().split(":");
  if (parts.length !== 5 || parts[0] !== "HP-TKT") {
    return { valid: false, reason: "Malformed ticket QR" };
  }
  const [, ticketId, userId, monumentId, providedSig] = parts;
  const expected = (await hmacSha256Hex(getHmacSecret(env), `HP-TKT:${ticketId}:${userId}:${monumentId}`)).slice(0, 16);
  if (!safeEqualStr(providedSig, expected)) {
    return { valid: false, reason: "Tampered ticket QR signature" };
  }
  return { valid: true, ticketId, userId, monumentId };
}

export async function signArtisanPayload(artisanId, batch = "GI-2026", env) {
  const payload = `HP-GI:${artisanId}:${batch}`;
  const sig = (await hmacSha256Hex(getHmacSecret(env), payload)).slice(0, 16);
  return `${payload}:${sig}`;
}

export async function verifyArtisanToken(rawToken, artisans, env) {
  if (!rawToken || typeof rawToken !== "string") {
    return { valid: false, reason: "Missing provenance QR payload" };
  }
  const cleaned = rawToken.trim().replace("heritagepulse://artisan/", "");
  const parts = cleaned.split(":");
  if (parts.length !== 4 || parts[0] !== "HP-GI") {
    return { valid: false, reason: "Invalid certificate prefix" };
  }
  const [, artisanId, batch, providedSig] = parts;
  const expected = (await hmacSha256Hex(getHmacSecret(env), `HP-GI:${artisanId}:${batch}`)).slice(0, 16);
  if (!safeEqualStr(providedSig, expected)) {
    return { valid: false, reason: "HMAC-SHA256 signature mismatch" };
  }
  const artisan = artisans.find((a) => a.id === artisanId);
  if (!artisan) return { valid: false, reason: "Artisan ID not found in GI registry" };
  if (artisan.flagged) return { valid: false, reason: artisan.flaggedReason || "Artisan certificate flagged" };
  return { valid: true, artisan, batch };
}
