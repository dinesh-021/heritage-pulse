/**
 * Heritage Economy Provenance & Myth-vs-Fact Archive Verifier
 * Signs local artisan QR tokens using HMAC-SHA256 and checks tout claims
 * strictly against grounded site archive entries.
 */

import crypto from "node:crypto";

const DEFAULT_SECRET = process.env.HMAC_SECRET || "heritage-pulse-dev-heritage-secret-2026";

export function signArtisanPayload(artisanId, batchCode = "GI-2026", secret = DEFAULT_SECRET) {
  const payload = `${artisanId}:${batchCode}`;
  const sig = crypto.createHmac("sha256", secret).update(payload).digest("hex").slice(0, 16);
  return `${payload}:${sig}`;
}

export function verifyArtisanToken(artisans, token, secret = DEFAULT_SECRET) {
  if (!token || typeof token !== "string") {
    return { valid: false, reason: "Missing craft verification token" };
  }
  let normalizedToken = token.trim();
  if (normalizedToken.startsWith("heritagepulse://artisan/")) {
    normalizedToken = decodeURIComponent(normalizedToken.slice("heritagepulse://artisan/".length));
  }
  const parts = normalizedToken.split(":");
  if (parts.length !== 3) {
    return { valid: false, reason: "Malformed token format (expected ART-ID:BATCH:SIG)" };
  }

  const [artisanId, batchCode, providedSig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(`${artisanId}:${batchCode}`)
    .digest("hex")
    .slice(0, 16);

  const bufProvided = Buffer.from(providedSig, "utf8");
  const bufExpected = Buffer.from(expectedSig, "utf8");
  if (bufProvided.length !== bufExpected.length || !crypto.timingSafeEqual(bufProvided, bufExpected)) {
    return { valid: false, reason: "Tampered or counterfeit artisan QR signature" };
  }

  const artisan = artisans.find((a) => a.id === artisanId);
  if (!artisan) {
    return { valid: false, reason: "Artisan ID not found in site registry" };
  }

  return {
    valid: true,
    batchCode,
    artisan,
  };
}

export function factCheckClaim(verifiedFacts, query) {
  const normalized = (query || "").toLowerCase().trim();
  if (!normalized) {
    return {
      matched: false,
      verdict: "UNVERIFIED",
      officialFact: "Enter a local guide or tout claim (e.g., 'secret gold tunnel' or 'cash VIP pass') to verify.",
      source: "HeritagePulse Grounded Archive",
    };
  }

  let best = null;
  let bestScore = 0;

  for (const entry of verifiedFacts) {
    const score = entry.keywords.reduce((acc, kw) => (normalized.includes(kw) ? acc + 1 : acc), 0);
    if (score > bestScore) {
      bestScore = score;
      best = entry;
    }
  }

  if (!best) {
    return {
      matched: false,
      verdict: "UNVERIFIED",
      officialFact:
        "No matching claim found in official ASI/site records. Consult the official QR zone placard or site help desk before paying extra.",
      source: "HeritagePulse Grounded Archive",
    };
  }

  return {
    matched: true,
    verdict: best.verdict,
    claimPattern: best.claimPattern,
    officialFact: best.officialFact,
    source: best.source,
  };
}

export function calculateFairFare(distanceKm = 2, transportType = "auto") {
  const km = Math.max(0.5, Number(distanceKm) || 1);
  const rates = {
    auto: { base: 30, perKm: 15, label: "Auto-Rickshaw (Official Meter)" },
    e_rickshaw: { base: 20, perKm: 10, label: "Heritage Shuttle / E-Rickshaw" },
    guide_hour: { base: 250, perKm: 0, label: "ASI-Certified Guide (Per Hour)" },
  };
  const cfg = rates[transportType] || rates.auto;
  const minInr = Math.round(cfg.base + Math.max(0, km - 1) * cfg.perKm);
  const maxInr = Math.round(minInr * 1.15);
  return {
    transportType,
    label: cfg.label,
    distanceKm: km,
    fairRangeInr: [minInr, maxInr],
  };
}
