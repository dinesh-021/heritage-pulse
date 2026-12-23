/**
 * HeritagePulse Authentication & Cryptographic Security Service
 * - Per-user scrypt password hashing with random 16-byte salt
 * - HS256 JWT access tokens + database-persisted refresh token rotation
 * - OTP challenge creation & verification
 */

import crypto from "node:crypto";

const DEFAULT_DEV_JWT_SECRET = crypto
  .createHash("sha256")
  .update(process.env.JWT_SECRET || "heritagepulse-ephemeral-dev-jwt-key-2026")
  .digest("hex");

function getJwtSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET environment variable must be set in production");
  }
  return DEFAULT_DEV_JWT_SECRET;
}

export function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const derived = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return { salt, hash: derived };
}

export function verifyPassword(password, salt, expectedHash) {
  if (!password || !salt || !expectedHash) return false;
  const candidate = crypto.scryptSync(String(password), salt, 64);
  const target = Buffer.from(expectedHash, "hex");
  if (candidate.length !== target.length) return false;
  return crypto.timingSafeEqual(candidate, target);
}

function base64UrlEncode(input) {
  return Buffer.from(input).toString("base64url");
}

function base64UrlDecode(input) {
  return Buffer.from(input, "base64url").toString("utf8");
}

export function signJwt(payload, expiresInSec = 3600) {
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const nowSec = Math.floor(Date.now() / 1000);
  const body = base64UrlEncode(
    JSON.stringify({
      ...payload,
      iat: nowSec,
      exp: nowSec + expiresInSec,
      jti: crypto.randomUUID(),
    })
  );
  const sig = crypto
    .createHmac("sha256", getJwtSecret())
    .update(`${header}.${body}`)
    .digest("base64url");
  return `${header}.${body}.${sig}`;
}

export function verifyJwt(token) {
  if (!token || typeof token !== "string") return { valid: false, reason: "Missing token" };
  const parts = token.trim().split(".");
  if (parts.length !== 3) return { valid: false, reason: "Malformed JWT" };
  const [header, body, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getJwtSecret())
    .update(`${header}.${body}`)
    .digest("base64url");

  const bufA = Buffer.from(sig, "utf8");
  const bufB = Buffer.from(expectedSig, "utf8");
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return { valid: false, reason: "Invalid token signature" };
  }

  try {
    const decoded = JSON.parse(base64UrlDecode(body));
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof decoded.exp === "number" && decoded.exp < nowSec) {
      return { valid: false, reason: "Token expired" };
    }
    return { valid: true, payload: decoded };
  } catch {
    return { valid: false, reason: "Corrupted token claims" };
  }
}

export function generateRefreshToken() {
  return crypto.randomBytes(32).toString("hex");
}

export function hashToken(raw) {
  return crypto.createHash("sha256").update(String(raw)).digest("hex");
}

export function generateOtpCode() {
  return String(crypto.randomInt(100000, 999999));
}

export function signAdminStepUpToken(userId, role) {
  return signJwt(
    {
      sub: userId,
      role,
      scope: "admin_stepup",
    },
    15 * 60
  );
}

export function verifyAdminStepUpToken(token, expectedUserId) {
  const check = verifyJwt(token);
  if (!check.valid) return { valid: false, reason: check.reason };
  if (check.payload.scope !== "admin_stepup") {
    return { valid: false, reason: "Token is not an admin security clearance token" };
  }
  if (expectedUserId && check.payload.sub !== expectedUserId) {
    return { valid: false, reason: "Step-up token does not belong to signed-in officer" };
  }
  return { valid: true, payload: check.payload };
}

export function signTicketQr(ticketId, userId, monumentId) {
  const secret = process.env.HMAC_SECRET || "heritage-pulse-dev-heritage-secret-2026";
  const payload = `HP-TKT:${ticketId}:${userId}:${monumentId}`;
  const sig = crypto.createHmac("sha256", secret).update(payload).digest("hex").slice(0, 16);
  return `${payload}:${sig}`;
}

export function verifyTicketQr(qrToken) {
  if (!qrToken || typeof qrToken !== "string") return { valid: false, reason: "Missing ticket QR" };
  const parts = qrToken.trim().split(":");
  if (parts.length !== 5 || parts[0] !== "HP-TKT") {
    return { valid: false, reason: "Malformed ticket QR (expected HP-TKT:ID:USER:MONUMENT:SIG)" };
  }
  const [, ticketId, userId, monumentId, providedSig] = parts;
  const secret = process.env.HMAC_SECRET || "heritage-pulse-dev-heritage-secret-2026";
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(`HP-TKT:${ticketId}:${userId}:${monumentId}`)
    .digest("hex")
    .slice(0, 16);

  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: "Tampered ticket QR signature" };
  }
  return { valid: true, ticketId, userId, monumentId };
}
