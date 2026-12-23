/**
 * HeritagePulse Cloudflare Workers Backend
 * - D1 Serverless SQLite database for users, RBAC, monuments, zones, tickets, passport, SOS, triage & audit logs
 * - Hibernating WebSocket Durable Object (LiveHub) for live telemetry/alert broadcasting
 * - Strict Portal Separation + Admin Step-Up 2FA Clearance + Google OAuth verification
 * - On-the-Spot Decision Maker for Visitors & Authority Officers
 */

import { DurableObject } from "cloudflare:workers";
import {
  PROTOCOL_VERSIONS,
  BLE_CONSTANTS,
  SITE_INFO,
  PROVISIONED_ACCOUNTS,
  isDemoModeEnabled,
  getDemoProfiles,
  SEED_MONUMENTS,
  SEED_ZONES,
  SEED_ARTISANS,
  SEED_FACTS,
  SEED_PHOTO_SPOTS,
  calculateStressScore,
  recommendQuietPaths,
  computeDispersalRoutes,
  simulateFestivalFlow,
  triageDamageReport,
  evaluateAdminDecisions,
  evaluateVisitorLiveDecisions,
} from "./seed.js";
import {
  reverseGeocode,
  searchPlacesByText,
  discoverRealNearbyPlaces,
  computeRoadRoute,
  evaluateMapAiDecision,
  answerQuestionStrictly,
  analyzeGeoTaggedPlace,
} from "../../backend/src/engines/placesAndAi.js";
import {
  SUPPORTED_LANGUAGES,
  SEED_HERITAGE_QR_RECORDS,
  SEED_HERITAGE_TRANSLATIONS,
  normalizeQrCodeInput,
  getLanguageMeta,
  formatHeritageRecordRow,
  formatHeritageTranslationRow,
  translateHeritageWithAi,
  fetchLiveOpenMeteoWeather,
} from "../../backend/src/engines/heritageLocalization.js";
import {
  sha256Hex,
  hashPassword,
  verifyPassword,
  signJwt,
  verifyJwt,
  generateRandomHex,
  generateOtpCode,
  signTicketQr,
  verifyTicketQr,
  signArtisanPayload,
  verifyArtisanToken,
  safeEqualStr,
} from "./crypto.js";

const ROLES = {
  VISITOR: "visitor",
  ADMIN: "admin",
  SECURITY: "security_officer",
  CONSERVATION: "conservation_officer",
  MAINTENANCE: "maintenance_officer",
};
const AUTHORITY_ROLES = [ROLES.ADMIN, ROLES.SECURITY, ROLES.CONSERVATION, ROLES.MAINTENANCE];

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-HP-Admin-StepUp, X-HP-Timestamp, X-HP-Signature",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
};

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS, ...extraHeaders },
  });
}

function sendError(status, code, message, details) {
  return json({ ok: false, protocol: PROTOCOL_VERSIONS.api, error: { code, message, ...(details ? { details } : {}) } }, status);
}

// -------- Durable Object: WebSocket Hibernation Hub (/ws) --------
export class LiveHub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.seq = 0;
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/internal/broadcast") {
      this.seq += 1;
      const payload = await request.json();
      const envelope = JSON.stringify({
        protocol: PROTOCOL_VERSIONS.websocket,
        type: payload.event || "state_update",
        event: payload.event || "state_update",
        seq: this.seq,
        timestamp: new Date().toISOString(),
        payload: payload.data || {},
        state: payload.state,
      });
      for (const ws of this.ctx.getWebSockets()) {
        try {
          ws.send(envelope);
        } catch {}
      }
      return json({ ok: true, clients: this.ctx.getWebSockets().length });
    }

    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected Upgrade: websocket", { status: 426 });
    }
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ connectedAt: new Date().toISOString() });

    const state = await loadPublicState(this.env);
    server.send(
      JSON.stringify({
        protocol: PROTOCOL_VERSIONS.websocket,
        type: "init",
        event: "init",
        seq: this.seq,
        timestamp: new Date().toISOString(),
        state,
      })
    );
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, message) {
    try {
      const msg = JSON.parse(typeof message === "string" ? message : new TextDecoder().decode(message));
      if (msg.type === "ping") {
        ws.send(JSON.stringify({ type: "pong", clientTime: msg.clientTime || Date.now(), serverTime: new Date().toISOString() }));
      }
    } catch {}
  }

  async webSocketClose() {}
}

// -------- Row Formatters & D1 Persistence --------
function formatUserRow(r) {
  if (!r) return null;
  return {
    id: r.id, name: r.name, email: r.email, phone: r.phone, role: r.role,
    preferredLanguage: r.preferred_language, otpVerified: Boolean(r.otp_verified),
    privacyPublicPassport: Boolean(r.privacy_public_passport),
    authProvider: r.auth_provider || "password", avatarUrl: r.avatar_url || null,
    emergencyContact: r.emergency_contact || null, homeCity: r.home_city || null,
    accessibilityNeeds: r.accessibility_needs || "none", createdAt: r.created_at,
  };
}

function formatActivityRow(r) {
  return {
    id: r.id, userId: r.user_id, title: r.title, category: r.category,
    durationMin: r.duration_min, preferredPeriod: r.preferred_period,
    scheduledTime: r.scheduled_time, locationName: r.location_name,
    lat: r.lat, lng: r.lng, zoneId: r.zone_id, assignedTo: r.assigned_to,
    notes: r.notes, status: r.status, createdAt: r.created_at,
  };
}

function formatMonumentRow(m) {
  return {
    id: m.id, name: m.name, nameTa: m.name_ta, city: m.city, region: m.region,
    descriptionEn: m.description_en, descriptionTa: m.description_ta,
    historyEn: m.history_en, historyTa: m.history_ta,
    architectureEn: m.architecture_en, architectureTa: m.architecture_ta,
    accessibilityEn: m.accessibility_en,
    weather: JSON.parse(m.weather_json || "{}"),
    recommendedTimes: JSON.parse(m.recommended_times_json || "[]"),
    festivals: JSON.parse(m.festivals_json || "[]"),
    entryFeeInr: m.entry_fee_inr, lat: m.lat, lng: m.lng, imageKey: m.image_key,
    emergencyPhone: m.emergency_phone, offlinePackVersion: m.offline_pack_version,
  };
}

function formatZoneRow(z) {
  return {
    id: z.id, monumentId: z.monument_id, name: z.name, nameTa: z.name_ta, nodeId: z.node_id,
    capacity: z.capacity, occupancy: z.occupancy, fragilityFactor: z.fragility_factor,
    sheltered: Boolean(z.sheltered),
    exitGate: { id: z.exit_gate_id || "EXIT-NORTH", name: z.exit_gate_name || "North Main Gate", widthMeters: z.exit_width_m || 5 },
    temperatureC: z.temp_c, humidityPct: z.humidity_pct, co2Ppm: z.co2_ppm,
    noiseDb: z.noise_db, vibrationG: z.vibration_g, stressScore: z.stress_score,
    warningThreshold: z.warning_threshold, criticalThreshold: z.critical_threshold,
    recoveryLocked: Boolean(z.recovery_locked), lockUntil: z.lock_until, bleMinor: z.ble_minor,
    coords: JSON.parse(z.coords_json || "{}"), neighbors: JSON.parse(z.neighbors_json || "[]"),
    ancientScience: JSON.parse(z.ancient_science_json || "{}"), updatedAt: z.updated_at,
  };
}

function computeNodeStatus(lastSeenAt) {
  if (!lastSeenAt) return "offline";
  const age = Date.now() - Date.parse(lastSeenAt);
  if (age <= 25_000) return "online";
  if (age <= 90_000) return "stale";
  return "offline";
}

async function seedDatabase(env, forceReset = false) {
  const now = new Date().toISOString();
  if (forceReset) {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM zones"),
      env.DB.prepare("DELETE FROM monuments"),
      env.DB.prepare("DELETE FROM nodes"),
      env.DB.prepare("DELETE FROM artisans"),
      env.DB.prepare("DELETE FROM photo_spots"),
      env.DB.prepare("DELETE FROM verified_facts"),
      env.DB.prepare("DELETE FROM damage_reports"),
      env.DB.prepare("DELETE FROM sos_alerts"),
      env.DB.prepare("DELETE FROM telemetry_history"),
    ]);
  } else {
    const cnt = await env.DB.prepare("SELECT COUNT(*) AS cnt FROM monuments").first();
    if (cnt && cnt.cnt > 0) return;
  }

  const stmts = [];
  for (const m of SEED_MONUMENTS) {
    stmts.push(
      env.DB.prepare(
        `INSERT OR IGNORE INTO monuments (id, name, name_ta, city, region, description_en, description_ta, history_en, history_ta, architecture_en, architecture_ta, accessibility_en, weather_json, recommended_times_json, festivals_json, entry_fee_inr, lat, lng, image_key, emergency_phone, offline_pack_version)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        m.id, m.name, m.nameTa, m.city, m.region, m.descriptionEn, m.descriptionTa,
        m.historyEn, m.historyTa, m.architectureEn, m.architectureTa, m.accessibilityEn,
        JSON.stringify(m.weather), JSON.stringify(m.recommendedTimes), JSON.stringify(m.festivals),
        m.entryFeeInr, m.lat, m.lng, m.imageKey, m.emergencyPhone, m.offlinePackVersion
      )
    );
  }
  for (const z of SEED_ZONES) {
    stmts.push(
      env.DB.prepare(
        `INSERT OR IGNORE INTO zones (id, monument_id, name, name_ta, node_id, capacity, occupancy, fragility_factor, sheltered, exit_gate_id, exit_gate_name, exit_width_m, temp_c, humidity_pct, co2_ppm, noise_db, vibration_g, stress_score, warning_threshold, critical_threshold, recovery_locked, lock_until, ble_minor, coords_json, neighbors_json, ancient_science_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        z.id, z.monumentId, z.name, z.nameTa, z.nodeId, z.capacity, z.occupancy, z.fragilityFactor,
        z.sheltered ? 1 : 0, z.exitGate.id, z.exitGate.name, z.exitGate.widthMeters,
        z.temperatureC, z.humidityPct, z.co2Ppm, z.noiseDb, z.vibrationG, z.stressScore,
        z.warningThreshold, z.criticalThreshold, z.recoveryLocked ? 1 : 0, z.lockUntil, z.bleMinor,
        JSON.stringify(z.coords), JSON.stringify(z.neighbors), JSON.stringify(z.ancientScience), now
      )
    );
    stmts.push(
      env.DB.prepare(
        `INSERT OR IGNORE INTO nodes (node_id, zone_id, zone_name, ble_minor, protocol, firmware_version, status, last_seen_at, packet_count, calibration_status, capabilities_json, health_json)
         VALUES (?, ?, ?, ?, 'hp-api/1.0', 'software-2.0', 'offline', NULL, 0, 'calibrated', '["wifi_router_relay","qr_checkin","ai_forecast","weather_feed","sos_relay"]', '{"mode":"pure_software"}')`
      ).bind(z.nodeId, z.id, z.name, z.bleMinor)
    );
    stmts.push(
      env.DB.prepare(
        "INSERT INTO telemetry_history (zone_id, occupancy, stress_score, temp_c, humidity_pct, co2_ppm, noise_db, vibration_g, simulated, recorded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)"
      ).bind(z.id, z.occupancy, z.stressScore, z.temperatureC, z.humidityPct, z.co2Ppm, z.noiseDb, z.vibrationG, now)
    );
  }
  for (const a of SEED_ARTISANS) {
    stmts.push(env.DB.prepare("INSERT OR IGNORE INTO artisans (id, name, craft, stall, gi_tag, price_band_inr, flagged, flagged_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(a.id, a.name, a.craft, a.stall, a.giTag, a.priceBandInr, 0, null));
  }
  for (const f of SEED_FACTS) {
    stmts.push(env.DB.prepare("INSERT OR IGNORE INTO verified_facts (id, claim, verdict, official_fact) VALUES (?, ?, ?, ?)").bind(f.id, f.claim, f.verdict, f.officialFact));
  }
  for (const p of SEED_PHOTO_SPOTS) {
    stmts.push(env.DB.prepare("INSERT OR IGNORE INTO photo_spots (id, zone_id, name, slot_seconds, active_json, queue_json) VALUES (?, ?, ?, ?, ?, ?)").bind(p.id, p.zoneId, p.name, p.slotSeconds, JSON.stringify(p.active), JSON.stringify(p.queue)));
  }
  stmts.push(env.DB.prepare("INSERT OR IGNORE INTO damage_reports (id, zone_id, category, severity, description, report_count, status, assigned_to, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind("DMG-401", "fresco-hall", "water_seepage", "high", "Peeling mineral ochre pigment along east damp lime patch", 2, "open", null, now));
  stmts.push(env.DB.prepare("INSERT OR IGNORE INTO sos_alerts (id, zone_id, source, visitor_name, message, status, assigned_exit, delivery_confirmed, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)").bind("SOS-901", "nandi-courtyard", "tourist_passive_tether", "Demo Group Tether #14", "Group member drifted outside geofence radius", "dispatched", "North Main Gate", now));

  for (const p of getDemoProfiles(env)) {
    const { salt, hash } = await hashPassword(p.password);
    stmts.push(
      env.DB.prepare(
        "INSERT OR IGNORE INTO users (id, name, email, phone, password_hash, password_salt, role, preferred_language, otp_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)"
      ).bind(p.id, p.name, p.email, p.phone, hash, salt, p.role, p.preferredLanguage, now)
    );
  }
  await env.DB.batch(stmts);
  await ensureHeritageQrTablesAndSeed(env, forceReset);
}

async function ensureHeritageQrTablesAndSeed(env, forceReset = false) {
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS heritage_qr_records (id TEXT PRIMARY KEY, qr_code TEXT NOT NULL UNIQUE, site_id TEXT, category TEXT NOT NULL DEFAULT 'heritage_sites', city TEXT NOT NULL DEFAULT '', region TEXT NOT NULL DEFAULT '', era TEXT NOT NULL DEFAULT '', lat REAL, lng REAL, image_urls_json TEXT NOT NULL DEFAULT '[]', video_urls_json TEXT NOT NULL DEFAULT '[]', audio_urls_json TEXT NOT NULL DEFAULT '[]', related_ids_json TEXT NOT NULL DEFAULT '[]', scan_count INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS heritage_translations (id TEXT PRIMARY KEY, record_id TEXT NOT NULL, lang TEXT NOT NULL, title TEXT NOT NULL, subtitle TEXT NOT NULL DEFAULT '', origin_history TEXT NOT NULL DEFAULT '', timeline_json TEXT NOT NULL DEFAULT '[]', architectural_significance TEXT NOT NULL DEFAULT '', cultural_importance TEXT NOT NULL DEFAULT '', interesting_facts_json TEXT NOT NULL DEFAULT '[]', audio_script TEXT NOT NULL DEFAULT '', preserved_terms_json TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL DEFAULT 'approved', reviewer_id TEXT, updated_at TEXT NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS qr_scan_events (id TEXT PRIMARY KEY, record_id TEXT NOT NULL, qr_code TEXT NOT NULL, lang TEXT NOT NULL DEFAULT 'en', user_id TEXT, source TEXT NOT NULL DEFAULT 'camera', scanned_at TEXT NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS evacuation_incidents (id TEXT PRIMARY KEY, site_id TEXT NOT NULL, trigger_reason TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active', approved_routes_json TEXT NOT NULL DEFAULT '[]', blocked_exits_json TEXT NOT NULL DEFAULT '[]', started_by TEXT, closed_by TEXT, started_at TEXT NOT NULL, closed_at TEXT)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS maintenance_tickets (id TEXT PRIMARY KEY, node_id TEXT, zone_id TEXT, title TEXT NOT NULL, priority TEXT NOT NULL DEFAULT 'medium', status TEXT NOT NULL DEFAULT 'open', assigned_to TEXT, created_by TEXT, created_at TEXT NOT NULL)"),
  ]);
  if (!forceReset) {
    const existingQr = await env.DB.prepare("SELECT COUNT(*) AS cnt FROM heritage_qr_records").first();
    if (existingQr && existingQr.cnt > 0) return;
  }
  const now = new Date().toISOString();
  const qrStmts = [];
  for (const r of SEED_HERITAGE_QR_RECORDS) {
    qrStmts.push(
      env.DB.prepare("INSERT OR IGNORE INTO heritage_qr_records (id, qr_code, site_id, category, city, region, era, lat, lng, image_urls_json, video_urls_json, audio_urls_json, related_ids_json, scan_count, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(r.id, r.qrCode, r.siteId, r.category, r.city, r.region, r.era, r.lat, r.lng, JSON.stringify(r.imageUrls || []), JSON.stringify(r.videoUrls || []), JSON.stringify(r.audioUrls || []), JSON.stringify(r.relatedIds || []), r.scanCount || 0, r.active ? 1 : 0, now, now)
    );
  }
  for (const t of SEED_HERITAGE_TRANSLATIONS) {
    qrStmts.push(
      env.DB.prepare("INSERT OR IGNORE INTO heritage_translations (id, record_id, lang, title, subtitle, origin_history, timeline_json, architectural_significance, cultural_importance, interesting_facts_json, audio_script, preserved_terms_json, status, reviewer_id, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'usr-demo-admin', ?)")
        .bind(t.id, t.recordId, t.lang, t.title, t.subtitle, t.originHistory, JSON.stringify(t.timeline || []), t.architecturalSignificance, t.culturalImportance, JSON.stringify(t.interestingFacts || []), t.audioScript, JSON.stringify(t.preservedTerms || []), t.status || "approved", now)
    );
  }
  if (qrStmts.length) await env.DB.batch(qrStmts);
}

let seedInitPromise = null;
async function ensureProvisionedAccounts(env) {
  const existing = await env.DB.prepare(
    "SELECT COUNT(*) AS cnt FROM users WHERE id IN ('admin1','admin2','user1','user2','user3','user4','user5')"
  ).first();
  if (existing && Number(existing.cnt) >= 7) return;
  const now = new Date().toISOString();
  const stmts = [];
  for (const p of PROVISIONED_ACCOUNTS) {
    const { salt, hash } = await hashPassword(p.password);
    stmts.push(
      env.DB.prepare(
        "INSERT OR IGNORE INTO users (id, name, email, phone, password_hash, password_salt, role, preferred_language, otp_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)"
      ).bind(p.id, p.name, p.email, p.phone, hash, salt, p.role, p.preferredLanguage, now)
    );
  }
  if (stmts.length) await env.DB.batch(stmts);
}

function ensureSeeded(env) {
  if (!seedInitPromise) {
    seedInitPromise = (async () => {
      await seedDatabase(env, false);
      await ensureProvisionedAccounts(env);
      await ensureHeritageQrTablesAndSeed(env, false);
    })().catch((err) => {
      seedInitPromise = null;
      throw err;
    });
  }
  return seedInitPromise;
}

async function loadPublicState(env) {
  const [zonesRes, dmgRes, sosRes, artRes, factRes, spotRes, nodeRes] = await env.DB.batch([
    env.DB.prepare("SELECT * FROM zones"),
    env.DB.prepare("SELECT * FROM damage_reports ORDER BY created_at DESC LIMIT 40"),
    env.DB.prepare("SELECT * FROM sos_alerts ORDER BY created_at DESC LIMIT 40"),
    env.DB.prepare("SELECT * FROM artisans"),
    env.DB.prepare("SELECT * FROM verified_facts"),
    env.DB.prepare("SELECT * FROM photo_spots"),
    env.DB.prepare("SELECT * FROM nodes"),
  ]);

  return {
    site: SITE_INFO,
    demoMode: isDemoModeEnabled(env),
    zones: zonesRes.results.map(formatZoneRow),
    damageReports: dmgRes.results.map((r) => ({
      id: r.id, zoneId: r.zone_id, userId: r.reporter_user_id || null, category: r.category, severity: r.severity,
      description: r.description, photoHint: r.photo_hint,
      hasPhoto: Boolean(r.photo_hint && r.photo_hint.startsWith("data:image/")),
      photoDataUrl: r.photo_hint && r.photo_hint.startsWith("data:image/") ? r.photo_hint : undefined,
      reportCount: r.report_count,
      status: r.status, assignedTo: r.assigned_to, createdAt: r.created_at,
    })),
    sosAlerts: sosRes.results.map((s) => ({
      id: s.id, zoneId: s.zone_id, userId: s.user_id || null, source: s.source, visitorName: s.visitor_name,
      message: s.message, status: s.status, assignedExit: s.assigned_exit,
      assignedOfficerId: s.assigned_officer_id, deliveryConfirmed: Boolean(s.delivery_confirmed), createdAt: s.created_at,
    })),
    artisans: artRes.results.map((a) => ({
      id: a.id, name: a.name, craft: a.craft, stall: a.stall, giTag: a.gi_tag,
      priceBandInr: a.price_band_inr, flagged: Boolean(a.flagged), flaggedReason: a.flagged_reason,
    })),
    verifiedFacts: factRes.results.map((f) => ({ id: f.id, claim: f.claim, verdict: f.verdict, officialFact: f.official_fact })),
    photoSpots: spotRes.results.map((sp) => ({
      id: sp.id, zoneId: sp.zone_id, name: sp.name, slotSeconds: sp.slot_seconds,
      active: JSON.parse(sp.active_json || "null"), queue: JSON.parse(sp.queue_json || "[]"),
    })),
    nodes: nodeRes.results.map((n) => ({
      nodeId: n.node_id, zoneId: n.zone_id, zoneName: n.zone_name, bleMinor: n.ble_minor,
      protocol: n.protocol, firmwareVersion: n.firmware_version, status: computeNodeStatus(n.last_seen_at),
      lastSeenAt: n.last_seen_at, packetCount: n.packet_count, lastSeq: n.last_seq,
      droppedSeqCount: n.dropped_seq_count, ipAddress: n.ip_address, calibrationStatus: n.calibration_status,
    })),
  };
}

async function writeAuditLog(env, { actorUserId = null, actorRole = null, action, targetType = null, targetId = null, details = null }) {
  console.log(JSON.stringify({ level: "info", event: action, actorUserId, actorRole, targetType, targetId, details }));
  await env.DB.prepare(
    "INSERT INTO audit_logs (actor_user_id, actor_role, action, target_type, target_id, details_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).bind(actorUserId, actorRole, action, targetType, targetId, details ? JSON.stringify(details) : null, new Date().toISOString()).run();
}

async function broadcastEventNow(env, event, data = {}) {
  try {
    const state = await loadPublicState(env);
    const hub = env.LIVE_HUB.get(env.LIVE_HUB.idFromName("global"));
    await hub.fetch("https://hub/internal/broadcast", {
      method: "POST",
      body: JSON.stringify({ event, data, state }),
    });
  } catch {}
}

async function broadcastEvent(env, ctx, event, data = {}) {
  ctx.waitUntil(broadcastEventNow(env, event, data));
}

async function issueAuthSession(env, userRow) {
  const user = formatUserRow(userRow);
  const accessToken = await signJwt({ sub: user.id, role: user.role, name: user.name, email: user.email }, env, 7200);
  const refreshToken = generateRandomHex(32);
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 7 * 86400_000).toISOString();
  await env.DB.prepare(
    "INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)"
  ).bind(`RT-${crypto.randomUUID().slice(0, 12)}`, user.id, await sha256Hex(refreshToken), expiresAt, now).run();
  return { user, accessToken, refreshToken, expiresInSec: 7200 };
}

async function verifyGoogleToken(env, { idToken, accessToken }) {
  if (idToken) {
    const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
    if (!res.ok) return { ok: false, reason: "Google rejected id_token" };
    const info = await res.json();
    const validIss = info.iss === "accounts.google.com" || info.iss === "https://accounts.google.com";
    const expectedAud = env.GOOGLE_CLIENT_ID || "";
    if (!validIss || (expectedAud && info.aud !== expectedAud)) {
      return { ok: false, reason: "Google token audience or issuer mismatch" };
    }
    if (info.email_verified !== true && info.email_verified !== "true") {
      return { ok: false, reason: "Google email is not verified" };
    }
    return {
      ok: true,
      sub: info.sub,
      email: String(info.email || "").trim().toLowerCase(),
      name: info.name || info.email?.split("@")[0] || "Google Visitor",
      picture: info.picture || null,
    };
  }
  if (accessToken) {
    const res = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return { ok: false, reason: "Google rejected access_token" };
    const info = await res.json();
    if (!info.email || info.email_verified !== true) return { ok: false, reason: "Google email unverified" };
    return {
      ok: true,
      sub: info.sub,
      email: String(info.email).trim().toLowerCase(),
      name: info.name || info.email.split("@")[0],
      picture: info.picture || null,
    };
  }
  return { ok: false, reason: "Missing idToken or accessToken" };
}

// -------- Auth Guards --------
async function getAuthUser(request, env) {
  const hdr = request.headers.get("authorization") || "";
  if (!hdr.startsWith("Bearer ")) return null;
  const check = await verifyJwt(hdr.slice(7), env);
  return check.valid ? check.payload : null;
}

async function requireRoles(request, env, roles) {
  const user = await getAuthUser(request, env);
  if (!user) return { ok: false, response: sendError(401, "HP_ERR_UNAUTHORIZED", "Authentication required") };
  if (roles && !roles.includes(user.role)) {
    await writeAuditLog(env, { actorUserId: user.sub, actorRole: user.role, action: "rbac_denied", targetType: "endpoint", targetId: new URL(request.url).pathname });
    return { ok: false, response: sendError(403, "HP_ERR_FORBIDDEN", `Role '${user.role}' is not authorized`) };
  }
  return { ok: true, user };
}

async function requireAdminStepUp(request, env, user) {
  const token = request.headers.get("x-hp-admin-stepup") || "";
  const check = await verifyJwt(token, env);
  if (!check.valid || check.payload.scope !== "admin_stepup" || check.payload.sub !== user.sub) {
    await writeAuditLog(env, { actorUserId: user.sub, actorRole: user.role, action: "admin_stepup_denied", targetType: "endpoint", targetId: new URL(request.url).pathname });
    return { ok: false, response: sendError(403, "HP_ERR_STEPUP_REQUIRED", "Secondary Admin Security Clearance required") };
  }
  return { ok: true };
}

// -------- AI Storytelling & Visitor Intelligence Helpers --------
function buildStory({ monument, zone, language }) {
  const isTa = language === "ta";
  return {
    monumentId: monument.id,
    monumentName: isTa ? monument.name_ta : monument.name,
    zoneName: zone ? (isTa ? zone.nameTa : zone.name) : null,
    language: isTa ? "ta" : "en",
    generatedBy: "verified-archive-edge",
    documentedFacts: isTa
      ? [monument.history_ta, monument.architecture_ta, zone?.ancientScience?.summary].filter(Boolean)
      : [monument.history_en, monument.architecture_en, zone?.ancientScience?.summary].filter(Boolean),
    interpretations: isTa
      ? ["கருவறை இரட்டைச் சுவர் வெப்பம் மற்றும் ஈரப்பதத்தைச் சமநிலைப்படுத்த வடிவமைக்கப்பட்டதாகக் கருதப்படுகிறது."]
      : ["Architectural alignment and double masonry walls likely moderated micro-climate humidity and ceremonial acoustics."],
    sources: ["ASI Epigraphic Archive", "Chola Architectural Monograph"],
  };
}

function buildIntelligence({ zones, monument }) {
  const lockCount = zones.filter((z) => z.recoveryLocked).length;
  const avgStress = zones.length ? Math.round(zones.reduce((s, z) => s + z.stressScore, 0) / zones.length) : 35;
  const forecasts = [
    { window: "06:30 – 09:00 AM", crowdLevel: "Low", predictedWaitMinutes: Math.max(1, Math.round(avgStress / 18)), confidencePct: 88, confidenceLabel: "High (Historical + morning trend)", isPrediction: true },
    { window: "10:30 AM – 01:30 PM", crowdLevel: lockCount > 0 ? "High Surge" : "Moderate", predictedWaitMinutes: 8 + Math.round(avgStress / 8), confidencePct: 76, confidenceLabel: "Medium (Tour bus arrivals)", isPrediction: true },
    { window: "04:30 – 06:00 PM", crowdLevel: "Moderate", predictedWaitMinutes: 5, confidencePct: 82, confidenceLabel: "High (Evening cooling pattern)", isPrediction: true },
  ];
  return {
    monumentId: monument.id,
    isPrediction: true,
    disclaimer: "Model forecast based on historical arrival trends & sensor stress; not a live headcount guarantee.",
    forecasts,
  };
}

async function readJsonBody(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const p = url.pathname;
    const m = request.method;

    try {
      await ensureSeeded(env);

      // WebSocket Live Hub Upgrade (/ws)
      if (p === "/ws" && request.headers.get("Upgrade") === "websocket") {
        const hub = env.LIVE_HUB.get(env.LIVE_HUB.idFromName("global"));
        return hub.fetch(request);
      }

      // Health & Discovery
      if (m === "GET" && p === "/api/health") {
        const st = await loadPublicState(env);
        return json({
          status: "ok",
          protocol: PROTOCOL_VERSIONS.api,
          versions: PROTOCOL_VERSIONS,
          database: "cloudflare-d1",
          runtime: "cloudflare-workers",
          demoMode: st.demoMode,
          site: st.site.name,
          zones: st.zones.length,
          nodesTotal: st.nodes.length,
          nodesOnline: st.nodes.filter((n) => n.status === "online").length,
        });
      }

      if (m === "GET" && p === "/api/protocol") {
        const st = await loadPublicState(env);
        return json({ versions: PROTOCOL_VERSIONS, ble: BLE_CONSTANTS, site: st.site, zonesCount: st.zones.length });
      }

      if (m === "GET" && p === "/api/state") {
        return json(await loadPublicState(env));
      }

      if (m === "GET" && p === "/api/demo/info") {
        if (!isDemoModeEnabled(env)) return json({ enabled: false, accounts: [] });
        return json({
          enabled: true,
          warning: "Demo accounts & sample sensors are strictly for demonstration.",
          accounts: getDemoProfiles(env).map((a) => ({ name: a.name, email: a.email, password: a.password, role: a.role })),
        });
      }

      // -------- Auth & Google Sign-In --------
      if (m === "GET" && p === "/api/auth/providers") {
        const publicUrl = env.PUBLIC_URL || `${url.protocol}//${url.host}`;
        return json({
          ok: true,
          passwordEnabled: true,
          googleOAuthConfigured: Boolean(env.GOOGLE_CLIENT_ID),
          googleClientId: env.GOOGLE_CLIENT_ID || null,
          googleWebRedirectConfigured: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
          demoGooglePreviewEnabled: isDemoModeEnabled(env),
          publicUrl,
          androidPackageName: "com.heritagepulse.heritage_pulse_mobile",
        });
      }

      if (m === "POST" && p === "/api/auth/register") {
        const { name, email, phone, password, preferredLanguage = "en" } = await readJsonBody(request);
        if (!name || (!email && !phone) || !password || String(password).length < 6) {
          return sendError(400, "HP_ERR_VALIDATION", "Valid name, email or phone, and password (min 6 chars) are required");
        }
        const cleanEmail = email ? String(email).trim().toLowerCase() : null;
        const cleanPhone = phone ? String(phone).trim() : null;
        const existing = await env.DB.prepare("SELECT id FROM users WHERE (email IS NOT NULL AND email = ?) OR (phone IS NOT NULL AND phone = ?)").bind(cleanEmail, cleanPhone).first();
        if (existing) return sendError(409, "HP_ERR_VALIDATION", "Account already registered with this email or phone");

        const userId = `USR-${crypto.randomUUID().slice(0, 8)}`;
        const { salt, hash } = await hashPassword(password);
        const now = new Date().toISOString();
        await env.DB.prepare(
          "INSERT INTO users (id, name, email, phone, password_hash, password_salt, role, preferred_language, otp_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, 'visitor', ?, 0, ?)"
        ).bind(userId, String(name).trim().slice(0, 80), cleanEmail, cleanPhone, hash, salt, preferredLanguage === "ta" ? "ta" : "en", now).run();

        const otpCode = generateOtpCode();
        await env.DB.prepare(
          "INSERT INTO otp_challenges (id, identifier, purpose, code_hash, expires_at, consumed, created_at) VALUES (?, ?, 'verify', ?, ?, 0, ?)"
        ).bind(`OTP-${crypto.randomUUID().slice(0, 8)}`, cleanEmail || cleanPhone, await sha256Hex(otpCode), new Date(Date.now() + 600_000).toISOString(), now).run();

        const userRow = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(userId).first();
        const session = await issueAuthSession(env, userRow);
        await writeAuditLog(env, { actorUserId: userId, actorRole: "visitor", action: "user_register", targetType: "user", targetId: userId });
        return json({ ok: true, ...session, otpRequired: true, ...(isDemoModeEnabled(env) ? { demoOtpCode: otpCode } : {}) }, 201);
      }

      if (m === "POST" && p === "/api/auth/verify-otp") {
        const { identifier, code } = await readJsonBody(request);
        if (!identifier || !code) return sendError(400, "HP_ERR_VALIDATION", "identifier and code required");
        const cleanId = String(identifier).trim().toLowerCase();
        const ch = await env.DB.prepare("SELECT * FROM otp_challenges WHERE lower(identifier) = ? AND purpose = 'verify' AND consumed = 0 ORDER BY created_at DESC LIMIT 1").bind(cleanId).first();
        if (!ch || ch.code_hash !== (await sha256Hex(String(code).trim())) || Date.parse(ch.expires_at) < Date.now()) {
          return sendError(400, "HP_ERR_VALIDATION", "Invalid or expired OTP code");
        }
        await env.DB.batch([
          env.DB.prepare("UPDATE otp_challenges SET consumed = 1 WHERE id = ?").bind(ch.id),
          env.DB.prepare("UPDATE users SET otp_verified = 1 WHERE lower(email) = ? OR phone = ?").bind(cleanId, String(identifier).trim()),
        ]);
        const userRow = await env.DB.prepare("SELECT * FROM users WHERE lower(email) = ? OR phone = ?").bind(cleanId, String(identifier).trim()).first();
        return json({ ok: true, verified: true, user: formatUserRow(userRow) });
      }

      if (m === "POST" && p === "/api/auth/login") {
        const { identifier, email, phone, password, portal } = await readJsonBody(request);
        const rawId = String(identifier || email || phone || "").trim();
        if (!rawId || !password) return sendError(400, "HP_ERR_VALIDATION", "identifier and password required");
        const row = await env.DB.prepare("SELECT * FROM users WHERE lower(id) = lower(?) OR lower(email) = lower(?) OR phone = ?").bind(rawId, rawId, rawId).first();
        if (!row || !(await verifyPassword(password, row.password_salt, row.password_hash))) {
          return sendError(401, "HP_ERR_UNAUTHORIZED", "Invalid credentials");
        }
        if (portal === "authority" && !AUTHORITY_ROLES.includes(row.role)) {
          await writeAuditLog(env, { actorUserId: row.id, actorRole: row.role, action: "portal_access_denied", targetType: "portal", targetId: "authority" });
          return sendError(403, "HP_ERR_PORTAL_DENIED", "Public visitor accounts cannot access the protected Authority Portal");
        }
        const session = await issueAuthSession(env, row);
        await writeAuditLog(env, { actorUserId: row.id, actorRole: row.role, action: "user_login", targetType: "user", targetId: row.id, details: { portal: portal || "auto" } });
        return json({ ok: true, ...session });
      }

      if (m === "POST" && p === "/api/auth/google") {
        const { idToken, accessToken, portal = "visitor", demoGoogleEmail, demoGoogleName } = await readJsonBody(request);
        let gp = null;
        if (idToken || accessToken) {
          const check = await verifyGoogleToken(env, { idToken, accessToken });
          if (!check.ok) return sendError(401, "HP_ERR_GOOGLE_INVALID", check.reason);
          gp = check;
        } else if (demoGoogleEmail && isDemoModeEnabled(env)) {
          const clean = String(demoGoogleEmail).trim().toLowerCase();
          gp = { sub: `demo-google-${clean}`, email: clean, name: String(demoGoogleName || clean.split("@")[0]).slice(0, 80), picture: null, isDemoSandbox: true };
        } else {
          return sendError(400, "HP_ERR_VALIDATION", "Google idToken or accessToken is required");
        }

        let row = await env.DB.prepare("SELECT * FROM users WHERE lower(email) = lower(?) OR (google_sub IS NOT NULL AND google_sub = ?)").bind(gp.email, gp.sub).first();
        if (!row) {
          if (portal === "authority") {
            await writeAuditLog(env, { actorRole: "google_unregistered", action: "portal_access_denied", targetType: "portal", targetId: "authority", details: { email: gp.email } });
            return sendError(403, "HP_ERR_PORTAL_DENIED", "Unregistered Google accounts cannot access the Authority Console");
          }
          const userId = `USR-G-${crypto.randomUUID().slice(0, 8)}`;
          const { salt, hash } = await hashPassword(generateRandomHex(24));
          await env.DB.prepare(
            "INSERT INTO users (id, name, email, phone, password_hash, password_salt, role, preferred_language, otp_verified, google_sub, auth_provider, avatar_url, created_at) VALUES (?, ?, ?, NULL, ?, ?, 'visitor', 'en', 1, ?, 'google', ?, ?)"
          ).bind(userId, gp.name.slice(0, 80), gp.email, hash, salt, gp.sub, gp.picture, new Date().toISOString()).run();
          row = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(userId).first();
        } else {
          await env.DB.prepare("UPDATE users SET google_sub = COALESCE(google_sub, ?), avatar_url = COALESCE(?, avatar_url), otp_verified = 1 WHERE id = ?").bind(gp.sub, gp.picture, row.id).run();
          row = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(row.id).first();
        }

        if (portal === "authority" && !AUTHORITY_ROLES.includes(row.role)) {
          await writeAuditLog(env, { actorUserId: row.id, actorRole: row.role, action: "portal_access_denied", targetType: "portal", targetId: "authority" });
          return sendError(403, "HP_ERR_PORTAL_DENIED", "Public Google visitor accounts cannot access the Authority Console");
        }
        const session = await issueAuthSession(env, row);
        await writeAuditLog(env, { actorUserId: row.id, actorRole: row.role, action: gp.isDemoSandbox ? "google_demo_login" : "google_oauth_login", targetType: "user", targetId: row.id, details: { portal } });
        return json({ ok: true, ...session, demoGoogleSandbox: Boolean(gp.isDemoSandbox) });
      }

      if (m === "GET" && p === "/api/auth/google/start") {
        if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
          return sendError(501, "HP_ERR_GOOGLE_NOT_CONFIGURED", "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Worker secrets to enable browser Google OAuth");
        }
        const base = env.PUBLIC_URL || `${url.protocol}//${url.host}`;
        const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
        authUrl.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
        authUrl.searchParams.set("redirect_uri", `${base}/api/auth/google/callback`);
        authUrl.searchParams.set("response_type", "code");
        authUrl.searchParams.set("scope", "openid email profile");
        return Response.redirect(authUrl.toString(), 302);
      }

      if (m === "GET" && p === "/api/auth/google/callback") {
        const code = url.searchParams.get("code") || "";
        if (!code || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
          return sendError(400, "HP_ERR_VALIDATION", "Missing OAuth code or Google config");
        }
        const base = env.PUBLIC_URL || `${url.protocol}//${url.host}`;
        const tRes = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: `${base}/api/auth/google/callback`, grant_type: "authorization_code" }),
        });
        if (!tRes.ok) return sendError(401, "HP_ERR_GOOGLE_INVALID", "OAuth exchange failed");
        const tData = await tRes.json();
        const check = await verifyGoogleToken(env, { idToken: tData.id_token, accessToken: tData.access_token });
        if (!check.ok) return sendError(401, "HP_ERR_GOOGLE_INVALID", check.reason);
        let row = await env.DB.prepare("SELECT * FROM users WHERE lower(email) = lower(?)").bind(check.email).first();
        if (!row) {
          const userId = `USR-G-${crypto.randomUUID().slice(0, 8)}`;
          const { salt, hash } = await hashPassword(generateRandomHex(24));
          await env.DB.prepare("INSERT INTO users (id, name, email, phone, password_hash, password_salt, role, preferred_language, otp_verified, google_sub, auth_provider, avatar_url, created_at) VALUES (?, ?, ?, NULL, ?, ?, 'visitor', 'en', 1, ?, 'google', ?, ?)")
            .bind(userId, check.name.slice(0, 80), check.email, hash, salt, check.sub, check.picture, new Date().toISOString()).run();
          row = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(userId).first();
        }
        const session = await issueAuthSession(env, row);
        return Response.redirect(`heritagepulse://auth/callback?accessToken=${encodeURIComponent(session.accessToken)}&refreshToken=${encodeURIComponent(session.refreshToken)}`, 302);
      }

      if (m === "POST" && p === "/api/auth/refresh") {
        const { refreshToken } = await readJsonBody(request);
        if (!refreshToken) return sendError(400, "HP_ERR_VALIDATION", "refreshToken required");
        const rt = await env.DB.prepare("SELECT * FROM refresh_tokens WHERE token_hash = ? AND revoked_at IS NULL").bind(await sha256Hex(refreshToken)).first();
        if (!rt || Date.parse(rt.expires_at) < Date.now()) return sendError(401, "HP_ERR_UNAUTHORIZED", "Refresh token expired or revoked");
        await env.DB.prepare("UPDATE refresh_tokens SET revoked_at = ? WHERE id = ?").bind(new Date().toISOString(), rt.id).run();
        const userRow = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(rt.user_id).first();
        if (!userRow) return sendError(401, "HP_ERR_UNAUTHORIZED", "User not found");
        return json({ ok: true, ...(await issueAuthSession(env, userRow)) });
      }

      if (m === "POST" && p === "/api/auth/forgot-password") {
        const { identifier } = await readJsonBody(request);
        if (!identifier) return sendError(400, "HP_ERR_VALIDATION", "identifier required");
        const otpCode = generateOtpCode();
        await env.DB.prepare(
          "INSERT INTO otp_challenges (id, identifier, purpose, code_hash, expires_at, consumed, created_at) VALUES (?, ?, 'reset', ?, ?, 0, ?)"
        ).bind(`OTP-${crypto.randomUUID().slice(0, 8)}`, String(identifier).trim(), await sha256Hex(otpCode), new Date(Date.now() + 600_000).toISOString(), new Date().toISOString()).run();
        return json({ ok: true, sent: true, ...(isDemoModeEnabled(env) ? { demoOtpCode: otpCode } : {}) });
      }

      if (m === "POST" && p === "/api/auth/reset-password") {
        const { identifier, code, newPassword } = await readJsonBody(request);
        if (!identifier || !code || !newPassword || String(newPassword).length < 6) {
          return sendError(400, "HP_ERR_VALIDATION", "identifier, code, and password (min 6 chars) required");
        }
        const ch = await env.DB.prepare("SELECT * FROM otp_challenges WHERE lower(identifier) = lower(?) AND purpose = 'reset' AND consumed = 0 ORDER BY created_at DESC LIMIT 1").bind(String(identifier).trim()).first();
        if (!ch || ch.code_hash !== (await sha256Hex(String(code).trim())) || Date.parse(ch.expires_at) < Date.now()) {
          return sendError(400, "HP_ERR_VALIDATION", "Invalid or expired reset OTP");
        }
        const { salt, hash } = await hashPassword(newPassword);
        await env.DB.batch([
          env.DB.prepare("UPDATE otp_challenges SET consumed = 1 WHERE id = ?").bind(ch.id),
          env.DB.prepare("UPDATE users SET password_hash = ?, password_salt = ? WHERE lower(email) = lower(?) OR phone = ?").bind(hash, salt, String(identifier).trim(), String(identifier).trim()),
        ]);
        return json({ ok: true, reset: true });
      }

      if (m === "POST" && p === "/api/auth/logout") {
        const { refreshToken } = await readJsonBody(request);
        if (refreshToken) {
          await env.DB.prepare("UPDATE refresh_tokens SET revoked_at = ? WHERE token_hash = ?").bind(new Date().toISOString(), await sha256Hex(refreshToken)).run();
        }
        return json({ ok: true });
      }

      if (m === "GET" && p === "/api/auth/me") {
        const auth = await requireRoles(request, env, null);
        if (!auth.ok) return auth.response;
        const row = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(auth.user.sub).first();
        if (!row) return sendError(404, "HP_ERR_NOT_FOUND", "User not found");
        return json({ ok: true, user: formatUserRow(row) });
      }

      if ((m === "PATCH" || m === "PUT") && (p === "/api/auth/preferences" || p === "/api/auth/profile")) {
        const auth = await requireRoles(request, env, null);
        if (!auth.ok) return auth.response;
        const row = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(auth.user.sub).first();
        if (!row) return sendError(404, "HP_ERR_NOT_FOUND", "User not found");
        const {
          preferredLanguage,
          privacyPublicPassport,
          name,
          phone,
          emergencyContact,
          homeCity,
          accessibilityNeeds,
        } = await readJsonBody(request);
        const nextLang = preferredLanguage === "en" || preferredLanguage === "ta" ? preferredLanguage : row.preferred_language;
        const nextPrivacy = typeof privacyPublicPassport === "boolean" ? (privacyPublicPassport ? 1 : 0) : row.privacy_public_passport;
        const nextName = typeof name === "string" && name.trim().length >= 2 ? name.trim().slice(0, 80) : row.name;
        let nextPhone = row.phone;
        if (typeof phone === "string") {
          const cleanedPhone = phone.trim().slice(0, 32) || null;
          if (cleanedPhone && cleanedPhone !== row.phone) {
            const dup = await env.DB.prepare("SELECT id FROM users WHERE phone = ? AND id != ?").bind(cleanedPhone, row.id).first();
            if (dup) return sendError(409, "HP_ERR_DUPLICATE", "Phone number already used by another account");
          }
          nextPhone = cleanedPhone;
        }
        const nextEmergency = typeof emergencyContact === "string" ? (emergencyContact.trim().slice(0, 40) || null) : row.emergency_contact;
        const nextCity = typeof homeCity === "string" ? (homeCity.trim().slice(0, 60) || null) : row.home_city;
        const nextAccess = typeof accessibilityNeeds === "string" && accessibilityNeeds.trim() ? accessibilityNeeds.trim().slice(0, 32) : (row.accessibility_needs || "none");

        await env.DB.prepare(
          "UPDATE users SET preferred_language = ?, privacy_public_passport = ?, name = ?, phone = ?, emergency_contact = ?, home_city = ?, accessibility_needs = ? WHERE id = ?"
        ).bind(nextLang, nextPrivacy, nextName, nextPhone, nextEmergency, nextCity, nextAccess, row.id).run();
        const updated = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(row.id).first();
        await writeAuditLog(env, { actorUserId: row.id, actorRole: row.role, action: "profile_updated", targetType: "user", targetId: row.id, details: { name: nextName, homeCity: nextCity, accessibilityNeeds: nextAccess } });
        return json({ ok: true, user: formatUserRow(updated) });
      }

      if (m === "POST" && p === "/api/auth/admin-challenge") {
        const auth = await requireRoles(request, env, AUTHORITY_ROLES);
        if (!auth.ok) return auth.response;
        const otpCode = generateOtpCode();
        const expiresAt = new Date(Date.now() + 300_000).toISOString();
        await env.DB.prepare(
          "INSERT INTO otp_challenges (id, identifier, purpose, code_hash, expires_at, consumed, created_at) VALUES (?, ?, 'admin_stepup', ?, ?, 0, ?)"
        ).bind(`OTP-ADM-${crypto.randomUUID().slice(0, 8)}`, auth.user.sub, await sha256Hex(otpCode), expiresAt, new Date().toISOString()).run();
        return json({ ok: true, challengeSent: true, expiresAt, ...(isDemoModeEnabled(env) ? { demoOtpCode: otpCode } : {}) });
      }

      if (m === "POST" && p === "/api/auth/admin-stepup") {
        const auth = await requireRoles(request, env, AUTHORITY_ROLES);
        if (!auth.ok) return auth.response;
        const { otpCode, securityPin } = await readJsonBody(request);
        let verified = false;
        if (otpCode) {
          const ch = await env.DB.prepare("SELECT * FROM otp_challenges WHERE identifier = ? AND purpose = 'admin_stepup' AND consumed = 0 ORDER BY created_at DESC LIMIT 1").bind(auth.user.sub).first();
          if (ch && ch.code_hash === (await sha256Hex(String(otpCode).trim())) && Date.parse(ch.expires_at) >= Date.now()) {
            await env.DB.prepare("UPDATE otp_challenges SET consumed = 1 WHERE id = ?").bind(ch.id).run();
            verified = true;
          }
        } else if (securityPin) {
          const pin = env.AUTHORITY_SECURITY_PIN || (isDemoModeEnabled(env) ? "2026" : "");
          if (pin && safeEqualStr(String(securityPin).trim(), pin)) verified = true;
        }
        if (!verified) {
          await writeAuditLog(env, { actorUserId: auth.user.sub, actorRole: auth.user.role, action: "admin_stepup_failed", targetType: "auth", targetId: auth.user.sub });
          return sendError(403, "HP_ERR_STEPUP_INVALID", "Invalid Authority clearance PIN or OTP code");
        }
        const adminStepUpToken = await signJwt({ sub: auth.user.sub, role: auth.user.role, scope: "admin_stepup" }, env, 900);
        await writeAuditLog(env, { actorUserId: auth.user.sub, actorRole: auth.user.role, action: "admin_stepup_verified", targetType: "auth", targetId: auth.user.sub });
        return json({ ok: true, adminStepUpToken, expiresInSec: 900 });
      }

      if (m === "POST" && p === "/api/auth/revoke-sessions") {
        const auth = await requireRoles(request, env, null);
        if (!auth.ok) return auth.response;
        await env.DB.prepare("UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL").bind(new Date().toISOString(), auth.user.sub).run();
        await writeAuditLog(env, { actorUserId: auth.user.sub, actorRole: auth.user.role, action: "revoke_all_sessions", targetType: "user", targetId: auth.user.sub });
        return json({ ok: true, revoked: true });
      }

      // -------- Monuments, AI Stories, Visitor Intelligence & Offline Pack --------
      if (m === "GET" && p === "/api/monuments") {
        const q = (url.searchParams.get("q") || "").trim().toLowerCase();
        const rows = (await env.DB.prepare("SELECT * FROM monuments").all()).results.map(formatMonumentRow);
        const filtered = rows.filter((x) => !q || x.name.toLowerCase().includes(q) || x.city.toLowerCase().includes(q));
        return json({ ok: true, monuments: filtered });
      }

      const monIntelMatch = p.match(/^\/api\/monuments\/([^/]+)\/intelligence$/);
      if (m === "GET" && monIntelMatch) {
        const mon = await env.DB.prepare("SELECT * FROM monuments WHERE id = ?").bind(monIntelMatch[1]).first();
        if (!mon) return sendError(404, "HP_ERR_NOT_FOUND", "Monument not found");
        const zones = (await env.DB.prepare("SELECT * FROM zones WHERE monument_id = ?").bind(mon.id).all()).results.map(formatZoneRow);
        return json({ ok: true, ...buildIntelligence({ zones, monument: mon }) });
      }

      const monMatch = p.match(/^\/api\/monuments\/([^/]+)$/);
      if (m === "GET" && monMatch) {
        const mon = await env.DB.prepare("SELECT * FROM monuments WHERE id = ?").bind(monMatch[1]).first();
        if (!mon) return sendError(404, "HP_ERR_NOT_FOUND", "Monument not found");
        const zones = (await env.DB.prepare("SELECT * FROM zones WHERE monument_id = ?").bind(mon.id).all()).results.map(formatZoneRow);
        return json({ ok: true, monument: formatMonumentRow(mon), zones });
      }

      if (m === "POST" && p === "/api/ai/story") {
        const { monumentId = "brihad-heritage-01", zoneId, language = "en" } = await readJsonBody(request);
        const mon = await env.DB.prepare("SELECT * FROM monuments WHERE id = ?").bind(monumentId).first();
        if (!mon) return sendError(404, "HP_ERR_NOT_FOUND", "Monument not found");
        const st = await loadPublicState(env);
        const zone = zoneId ? st.zones.find((z) => z.id === zoneId) : st.zones[0];
        return json({ ok: true, ...buildStory({ monument: mon, zone, language }) });
      }

      if (m === "POST" && p === "/api/ai/chat") {
        const { message = "", language = "en" } = await readJsonBody(request);
        const st = await loadPublicState(env);
        const monuments = (await env.DB.prepare("SELECT * FROM monuments").all()).results;
        const result = await answerQuestionStrictly({
          env,
          message,
          language,
          monuments,
          zones: st.zones,
          facts: st.verifiedFacts,
        });
        return json({ ok: true, ...result, answer: result.reply, language });
      }

      if (m === "POST" && p === "/api/ai/analyze-place") {
        const { imageBase64, photoDataUrl, lat, lng, locationHint = "", language = "en" } = await readJsonBody(request);
        const st = await loadPublicState(env);
        const monuments = (await env.DB.prepare("SELECT * FROM monuments").all()).results;
        const analysis = await analyzeGeoTaggedPlace({
          env,
          imageBase64: imageBase64 || photoDataUrl || "",
          lat,
          lng,
          locationHint,
          language,
          monuments,
          zones: st.zones,
        });
        return json(analysis);
      }

      if (m === "GET" && p === "/api/offline-pack") {
        const st = await loadPublicState(env);
        const monuments = (await env.DB.prepare("SELECT * FROM monuments").all()).results.map(formatMonumentRow);
        const artisans = await Promise.all(st.artisans.map(async (a) => ({ ...a, sampleToken: await signArtisanPayload(a.id, "GI-2026", env) })));
        return json({
          downloadedAt: new Date().toISOString(),
          protocol: PROTOCOL_VERSIONS.api,
          site: st.site,
          monuments,
          zones: st.zones,
          verifiedFacts: st.verifiedFacts,
          artisans,
        });
      }

      // -------- Tickets & Digital Heritage Passport --------
      if (m === "POST" && p === "/api/tickets") {
        const auth = await requireRoles(request, env, null);
        if (!auth.ok) return auth.response;
        const { monumentId = "brihad-heritage-01", visitDate, timeSlot = "07:00 - 09:00", visitorCount = 1 } = await readJsonBody(request);
        const mon = await env.DB.prepare("SELECT id, name FROM monuments WHERE id = ?").bind(monumentId).first();
        if (!mon) return sendError(404, "HP_ERR_NOT_FOUND", "Monument not found");
        const arr = crypto.getRandomValues(new Uint32Array(1));
        const ticketId = `TKT-${100000 + (arr[0] % 899999)}`;
        const dateStr = typeof visitDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(visitDate) ? visitDate : new Date().toISOString().slice(0, 10);
        const qrToken = await signTicketQr(ticketId, auth.user.sub, monumentId, env);
        const now = new Date().toISOString();
        const count = Math.max(1, Math.min(12, Number(visitorCount) || 1));
        await env.DB.prepare(
          "INSERT INTO tickets (id, user_id, monument_id, visit_date, time_slot, visitor_count, status, qr_token, created_at) VALUES (?, ?, ?, ?, ?, ?, 'booked', ?, ?)"
        ).bind(ticketId, auth.user.sub, monumentId, dateStr, String(timeSlot).slice(0, 40), count, qrToken, now).run();
        return json({ ok: true, ticket: { id: ticketId, userId: auth.user.sub, monumentId, monumentName: mon.name, visitDate: dateStr, timeSlot, visitorCount: count, status: "booked", qrToken, createdAt: now } }, 201);
      }

      if (m === "GET" && p === "/api/tickets") {
        const auth = await requireRoles(request, env, null);
        if (!auth.ok) return auth.response;
        const rows = (
          await env.DB.prepare("SELECT t.*, m.name AS monument_name, m.city AS monument_city FROM tickets t JOIN monuments m ON t.monument_id = m.id WHERE t.user_id = ? ORDER BY t.created_at DESC").bind(auth.user.sub).all()
        ).results;
        return json({ ok: true, tickets: rows });
      }

      if (m === "POST" && p === "/api/tickets/verify") {
        const auth = await requireRoles(request, env, AUTHORITY_ROLES);
        if (!auth.ok) return auth.response;
        const { qrToken } = await readJsonBody(request);
        const check = await verifyTicketQr(qrToken, env);
        if (!check.valid) return json({ ok: false, valid: false, reason: check.reason }, 400);
        const ticket = await env.DB.prepare("SELECT * FROM tickets WHERE id = ?").bind(check.ticketId).first();
        if (!ticket) return json({ ok: false, valid: false, reason: "Ticket record not found" }, 404);
        const now = new Date().toISOString();
        if (ticket.status !== "checked_in") {
          await env.DB.prepare("UPDATE tickets SET status = 'checked_in', checked_in_at = ? WHERE id = ?").bind(now, ticket.id).run();
          const hasStamp = await env.DB.prepare("SELECT id FROM passport_stamps WHERE user_id = ? AND monument_id = ?").bind(ticket.user_id, ticket.monument_id).first();
          if (!hasStamp) {
            await env.DB.prepare("INSERT INTO passport_stamps (id, user_id, monument_id, verified_by_officer_id, badge_title, notes, stamped_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(`PAS-${crypto.randomUUID().slice(0, 8)}`, ticket.user_id, ticket.monument_id, auth.user.sub, "Verified Heritage Guardian", `Checked in via ${ticket.id}`, now).run();
          }
        }
        return json({ ok: true, valid: true, ticket: { ...ticket, status: "checked_in", checked_in_at: ticket.checked_in_at || now } });
      }

      if (m === "GET" && p === "/api/passport") {
        const auth = await requireRoles(request, env, null);
        if (!auth.ok) return auth.response;
        const stamps = (
          await env.DB.prepare("SELECT p.*, m.name AS monument_name, m.city AS monument_city FROM passport_stamps p JOIN monuments m ON p.monument_id = m.id WHERE p.user_id = ? ORDER BY p.stamped_at DESC").bind(auth.user.sub).all()
        ).results;
        const userRow = await env.DB.prepare("SELECT privacy_public_passport FROM users WHERE id = ?").bind(auth.user.sub).first();
        return json({
          ok: true,
          privacyPublicPassport: Boolean(userRow?.privacy_public_passport),
          stamps: stamps.map((s) => ({ id: s.id, monumentId: s.monument_id, monumentName: s.monument_name, city: s.monument_city, badgeTitle: s.badge_title, notes: s.notes, stampedAt: s.stamped_at })),
        });
      }

      // -------- Real-Location Google Map Discovery, Routing & Map AI --------
      if (m === "GET" && p === "/api/places/reverse") {
        const lat = Number(url.searchParams.get("lat"));
        const lng = Number(url.searchParams.get("lng"));
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return sendError(400, "HP_ERR_VALIDATION", "lat and lng required");
        return json(await reverseGeocode(lat, lng));
      }

      if (m === "GET" && p === "/api/places/geocode") {
        const q = url.searchParams.get("q") || "";
        const lat = url.searchParams.get("lat");
        const lng = url.searchParams.get("lng");
        if (q.trim().length < 2) return sendError(400, "HP_ERR_VALIDATION", "Search query q required");
        return json({ ok: true, results: await searchPlacesByText(q, lat ? Number(lat) : null, lng ? Number(lng) : null) });
      }

      if (m === "GET" && p === "/api/places/nearby") {
        const lat = Number(url.searchParams.get("lat"));
        const lng = Number(url.searchParams.get("lng"));
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return sendError(400, "HP_ERR_VALIDATION", "Valid lat and lng required");
        const radiusKm = Number(url.searchParams.get("radiusKm") || 5);
        const localHour = url.searchParams.get("localHour") != null ? Number(url.searchParams.get("localHour")) : null;
        return json(await discoverRealNearbyPlaces(lat, lng, { radiusKm, localHour }));
      }

      if (m === "GET" && p === "/api/places/route") {
        const fromLat = Number(url.searchParams.get("fromLat"));
        const fromLng = Number(url.searchParams.get("fromLng"));
        const toLat = Number(url.searchParams.get("toLat"));
        const toLng = Number(url.searchParams.get("toLng"));
        const mode = url.searchParams.get("mode") || "auto";
        const localHour = url.searchParams.get("localHour") != null ? Number(url.searchParams.get("localHour")) : null;
        if (![fromLat, fromLng, toLat, toLng].every(Number.isFinite)) {
          return sendError(400, "HP_ERR_VALIDATION", "fromLat, fromLng, toLat, toLng required");
        }
        return json(await computeRoadRoute({ fromLat, fromLng, toLat, toLng, mode, localHour }));
      }

      if (m === "POST" && p === "/api/ai/map-decision") {
        const body = await readJsonBody(request);
        const lat = Number(body.lat);
        const lng = Number(body.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          return sendError(400, "HP_ERR_VALIDATION", "Valid GPS coordinates (lat, lng) are required for Map AI");
        }
        const authUser = await getAuthUser(request, env);
        let savedActivities = [];
        if (authUser) {
          savedActivities = (await env.DB.prepare("SELECT * FROM user_activities WHERE user_id = ? AND status != 'completed' ORDER BY created_at ASC").bind(authUser.sub).all()).results.map(formatActivityRow);
        }
        let places = Array.isArray(body.places) ? body.places : [];
        let locationName = body.locationName ? String(body.locationName).trim() : "";
        const localHour = Number.isFinite(Number(body.localHour)) ? Number(body.localHour) : new Date(Date.now() + 330 * 60_000).getUTCHours();
        const localMinute = Number.isFinite(Number(body.localMinute)) ? Number(body.localMinute) : new Date(Date.now() + 330 * 60_000).getUTCMinutes();
        if (!places.length) {
          const disc = await discoverRealNearbyPlaces(lat, lng, { radiusKm: body.preferences?.radiusKm || 5, localHour });
          places = disc.places || [];
          if (!locationName) locationName = disc.areaInfo?.displayName || "";
        }
        if (!locationName) {
          const rev = await reverseGeocode(lat, lng);
          locationName = rev.displayName || `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
        }
        const plan = await evaluateMapAiDecision({
          env,
          lat,
          lng,
          locationName,
          localHour,
          localMinute,
          preferences: body.preferences || {},
          places,
          assignedActivities: Array.isArray(body.activities) && body.activities.length ? body.activities : savedActivities,
          userQuestion: body.userQuestion || "",
        });
        return json(plan);
      }

      // -------- On-the-Spot Decision Engine + Assigned Activities --------
      if ((m === "GET" || m === "POST") && p === "/api/decisions/live") {
        const src = m === "POST" ? await readJsonBody(request) : Object.fromEntries(url.searchParams.entries());
        const monuments = (await env.DB.prepare("SELECT * FROM monuments").all()).results.map(formatMonumentRow);
        let userRow = null;
        let savedActivities = [];
        const authUser = await getAuthUser(request, env);
        if (authUser) {
          userRow = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(authUser.sub).first();
          savedActivities = (await env.DB.prepare("SELECT * FROM user_activities WHERE user_id = ? AND status != 'completed' ORDER BY created_at ASC").bind(authUser.sub).all()).results.map(formatActivityRow);
        }
        const reqActs = Array.isArray(src.activities) ? src.activities : savedActivities;
        const evalRes = evaluateVisitorLiveDecisions(await loadPublicState(env), {
          lat: src.lat, lng: src.lng, localHour: src.hour ?? src.localHour, localMinute: src.minute ?? src.localMinute,
          availableMinutes: src.availableMinutes, locationLabel: src.locationLabel,
          accessibilityNeeds: src.accessibilityNeeds || userRow?.accessibility_needs || "none",
          activities: reqActs, monuments,
        });
        return json({ ok: true, ...evalRes, activities: savedActivities });
      }

      if (m === "GET" && p === "/api/activities") {
        const auth = await requireRoles(request, env, null);
        if (!auth.ok) return auth.response;
        const includeAll = url.searchParams.get("all") === "true" && AUTHORITY_ROLES.includes(auth.user.role);
        const rows = includeAll
          ? (await env.DB.prepare("SELECT * FROM user_activities ORDER BY created_at DESC LIMIT 80").all()).results
          : (await env.DB.prepare("SELECT * FROM user_activities WHERE user_id = ? ORDER BY created_at DESC").bind(auth.user.sub).all()).results;
        return json({ ok: true, activities: rows.map(formatActivityRow) });
      }

      if (m === "POST" && p === "/api/activities") {
        const auth = await requireRoles(request, env, null);
        if (!auth.ok) return auth.response;
        const { title, category = "custom", durationMin = 30, preferredPeriod = "mid_break", scheduledTime = null, locationName = null, lat = null, lng = null, zoneId = null, assignedTo = null, notes = null } = await readJsonBody(request);
        if (!title || String(title).trim().length < 2) return sendError(400, "HP_ERR_VALIDATION", "Activity title is required");
        const id = `ACT-${crypto.randomUUID().slice(0, 8)}`;
        const now = new Date().toISOString();
        const safeAssign = AUTHORITY_ROLES.includes(auth.user.role) && assignedTo ? String(assignedTo).trim().slice(0, 80) : null;
        await env.DB.prepare(
          `INSERT INTO user_activities (id, user_id, title, category, duration_min, preferred_period, scheduled_time, location_name, lat, lng, zone_id, assigned_to, notes, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'planned', ?)`
        ).bind(
          id, auth.user.sub, String(title).trim().slice(0, 100), String(category).trim().slice(0, 32) || "custom",
          Math.max(5, Math.min(360, Number(durationMin || 30))),
          ["before_visit", "mid_break", "after_visit", "flexible"].includes(preferredPeriod) ? preferredPeriod : "mid_break",
          scheduledTime ? String(scheduledTime).slice(0, 16) : null,
          locationName ? String(locationName).trim().slice(0, 80) : null,
          Number.isFinite(Number(lat)) ? Number(lat) : null, Number.isFinite(Number(lng)) ? Number(lng) : null,
          zoneId ? String(zoneId).slice(0, 50) : null, safeAssign, notes ? String(notes).trim().slice(0, 200) : null, now
        ).run();
        const created = formatActivityRow(await env.DB.prepare("SELECT * FROM user_activities WHERE id = ?").bind(id).first());
        return json({ ok: true, activity: created }, 201);
      }

      if ((m === "PATCH" || m === "DELETE") && p.startsWith("/api/activities/")) {
        const auth = await requireRoles(request, env, null);
        if (!auth.ok) return auth.response;
        const actId = decodeURIComponent(p.slice("/api/activities/".length));
        const existing = await env.DB.prepare("SELECT * FROM user_activities WHERE id = ?").bind(actId).first();
        if (!existing) return sendError(404, "HP_ERR_NOT_FOUND", "Activity not found");
        if (existing.user_id !== auth.user.sub && !AUTHORITY_ROLES.includes(auth.user.role)) {
          return sendError(403, "HP_ERR_FORBIDDEN", "Cannot modify another user's activity");
        }
        if (m === "DELETE") {
          await env.DB.prepare("DELETE FROM user_activities WHERE id = ?").bind(actId).run();
          return json({ ok: true, deletedId: actId });
        }
        const { status, title, durationMin, preferredPeriod, notes } = await readJsonBody(request);
        const nextStatus = ["planned", "in_progress", "completed", "cancelled"].includes(status) ? status : existing.status;
        const nextTitle = typeof title === "string" && title.trim() ? title.trim().slice(0, 100) : existing.title;
        const nextDur = durationMin != null ? Math.max(5, Math.min(360, Number(durationMin))) : existing.duration_min;
        const nextPeriod = ["before_visit", "mid_break", "after_visit", "flexible"].includes(preferredPeriod) ? preferredPeriod : existing.preferred_period;
        const nextNotes = typeof notes === "string" ? notes.trim().slice(0, 200) : existing.notes;
        await env.DB.prepare("UPDATE user_activities SET status = ?, title = ?, duration_min = ?, preferred_period = ?, notes = ? WHERE id = ?")
          .bind(nextStatus, nextTitle, nextDur, nextPeriod, nextNotes, actId).run();
        const updated = formatActivityRow(await env.DB.prepare("SELECT * FROM user_activities WHERE id = ?").bind(actId).first());
        return json({ ok: true, activity: updated });
      }

      if (m === "GET" && p === "/api/admin/decisions") {
        const auth = await requireRoles(request, env, AUTHORITY_ROLES);
        if (!auth.ok) return auth.response;
        return json({ ok: true, ...evaluateAdminDecisions(await loadPublicState(env)) });
      }

      if (m === "POST" && p === "/api/admin/decisions/apply") {
        const auth = await requireRoles(request, env, AUTHORITY_ROLES);
        if (!auth.ok) return auth.response;
        const { actionType, actionPayload = {}, decisionId = "manual" } = await readJsonBody(request);
        if (!actionType) return sendError(400, "HP_ERR_VALIDATION", "actionType is required");
        if (["engage_recovery_lock", "release_recovery_lock", "activate_dispersal_diversion"].includes(actionType)) {
          const step = await requireAdminStepUp(request, env, auth.user);
          if (!step.ok) return step.response;
        }
        let summary = "Operational decision executed";
        if (actionType === "engage_recovery_lock" || actionType === "release_recovery_lock") {
          const z = await env.DB.prepare("SELECT * FROM zones WHERE id = ?").bind(actionPayload.zoneId).first();
          if (!z) return sendError(404, "HP_ERR_UNKNOWN_ZONE", "Target zone not found");
          const lock = actionType === "engage_recovery_lock";
          const newStress = !lock && z.stress_score >= (z.critical_threshold || 85) ? 58 : z.stress_score;
          await env.DB.prepare("UPDATE zones SET recovery_locked = ?, lock_until = ?, stress_score = ?, updated_at = ? WHERE id = ?").bind(lock ? 1 : 0, lock ? new Date(Date.now() + 1800_000).toISOString() : null, newStress, new Date().toISOString(), z.id).run();
          summary = `${z.name} ${lock ? "locked for recovery" : "reopened"}`;
        } else if (actionType === "activate_dispersal_diversion") {
          const fromZ = await env.DB.prepare("SELECT * FROM zones WHERE id = ?").bind(actionPayload.fromZoneId).first();
          const toZ = await env.DB.prepare("SELECT * FROM zones WHERE id = ?").bind(actionPayload.toZoneId).first();
          if (fromZ && toZ && fromZ.occupancy > 5) {
            const shift = Math.min(8, fromZ.occupancy);
            await env.DB.batch([
              env.DB.prepare("UPDATE zones SET occupancy = MAX(0, occupancy - ?), stress_score = MAX(20, stress_score - 10) WHERE id = ?").bind(shift, fromZ.id),
              env.DB.prepare("UPDATE zones SET occupancy = occupancy + ? WHERE id = ?").bind(shift, toZ.id),
            ]);
            summary = `Diverted ${shift} queued visitors from ${fromZ.name} to ${toZ.name}`;
          } else {
            summary = "Dispersal advisory published";
          }
        } else if (actionType === "dispatch_security_sos") {
          await env.DB.prepare("UPDATE sos_alerts SET status = 'dispatched', assigned_officer_id = ? WHERE id = ?").bind(auth.user.sub, actionPayload.alertId).run();
          summary = `Security dispatched to ${actionPayload.alertId}`;
        } else if (actionType === "advance_photo_queue") {
          const sp = await env.DB.prepare("SELECT * FROM photo_spots WHERE id = ?").bind(actionPayload.spotId).first();
          if (sp) {
            const q = JSON.parse(sp.queue_json || "[]");
            const next = q.shift() || null;
            await env.DB.prepare("UPDATE photo_spots SET active_json = ?, queue_json = ? WHERE id = ?").bind(JSON.stringify(next ? { visitor: next, expiresAt: new Date(Date.now() + 90_000).toISOString() } : null), JSON.stringify(q), sp.id).run();
            summary = `Advanced photo queue at ${sp.name}`;
          }
        } else if (actionType === "assign_maintenance_triage") {
          await env.DB.prepare("UPDATE damage_reports SET status = 'in_progress', assigned_to = ? WHERE id = ?").bind(actionPayload.assignedTo || auth.user.name, actionPayload.reportId).run();
          summary = `Assigned crew to ${actionPayload.reportId}`;
        } else {
          summary = "Hourly heritage operations check logged";
        }
        await writeAuditLog(env, { actorUserId: auth.user.sub, actorRole: auth.user.role, action: "decision_executed", targetType: "decision", targetId: String(decisionId), details: { actionType, summary } });
        broadcastEvent(env, ctx, "decision_applied", { decisionId, actionType, summary });
        const st = await loadPublicState(env);
        return json({ ok: true, summary, updatedDecisions: evaluateAdminDecisions(st), state: st });
      }

      // -------- Hardware Telemetry, Nodes, Zones & Flow --------
      if (m === "GET" && p === "/api/nodes") {
        const auth = await requireRoles(request, env, AUTHORITY_ROLES);
        if (!auth.ok) return auth.response;
        const st = await loadPublicState(env);
        return json({ ok: true, nodes: st.nodes });
      }

      if (m === "POST" && (p === "/api/telemetry" || p === "/api/nodes/register" || p.startsWith("/api/nodes/"))) {
        const body = await readJsonBody(request);
        const now = new Date().toISOString();
        const zoneId = body.zoneId || "inner-sanctum";
        const zRow = await env.DB.prepare("SELECT * FROM zones WHERE id = ?").bind(zoneId).first();
        if (!zRow) return sendError(404, "HP_ERR_UNKNOWN_ZONE", `Unknown zoneId: ${zoneId}`);

        if (p === "/api/telemetry") {
          const s = body.sensors && typeof body.sensors === "object" ? body.sensors : body;
          const zObj = formatZoneRow(zRow);
          if (typeof s.occupancy === "number") zObj.occupancy = Math.max(0, Math.round(s.occupancy));
          if (typeof s.temperatureC === "number") zObj.temperatureC = Number(s.temperatureC.toFixed(1));
          if (typeof s.humidityPct === "number") zObj.humidityPct = Number(s.humidityPct.toFixed(1));
          if (typeof s.co2Ppm === "number") zObj.co2Ppm = Math.round(s.co2Ppm);
          if (typeof s.noiseDb === "number") zObj.noiseDb = Number(s.noiseDb.toFixed(1));
          if (typeof s.vibrationG === "number") zObj.vibrationG = Number(s.vibrationG.toFixed(3));
          zObj.stressScore = calculateStressScore(zObj);
          if (zObj.stressScore >= (zObj.criticalThreshold || 85) && !zObj.recoveryLocked) {
            zObj.recoveryLocked = true;
            zObj.lockUntil = new Date(Date.now() + 1800_000).toISOString();
          }
          await env.DB.batch([
            env.DB.prepare("UPDATE zones SET occupancy = ?, temp_c = ?, humidity_pct = ?, co2_ppm = ?, noise_db = ?, vibration_g = ?, stress_score = ?, recovery_locked = ?, lock_until = ?, updated_at = ? WHERE id = ?")
              .bind(zObj.occupancy, zObj.temperatureC, zObj.humidityPct, zObj.co2Ppm, zObj.noiseDb, zObj.vibrationG, zObj.stressScore, zObj.recoveryLocked ? 1 : 0, zObj.lockUntil, now, zObj.id),
            env.DB.prepare("UPDATE nodes SET status = 'online', last_seen_at = ?, packet_count = packet_count + 1 WHERE node_id = ?").bind(now, body.nodeId || zRow.node_id),
            env.DB.prepare("INSERT INTO telemetry_history (zone_id, occupancy, stress_score, temp_c, humidity_pct, co2_ppm, noise_db, vibration_g, simulated, recorded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
              .bind(zObj.id, zObj.occupancy, zObj.stressScore, zObj.temperatureC, zObj.humidityPct, zObj.co2Ppm, zObj.noiseDb, zObj.vibrationG, body.simulated ? 1 : 0, now),
          ]);
          broadcastEvent(env, ctx, "telemetry", { zoneId: zObj.id, stressScore: zObj.stressScore });
          return json({ ok: true, protocol: PROTOCOL_VERSIONS.hardware, zone: zObj, directives: { recoveryLocked: zObj.recoveryLocked, lockLed: zObj.recoveryLocked, assignedExitName: zObj.exitGate.name } });
        }
        await env.DB.prepare("UPDATE nodes SET status = 'online', last_seen_at = ? WHERE zone_id = ?").bind(now, zRow.id).run();
        return json({ ok: true, protocol: PROTOCOL_VERSIONS.hardware, registered: true });
      }

      if (m === "POST" && p === "/api/ble/localize") {
        const { readings = [] } = await readJsonBody(request);
        const st = await loadPublicState(env);
        const sorted = [...readings].sort((a, b) => (b.rssi || -99) - (a.rssi || -99));
        const matched = sorted.length ? st.zones.find((z) => z.bleMinor === Number(sorted[0].minor)) : null;
        const zone = matched || st.zones[1] || st.zones[0];
        return json({ ok: true, zoneId: zone.id, zoneName: zone.name, bleMinor: zone.bleMinor });
      }

      const lockMatch = p.match(/^\/api\/zones\/([^/]+)\/recovery-lock$/);
      if (m === "POST" && lockMatch) {
        const auth = await requireRoles(request, env, [ROLES.ADMIN, ROLES.CONSERVATION]);
        if (!auth.ok) return auth.response;
        const step = await requireAdminStepUp(request, env, auth.user);
        if (!step.ok) return step.response;
        const z = await env.DB.prepare("SELECT * FROM zones WHERE id = ?").bind(lockMatch[1]).first();
        if (!z) return sendError(404, "HP_ERR_UNKNOWN_ZONE", "Zone not found");
        const { locked, note = "" } = await readJsonBody(request);
        const isLocked = Boolean(locked);
        const newStress = !isLocked && z.stress_score >= (z.critical_threshold || 85) ? 62 : z.stress_score;
        await env.DB.prepare("UPDATE zones SET recovery_locked = ?, lock_until = ?, stress_score = ?, updated_at = ? WHERE id = ?")
          .bind(isLocked ? 1 : 0, isLocked ? new Date(Date.now() + 1800_000).toISOString() : null, newStress, new Date().toISOString(), z.id).run();
        await writeAuditLog(env, { actorUserId: auth.user.sub, actorRole: auth.user.role, action: isLocked ? "engage_recovery_lock" : "release_recovery_lock", targetType: "zone", targetId: z.id, details: { note } });
        broadcastEvent(env, ctx, "zone_lock", { zoneId: z.id, recoveryLocked: isLocked });
        return json({ ok: true, zone: formatZoneRow(await env.DB.prepare("SELECT * FROM zones WHERE id = ?").bind(z.id).first()) });
      }

      const quietMatch = p.match(/^\/api\/zones\/([^/]+)\/quiet-path$/);
      if (m === "GET" && quietMatch) {
        const st = await loadPublicState(env);
        return json({ currentZoneId: quietMatch[1], recommendations: recommendQuietPaths(st.zones, quietMatch[1]) });
      }

      if (m === "POST" && p === "/api/simulate/flow") {
        const auth = await requireRoles(request, env, AUTHORITY_ROLES);
        if (!auth.ok) return auth.response;
        const st = await loadPublicState(env);
        return json({ ...simulateFestivalFlow(st.zones, await readJsonBody(request)), simulated: true });
      }

      if (m === "GET" && p === "/api/evacuation/dispersal") {
        const st = await loadPublicState(env);
        const closed = (url.searchParams.get("closed") || "").split(",").filter(Boolean);
        return json({ closedExitIds: closed, routes: computeDispersalRoutes(st.zones, closed) });
      }

      // -------- Photo Chokepoint, Damage Triage & SOS --------
      const photoJoinMatch = p.match(/^\/api\/photo-queue\/([^/]+)\/join$/);
      if (m === "POST" && photoJoinMatch) {
        const sp = await env.DB.prepare("SELECT * FROM photo_spots WHERE id = ?").bind(photoJoinMatch[1]).first();
        if (!sp) return sendError(404, "HP_ERR_NOT_FOUND", "Photo spot not found");
        const { visitorName } = await readJsonBody(request);
        const q = JSON.parse(sp.queue_json || "[]");
        const label = visitorName || `Visitor-${q.length + 1}`;
        q.push(label);
        await env.DB.prepare("UPDATE photo_spots SET queue_json = ? WHERE id = ?").bind(JSON.stringify(q), sp.id).run();
        broadcastEvent(env, ctx, "photo_queue", { spotId: sp.id });
        return json({ ok: true, position: q.length, spot: { ...sp, queue: q } });
      }

      const photoAdvMatch = p.match(/^\/api\/photo-queue\/([^/]+)\/advance$/);
      if (m === "POST" && photoAdvMatch) {
        const auth = await requireRoles(request, env, AUTHORITY_ROLES);
        if (!auth.ok) return auth.response;
        const sp = await env.DB.prepare("SELECT * FROM photo_spots WHERE id = ?").bind(photoAdvMatch[1]).first();
        if (!sp) return sendError(404, "HP_ERR_NOT_FOUND", "Photo spot not found");
        const q = JSON.parse(sp.queue_json || "[]");
        const next = q.shift() || null;
        const active = next ? { visitor: next, expiresAt: new Date(Date.now() + 90_000).toISOString() } : null;
        await env.DB.prepare("UPDATE photo_spots SET active_json = ?, queue_json = ? WHERE id = ?").bind(JSON.stringify(active), JSON.stringify(q), sp.id).run();
        broadcastEvent(env, ctx, "photo_queue", { spotId: sp.id });
        return json({ ok: true, spot: { id: sp.id, name: sp.name, active, queue: q } });
      }

      if (m === "POST" && p === "/api/damage-reports") {
        const body = await readJsonBody(request);
        const authUser = await getAuthUser(request, env);
        const { zoneId = "inner-sanctum", description = "", photoHint, photoDataUrl, photoBase64, category: explicitCat, severity: explicitSev } = body;
        const triaged = triageDamageReport({ zoneId, description, photoHint });
        if (explicitCat && typeof explicitCat === "string") triaged.category = explicitCat.trim().slice(0, 64);
        if (["low", "medium", "high", "critical"].includes(explicitSev)) triaged.severity = explicitSev;
        const rawPhoto = typeof photoDataUrl === "string" && photoDataUrl.trim()
          ? photoDataUrl.trim()
          : (typeof photoBase64 === "string" && photoBase64.trim() ? photoBase64.trim() : "");
        const imageDataUrl = rawPhoto
          ? (rawPhoto.startsWith("data:image/") ? rawPhoto : `data:image/jpeg;base64,${rawPhoto}`).slice(0, 350000)
          : null;
        const storedPhoto = imageDataUrl || photoHint || null;

        if (!imageDataUrl) {
          const existing = await env.DB.prepare("SELECT * FROM damage_reports WHERE zone_id = ? AND category = ? AND status != 'resolved' LIMIT 1").bind(zoneId, triaged.category).first();
          if (existing) {
            await env.DB.prepare("UPDATE damage_reports SET report_count = report_count + 1, severity = CASE WHEN ? = 'critical' THEN 'critical' ELSE severity END, updated_at = ? WHERE id = ?")
              .bind(triaged.severity, new Date().toISOString(), existing.id).run();
            const updated = await env.DB.prepare("SELECT * FROM damage_reports WHERE id = ?").bind(existing.id).first();
            const dedupTicket = {
              id: updated.id, zoneId: updated.zone_id, userId: updated.reporter_user_id || null, category: updated.category, severity: updated.severity,
              description: updated.description, photoHint: updated.photo_hint,
              hasPhoto: Boolean(updated.photo_hint && updated.photo_hint.startsWith("data:image/")),
              photoDataUrl: updated.photo_hint && updated.photo_hint.startsWith("data:image/") ? updated.photo_hint : undefined,
              reportCount: updated.report_count, status: updated.status, createdAt: updated.created_at,
            };
            await broadcastEventNow(env, "damage_report", { reportId: existing.id, ticket: dedupTicket });
            return json({ ok: true, deduplicated: true, ticket: dedupTicket });
          }
        }

        const id = `DMG-${100 + Math.floor(Math.random() * 899)}`;
        const now = new Date().toISOString();
        const reporterUserId = authUser?.sub || null;
        await env.DB.prepare("INSERT INTO damage_reports (id, zone_id, reporter_user_id, category, severity, description, photo_hint, report_count, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'open', ?)")
          .bind(id, zoneId, reporterUserId, triaged.category, triaged.severity, String(description).slice(0, 300), storedPhoto, now).run();
        const ticket = {
          id, zoneId, userId: reporterUserId, ...triaged, description: String(description).slice(0, 300),
          photoHint: storedPhoto, hasPhoto: Boolean(imageDataUrl),
          photoDataUrl: imageDataUrl || undefined, reportCount: 1, status: "open", createdAt: now,
        };
        await broadcastEventNow(env, "damage_report", { reportId: id, ticket });
        return json({ ok: true, deduplicated: false, ticket }, 201);
      }

      const dmgPatchMatch = p.match(/^\/api\/damage-reports\/([^/]+)$/);
      if (m === "PATCH" && dmgPatchMatch) {
        const auth = await requireRoles(request, env, [ROLES.ADMIN, ROLES.CONSERVATION, ROLES.MAINTENANCE]);
        if (!auth.ok) return auth.response;
        const { status = "resolved", assignedTo, assignedOfficerId } = await readJsonBody(request);
        const assignee = assignedTo ?? assignedOfficerId ?? null;
        await env.DB.prepare("UPDATE damage_reports SET status = ?, assigned_to = COALESCE(?, assigned_to), updated_at = ? WHERE id = ?").bind(status, assignee, new Date().toISOString(), dmgPatchMatch[1]).run();
        await writeAuditLog(env, { actorUserId: auth.user.sub, actorRole: auth.user.role, action: "update_damage_report", targetType: "damage_report", targetId: dmgPatchMatch[1], details: { status, assignee } });
        await broadcastEventNow(env, "damage_report", { reportId: dmgPatchMatch[1], status });
        return json({ ok: true, id: dmgPatchMatch[1], status, assignedTo: assignee });
      }

      if (m === "DELETE" && dmgPatchMatch) {
        const auth = await requireRoles(request, env, null);
        if (!auth.ok) return auth.response;
        const dmgId = dmgPatchMatch[1];
        const existing = await env.DB.prepare("SELECT * FROM damage_reports WHERE id = ?").bind(dmgId).first();
        if (!existing) return sendError(404, "HP_ERR_NOT_FOUND", "Damage report not found");
        const isAuthority = AUTHORITY_ROLES.includes(auth.user.role);
        const ownsByUserId = existing.reporter_user_id && existing.reporter_user_id === auth.user.sub;
        if (!isAuthority && !ownsByUserId) {
          await writeAuditLog(env, { actorUserId: auth.user.sub, actorRole: auth.user.role, action: "rbac_denied", targetType: "damage_report", targetId: dmgId });
          return sendError(403, "HP_ERR_FORBIDDEN", "You may only delete your own damage report.");
        }
        await env.DB.prepare("DELETE FROM damage_reports WHERE id = ?").bind(dmgId).run();
        await writeAuditLog(env, {
          actorUserId: auth.user.sub,
          actorRole: auth.user.role,
          action: "delete_damage_report",
          targetType: "damage_report",
          targetId: dmgId,
          details: { zoneId: existing.zone_id, ownerUserId: existing.reporter_user_id || null },
        });
        await broadcastEventNow(env, "damage_deleted", { reportId: dmgId, zoneId: existing.zone_id });
        return json({ ok: true, deletedId: dmgId });
      }

      if (m === "POST" && (p === "/api/sos" || p === "/api/sms/inbound")) {
        const body = await readJsonBody(request);
        const authUser = await getAuthUser(request, env);
        const explicitLocation = String(body.locationName || body.zoneLabel || "").trim();
        const candidateZoneId = String(body.zoneId || "").trim();
        const z = candidateZoneId ? await env.DB.prepare("SELECT * FROM zones WHERE id = ?").bind(candidateZoneId).first() : null;
        const lat = Number(body.coords?.lat);
        const lng = Number(body.coords?.lng);
        const hasCoords = Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);
        const nearMatchedZone =
          Boolean(z) &&
          (!hasCoords || (Math.abs(lat - 10.7828) <= 0.03 && Math.abs(lng - 79.1318) <= 0.03));
        const isCampusAlert = Boolean(nearMatchedZone && (!explicitLocation || z.id === explicitLocation));
        const finalZoneId = isCampusAlert ? z.id : (explicitLocation || candidateZoneId || (hasCoords ? `GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})` : "Live Location")).slice(0, 96);
        const id = `SOS-${900 + Math.floor(Math.random() * 999)}`;
        const now = new Date().toISOString();
        const exitName = isCampusAlert
          ? z?.exit_gate_name || "North Main Gate"
          : hasCoords
          ? `Nearby Help / 112 (${lat.toFixed(4)}, ${lng.toFixed(4)})`
          : `Nearby Help / 112 (${finalZoneId})`;
        const alertObj = {
          id,
          zoneId: finalZoneId,
          locationName: explicitLocation || (isCampusAlert ? z.name : finalZoneId),
          userId: authUser?.sub || null,
          source: body.source || "mobile_app_gps",
          visitorName: body.visitorName || "Visitor",
          message: body.message || `Emergency SOS from ${finalZoneId}`,
          status: "dispatched",
          assignedExit: exitName,
          deliveryConfirmed: true,
          createdAt: now,
        };
        await env.DB.prepare("INSERT INTO sos_alerts (id, zone_id, user_id, source, visitor_name, message, status, assigned_exit, delivery_confirmed, lat, lng, created_at) VALUES (?, ?, ?, ?, ?, ?, 'dispatched', ?, 1, ?, ?, ?)")
          .bind(id, alertObj.zoneId, alertObj.userId, alertObj.source, alertObj.visitorName, alertObj.message, exitName, hasCoords ? lat : null, hasCoords ? lng : null, now).run();
        await broadcastEventNow(env, "sos", { alertId: id, zoneId: alertObj.zoneId, alert: alertObj });
        return json({ ok: true, deliveryConfirmed: true, alert: alertObj }, 201);
      }

      const sosPatchMatch = p.match(/^\/api\/sos\/([^/]+)$/);
      if (m === "PATCH" && sosPatchMatch) {
        const auth = await requireRoles(request, env, [ROLES.ADMIN, ROLES.SECURITY, ROLES.MAINTENANCE]);
        if (!auth.ok) return auth.response;
        const { status = "resolved", assignedOfficerId, note } = await readJsonBody(request);
        const officer = assignedOfficerId || auth.user.sub;
        await env.DB.prepare("UPDATE sos_alerts SET status = ?, assigned_officer_id = ?, resolved_at = ? WHERE id = ?").bind(status, officer, status === "resolved" ? new Date().toISOString() : null, sosPatchMatch[1]).run();
        await writeAuditLog(env, { actorUserId: auth.user.sub, actorRole: auth.user.role, action: "update_sos", targetType: "sos", targetId: sosPatchMatch[1], details: { status, officer, note } });
        await broadcastEventNow(env, "sos_update", { alertId: sosPatchMatch[1], status });
        return json({ ok: true, id: sosPatchMatch[1], status, assignedOfficerId: officer });
      }

      if (m === "DELETE" && sosPatchMatch) {
        const auth = await requireRoles(request, env, null);
        if (!auth.ok) return auth.response;
        const sosId = sosPatchMatch[1];
        const existing = await env.DB.prepare("SELECT * FROM sos_alerts WHERE id = ?").bind(sosId).first();
        if (!existing) return sendError(404, "HP_ERR_NOT_FOUND", "SOS alert not found");
        const isAuthority = AUTHORITY_ROLES.includes(auth.user.role);
        const ownsByUserId = existing.user_id && existing.user_id === auth.user.sub;
        let ownsLegacyByName = false;
        if (!existing.user_id && existing.visitor_name) {
          const caller = await env.DB.prepare("SELECT name FROM users WHERE id = ?").bind(auth.user.sub).first();
          if (caller?.name && caller.name.trim().toLowerCase() === String(existing.visitor_name).trim().toLowerCase()) {
            ownsLegacyByName = true;
          }
        }
        if (!isAuthority && !ownsByUserId && !ownsLegacyByName) {
          await writeAuditLog(env, { actorUserId: auth.user.sub, actorRole: auth.user.role, action: "rbac_denied", targetType: "sos", targetId: sosId });
          return sendError(403, "HP_ERR_FORBIDDEN", "You may only delete your own SOS request.");
        }
        await env.DB.prepare("DELETE FROM sos_alerts WHERE id = ?").bind(sosId).run();
        await writeAuditLog(env, {
          actorUserId: auth.user.sub,
          actorRole: auth.user.role,
          action: "delete_sos",
          targetType: "sos",
          targetId: sosId,
          details: { zoneId: existing.zone_id, ownerUserId: existing.user_id || null },
        });
        await broadcastEventNow(env, "sos_deleted", { alertId: sosId, zoneId: existing.zone_id });
        return json({ ok: true, deletedId: sosId });
      }

      // -------- Artisans, Fact-Check, Fair Fare & Admin Controls --------
      if (m === "GET" && p === "/api/artisans") {
        const st = await loadPublicState(env);
        const list = await Promise.all(st.artisans.map(async (a) => ({ ...a, sampleToken: await signArtisanPayload(a.id, "GI-2026", env) })));
        return json({ artisans: list });
      }

      if (m === "POST" && p === "/api/artisans/verify") {
        const { token } = await readJsonBody(request);
        const st = await loadPublicState(env);
        return json(await verifyArtisanToken(token, st.artisans, env));
      }

      if (m === "POST" && p === "/api/fact-check") {
        const { claim = "" } = await readJsonBody(request);
        const low = String(claim).toLowerCase();
        const st = await loadPublicState(env);
        const matched = st.verifiedFacts.find((f) => low.includes("gold") || low.includes("vip") ? f.claim.toLowerCase().includes("gold") === low.includes("gold") : false);
        if (matched) return json(matched);
        return json({ verdict: "UNVERIFIED", officialFact: "No ASI archive record confirms that claim. Ask at the official ASI counter inside North Main Gate." });
      }

      if (m === "GET" && p === "/api/fair-fare") {
        const km = Math.max(0.5, Number(url.searchParams.get("distanceKm") || 4));
        const mode = url.searchParams.get("mode") || "auto";
        const minInr = mode === "guide" ? 600 : Math.round(35 + km * 18);
        const maxInr = mode === "guide" ? 1200 : Math.round(50 + km * 25);
        return json({ mode, distanceKm: km, fairRangeInr: `Rs ${minInr} – Rs ${maxInr}` });
      }

      if (m === "GET" && p === "/api/admin/analytics") {
        const auth = await requireRoles(request, env, AUTHORITY_ROLES);
        if (!auth.ok) return auth.response;
        const [hist, tkt, dmg, sos] = await env.DB.batch([
          env.DB.prepare("SELECT zone_id, occupancy, stress_score, temp_c, humidity_pct, co2_ppm, recorded_at FROM telemetry_history ORDER BY id DESC LIMIT 40"),
          env.DB.prepare("SELECT COUNT(*) AS cnt FROM tickets"),
          env.DB.prepare("SELECT status, COUNT(*) AS cnt FROM damage_reports GROUP BY status"),
          env.DB.prepare("SELECT status, COUNT(*) AS cnt FROM sos_alerts GROUP BY status"),
        ]);
        return json({ ok: true, telemetryHistory: hist.results, ticketsTotal: tkt.results[0]?.cnt || 0, damageByStatus: dmg.results, sosByStatus: sos.results });
      }

      if (m === "GET" && p === "/api/admin/analytics/export") {
        const auth = await requireRoles(request, env, AUTHORITY_ROLES);
        if (!auth.ok) return auth.response;
        const rows = (await env.DB.prepare("SELECT zone_id, occupancy, stress_score, temp_c, humidity_pct, co2_ppm, recorded_at FROM telemetry_history ORDER BY id DESC LIMIT 200").all()).results;
        const lines = ["zone_id,occupancy,stress_score,temp_c,humidity_pct,co2_ppm,recorded_at", ...rows.map((r) => `${r.zone_id},${r.occupancy},${r.stress_score},${r.temp_c},${r.humidity_pct},${r.co2_ppm},${r.recorded_at}`)];
        return new Response(lines.join("\n"), {
          status: 200,
          headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="heritagepulse-analytics.csv"', ...CORS_HEADERS },
        });
      }

      if (m === "GET" && p === "/api/admin/users") {
        const auth = await requireRoles(request, env, [ROLES.ADMIN]);
        if (!auth.ok) return auth.response;
        const users = (await env.DB.prepare("SELECT * FROM users ORDER BY created_at DESC").all()).results.map(formatUserRow);
        return json({ ok: true, users });
      }

      const rolePatchMatch = p.match(/^\/api\/admin\/users\/([^/]+)\/role$/);
      if (m === "PATCH" && rolePatchMatch) {
        const auth = await requireRoles(request, env, [ROLES.ADMIN]);
        if (!auth.ok) return auth.response;
        const step = await requireAdminStepUp(request, env, auth.user);
        if (!step.ok) return step.response;
        const { role } = await readJsonBody(request);
        if (!Object.values(ROLES).includes(role)) return sendError(400, "HP_ERR_VALIDATION", "Invalid role");
        await env.DB.prepare("UPDATE users SET role = ? WHERE id = ?").bind(role, rolePatchMatch[1]).run();
        await writeAuditLog(env, { actorUserId: auth.user.sub, actorRole: auth.user.role, action: "change_user_role", targetType: "user", targetId: rolePatchMatch[1], details: { role } });
        return json({ ok: true, user: formatUserRow(await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(rolePatchMatch[1]).first()) });
      }

      if (m === "POST" && p === "/api/admin/artisans/sign") {
        const auth = await requireRoles(request, env, [ROLES.ADMIN, ROLES.CONSERVATION]);
        if (!auth.ok) return auth.response;
        const { artisanId = "ART-01", batchCode = "GI-2026" } = await readJsonBody(request);
        const token = await signArtisanPayload(artisanId, String(batchCode).slice(0, 24), env);
        return json({ ok: true, artisanId, token, uri: `heritagepulse://artisan/${token}` });
      }

      const threshMatch = p.match(/^\/api\/admin\/zones\/([^/]+)\/thresholds$/);
      if (m === "PATCH" && threshMatch) {
        const auth = await requireRoles(request, env, [ROLES.ADMIN, ROLES.CONSERVATION]);
        if (!auth.ok) return auth.response;
        const step = await requireAdminStepUp(request, env, auth.user);
        if (!step.ok) return step.response;
        const z = await env.DB.prepare("SELECT * FROM zones WHERE id = ?").bind(threshMatch[1]).first();
        if (!z) return sendError(404, "HP_ERR_UNKNOWN_ZONE", "Zone not found");
        const { warningThreshold, criticalThreshold, capacity } = await readJsonBody(request);
        const w = Number.isFinite(Number(warningThreshold)) ? Math.round(Number(warningThreshold)) : z.warning_threshold;
        const c = Number.isFinite(Number(criticalThreshold)) ? Math.round(Number(criticalThreshold)) : z.critical_threshold;
        const cap = Number.isFinite(Number(capacity)) ? Math.round(Number(capacity)) : z.capacity;
        await env.DB.prepare("UPDATE zones SET warning_threshold = ?, critical_threshold = ?, capacity = ?, updated_at = ? WHERE id = ?").bind(w, c, cap, new Date().toISOString(), z.id).run();
        await writeAuditLog(env, { actorUserId: auth.user.sub, actorRole: auth.user.role, action: "update_zone_thresholds", targetType: "zone", targetId: z.id, details: { warningThreshold: w, criticalThreshold: c, capacity: cap } });
        broadcastEvent(env, ctx, "zone_thresholds", { zoneId: z.id });
        return json({ ok: true, zone: formatZoneRow(await env.DB.prepare("SELECT * FROM zones WHERE id = ?").bind(z.id).first()) });
      }

      const flagArtMatch = p.match(/^\/api\/admin\/artisans\/([^/]+)\/flag$/);
      if (m === "PATCH" && flagArtMatch) {
        const auth = await requireRoles(request, env, [ROLES.ADMIN, ROLES.CONSERVATION]);
        if (!auth.ok) return auth.response;
        const { flagged, reason = null } = await readJsonBody(request);
        await env.DB.prepare("UPDATE artisans SET flagged = ?, flagged_reason = ? WHERE id = ?").bind(flagged ? 1 : 0, reason, flagArtMatch[1]).run();
        await writeAuditLog(env, { actorUserId: auth.user.sub, actorRole: auth.user.role, action: "flag_artisan", targetType: "artisan", targetId: flagArtMatch[1], details: { flagged: Boolean(flagged) } });
        return json({ ok: true, id: flagArtMatch[1], flagged: Boolean(flagged), flaggedReason: reason });
      }

      if (m === "GET" && p === "/api/admin/audit-logs") {
        const auth = await requireRoles(request, env, [ROLES.ADMIN]);
        if (!auth.ok) return auth.response;
        const logs = (await env.DB.prepare("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 60").all()).results.map((l) => ({
          id: l.id, actorUserId: l.actor_user_id, actorRole: l.actor_role, action: l.action, targetType: l.target_type, targetId: l.target_id, details: l.details_json ? JSON.parse(l.details_json) : {}, createdAt: l.created_at,
        }));
        return json({ ok: true, logs });
      }

      if (m === "GET" && p === "/api/admin/security-posture") {
        const auth = await requireRoles(request, env, [ROLES.ADMIN]);
        if (!auth.ok) return auth.response;
        const [d, a] = await env.DB.batch([
          env.DB.prepare("SELECT COUNT(*) AS c FROM audit_logs WHERE action IN ('rbac_denied', 'portal_access_denied', 'admin_stepup_failed', 'admin_stepup_denied')"),
          env.DB.prepare("SELECT COUNT(*) AS c FROM refresh_tokens WHERE revoked_at IS NULL"),
        ]);
        return json({
          ok: true,
          posture: {
            rbacEnforced: true,
            adminStepUpRequired: true,
            portalSeparationEnforced: true,
            demoModeEnabled: isDemoModeEnabled(env),
            hardwareHmacRequired: false,
            deniedAttemptsLogged: d.results[0]?.c || 0,
            activeRefreshSessions: a.results[0]?.c || 0,
          },
        });
      }

      // -------- Heritage QR Scanner, Multilingual Registry & Control Centre Ops --------
      if (m === "GET" && p === "/api/languages") {
        return json({ ok: true, count: SUPPORTED_LANGUAGES.length, languages: SUPPORTED_LANGUAGES });
      }

      if (m === "GET" && p === "/api/weather/live") {
        const lat = Number(url.searchParams.get("lat") ?? 10.7828);
        const lng = Number(url.searchParams.get("lng") ?? 79.1318);
        return json(await fetchLiveOpenMeteoWeather(lat, lng));
      }

      const buildWorkerQrRecord = async (recRow, preferredLang = "en") => {
        const rec = formatHeritageRecordRow(recRow);
        const trRes = await env.DB.prepare("SELECT * FROM heritage_translations WHERE record_id = ? ORDER BY updated_at DESC").bind(rec.id).all();
        const translations = trRes.results.map(formatHeritageTranslationRow);
        const langCode = getLanguageMeta(preferredLang).code;
        const activeTr = translations.find((t) => t.lang === langCode) || translations.find((t) => t.lang === "en") || translations[0] || null;
        const originalTr = translations.find((t) => t.lang === "ta") || translations.find((t) => t.lang === "en") || activeTr;
        const related = [];
        for (const rid of rec.relatedIds || []) {
          const rRow = await env.DB.prepare("SELECT * FROM heritage_qr_records WHERE id = ?").bind(rid).first();
          if (rRow) {
            const rTr = await env.DB.prepare("SELECT title, subtitle FROM heritage_translations WHERE record_id = ? AND lang IN (?, 'en') ORDER BY CASE WHEN lang = ? THEN 0 ELSE 1 END LIMIT 1").bind(rid, langCode, langCode).first();
            related.push({ id: rRow.id, qrCode: rRow.qr_code, city: rRow.city, title: rTr?.title || rRow.qr_code, subtitle: rTr?.subtitle || rRow.city, imageUrl: JSON.parse(rRow.image_urls_json || "[]")[0] || null });
          }
        }
        return {
          ...rec,
          requestedLang: langCode,
          isTranslatedFallback: activeTr ? activeTr.lang !== langCode : true,
          translation: activeTr,
          originalTranslation: originalTr,
          availableLanguages: translations.map((t) => ({ lang: t.lang, status: t.status, updatedAt: t.updatedAt })),
          translations,
          relatedSites: related,
        };
      };

      if (m === "GET" && p === "/api/heritage-qr") {
        const lang = url.searchParams.get("lang") || "en";
        const q = (url.searchParams.get("q") || "").trim().toLowerCase();
        const cat = (url.searchParams.get("category") || "").trim().toLowerCase();
        const rows = (await env.DB.prepare("SELECT * FROM heritage_qr_records ORDER BY scan_count DESC, updated_at DESC").all()).results;
        let list = await Promise.all(rows.map((r) => buildWorkerQrRecord(r, lang)));
        if (cat && cat !== "all") list = list.filter((x) => x.category === cat);
        if (q) {
          list = list.filter((x) => x.qrCode.toLowerCase().includes(q) || x.city.toLowerCase().includes(q) || (x.translation?.title || "").toLowerCase().includes(q));
        }
        return json({ ok: true, count: list.length, records: list });
      }

      if (m === "GET" && p === "/api/heritage-qr/scan") {
        const code = normalizeQrCodeInput(url.searchParams.get("code") || url.searchParams.get("qr") || url.searchParams.get("id") || "");
        const lang = getLanguageMeta(url.searchParams.get("lang") || "en").code;
        const source = (url.searchParams.get("source") || "camera").slice(0, 32);
        if (!code) return sendError(400, "HP_ERR_VALIDATION", "Valid QR code or Heritage ID required");
        const row = await env.DB.prepare("SELECT * FROM heritage_qr_records WHERE UPPER(qr_code) = ? OR UPPER(id) = ? LIMIT 1").bind(code, code).first();
        if (!row) return sendError(404, "HP_ERR_NOT_FOUND", `Invalid or unrecognized HeritagePulse QR code '${code}'.`);
        const authUser = await getAuthUser(request, env);
        const now = new Date().toISOString();
        await env.DB.batch([
          env.DB.prepare("UPDATE heritage_qr_records SET scan_count = scan_count + 1, updated_at = ? WHERE id = ?").bind(now, row.id),
          env.DB.prepare("INSERT INTO qr_scan_events (id, record_id, qr_code, lang, user_id, source, scanned_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(`QRS-${crypto.randomUUID().slice(0, 10)}`, row.id, row.qr_code, lang, authUser?.sub || null, source, now),
        ]);
        const updatedRow = await env.DB.prepare("SELECT * FROM heritage_qr_records WHERE id = ?").bind(row.id).first();
        return json({ ok: true, scannedCode: code, record: await buildWorkerQrRecord(updatedRow, lang) });
      }

      if (m === "POST" && p === "/api/heritage-qr/translate") {
        const { recordId, targetLang = "en" } = await readJsonBody(request);
        if (!recordId) return sendError(400, "HP_ERR_VALIDATION", "recordId is required");
        const langCode = getLanguageMeta(targetLang).code;
        const existing = await env.DB.prepare("SELECT * FROM heritage_translations WHERE record_id = ? AND lang = ?").bind(recordId, langCode).first();
        if (existing) return json({ ok: true, cached: true, translation: formatHeritageTranslationRow(existing) });
        const sourceRow = await env.DB.prepare("SELECT * FROM heritage_translations WHERE record_id = ? AND lang IN ('en', 'ta') ORDER BY CASE WHEN lang = 'en' THEN 0 ELSE 1 END LIMIT 1").bind(recordId).first();
        if (!sourceRow) return sendError(404, "HP_ERR_NOT_FOUND", "Source record translation not found");
        const translated = await translateHeritageWithAi({ env, sourceTranslation: formatHeritageTranslationRow(sourceRow), targetLang: langCode });
        const now = new Date().toISOString();
        const trId = `${recordId}:${langCode}`;
        const authUser = await getAuthUser(request, env);
        await env.DB.prepare(`
          INSERT OR REPLACE INTO heritage_translations (id, record_id, lang, title, subtitle, origin_history, timeline_json, architectural_significance, cultural_importance, interesting_facts_json, audio_script, preserved_terms_json, status, reviewer_id, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).bind(trId, recordId, langCode, translated.title, translated.subtitle, translated.originHistory, JSON.stringify(translated.timeline || []), translated.architecturalSignificance, translated.culturalImportance, JSON.stringify(translated.interestingFacts || []), translated.audioScript, JSON.stringify(translated.preservedTerms || []), translated.status, authUser?.sub || null, now).run();
        const saved = await env.DB.prepare("SELECT * FROM heritage_translations WHERE id = ?").bind(trId).first();
        return json({ ok: true, cached: false, translatedByAi: Boolean(translated.translatedByAi), translation: formatHeritageTranslationRow(saved) });
      }

      const hqGetMatch = p.match(/^\/api\/heritage-qr\/([^/]+)$/);
      if (m === "GET" && hqGetMatch) {
        const code = normalizeQrCodeInput(hqGetMatch[1]);
        const lang = getLanguageMeta(url.searchParams.get("lang") || "en").code;
        const row = await env.DB.prepare("SELECT * FROM heritage_qr_records WHERE UPPER(qr_code) = ? OR UPPER(id) = ? LIMIT 1").bind(code, code).first();
        if (!row) return sendError(404, "HP_ERR_NOT_FOUND", "Heritage QR record not found");
        return json({ ok: true, record: await buildWorkerQrRecord(row, lang) });
      }

      if (m === "GET" && p === "/api/admin/heritage-qr/analytics") {
        const auth = await requireRoles(request, env, AUTHORITY_ROLES);
        if (!auth.ok) return auth.response;
        const [topLocations, byLanguage, translationStats, recentScans] = await env.DB.batch([
          env.DB.prepare("SELECT r.id, r.qr_code, r.city, r.category, r.scan_count, t.title FROM heritage_qr_records r LEFT JOIN heritage_translations t ON t.record_id = r.id AND t.lang = 'en' ORDER BY r.scan_count DESC LIMIT 15"),
          env.DB.prepare("SELECT lang, COUNT(*) AS scans FROM qr_scan_events GROUP BY lang ORDER BY scans DESC"),
          env.DB.prepare("SELECT status, COUNT(*) AS count FROM heritage_translations GROUP BY status"),
          env.DB.prepare("SELECT * FROM qr_scan_events ORDER BY scanned_at DESC LIMIT 20"),
        ]);
        return json({ ok: true, topLocations: topLocations.results, byLanguage: byLanguage.results, translationStats: translationStats.results, recentScans: recentScans.results });
      }

      if (m === "POST" && p === "/api/admin/heritage-qr") {
        const auth = await requireRoles(request, env, [ROLES.ADMIN, ROLES.CONSERVATION]);
        if (!auth.ok) return auth.response;
        const b = await readJsonBody(request);
        const title = String(b.title || "").trim();
        if (title.length < 2) return sendError(400, "HP_ERR_VALIDATION", "Heritage title required");
        const now = new Date().toISOString();
        const id = `HQ-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
        const qrCode = normalizeQrCodeInput(b.qrCode || `HP-QR-${title.replace(/[^A-Za-z0-9]/g, "").slice(0, 8).toUpperCase()}-${Math.floor(10 + Math.random() * 89)}`);
        const lang = getLanguageMeta(b.lang || "en").code;
        await env.DB.batch([
          env.DB.prepare("INSERT INTO heritage_qr_records (id, qr_code, site_id, category, city, region, era, lat, lng, image_urls_json, video_urls_json, audio_urls_json, related_ids_json, scan_count, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?)")
            .bind(id, qrCode, b.siteId || "brihad-heritage-01", b.category || "heritage_sites", b.city || "", b.region || "Tamil Nadu", b.era || "", b.lat ?? null, b.lng ?? null, JSON.stringify(b.imageUrls || []), JSON.stringify(b.videoUrls || []), JSON.stringify(b.audioUrls || []), JSON.stringify(b.relatedIds || []), now, now),
          env.DB.prepare("INSERT INTO heritage_translations (id, record_id, lang, title, subtitle, origin_history, timeline_json, architectural_significance, cultural_importance, interesting_facts_json, audio_script, preserved_terms_json, status, reviewer_id, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?, ?)")
            .bind(`${id}:${lang}`, id, lang, title, b.subtitle || "", b.originHistory || "", JSON.stringify(b.timeline || []), b.architecturalSignificance || "", b.culturalImportance || "", JSON.stringify(b.interestingFacts || []), b.audioScript || "", JSON.stringify(b.preservedTerms || []), auth.user.sub, now),
        ]);
        await writeAuditLog(env, { actorUserId: auth.user.sub, actorRole: auth.user.role, action: "create_heritage_qr", targetType: "heritage_qr", targetId: id, details: { qrCode, lang } });
        const row = await env.DB.prepare("SELECT * FROM heritage_qr_records WHERE id = ?").bind(id).first();
        return json({ ok: true, record: await buildWorkerQrRecord(row, lang) }, 201);
      }

      const hqPatchMatch = p.match(/^\/api\/admin\/heritage-qr\/([^/]+)$/);
      if (m === "PATCH" && hqPatchMatch) {
        const auth = await requireRoles(request, env, [ROLES.ADMIN, ROLES.CONSERVATION]);
        if (!auth.ok) return auth.response;
        const row = await env.DB.prepare("SELECT * FROM heritage_qr_records WHERE id = ?").bind(hqPatchMatch[1]).first();
        if (!row) return sendError(404, "HP_ERR_NOT_FOUND", "Heritage QR record not found");
        const b = await readJsonBody(request);
        await env.DB.prepare(`
          UPDATE heritage_qr_records SET
            category = COALESCE(?, category), city = COALESCE(?, city), region = COALESCE(?, region), era = COALESCE(?, era),
            lat = COALESCE(?, lat), lng = COALESCE(?, lng), image_urls_json = COALESCE(?, image_urls_json),
            video_urls_json = COALESCE(?, video_urls_json), audio_urls_json = COALESCE(?, audio_urls_json),
            related_ids_json = COALESCE(?, related_ids_json), active = COALESCE(?, active), updated_at = ?
          WHERE id = ?
        `).bind(b.category ?? null, b.city ?? null, b.region ?? null, b.era ?? null, b.lat ?? null, b.lng ?? null, b.imageUrls ? JSON.stringify(b.imageUrls) : null, b.videoUrls ? JSON.stringify(b.videoUrls) : null, b.audioUrls ? JSON.stringify(b.audioUrls) : null, b.relatedIds ? JSON.stringify(b.relatedIds) : null, b.active != null ? (b.active ? 1 : 0) : null, new Date().toISOString(), row.id).run();
        await writeAuditLog(env, { actorUserId: auth.user.sub, actorRole: auth.user.role, action: "update_heritage_qr", targetType: "heritage_qr", targetId: row.id });
        return json({ ok: true, record: await buildWorkerQrRecord(await env.DB.prepare("SELECT * FROM heritage_qr_records WHERE id = ?").bind(row.id).first(), "en") });
      }

      const hqTrPutMatch = p.match(/^\/api\/admin\/heritage-qr\/([^/]+)\/translations\/([^/]+)$/);
      if (m === "PUT" && hqTrPutMatch) {
        const auth = await requireRoles(request, env, [ROLES.ADMIN, ROLES.CONSERVATION]);
        if (!auth.ok) return auth.response;
        const row = await env.DB.prepare("SELECT * FROM heritage_qr_records WHERE id = ?").bind(hqTrPutMatch[1]).first();
        if (!row) return sendError(404, "HP_ERR_NOT_FOUND", "Heritage QR record not found");
        const lang = getLanguageMeta(hqTrPutMatch[2]).code;
        const b = await readJsonBody(request);
        const now = new Date().toISOString();
        const trId = `${row.id}:${lang}`;
        await env.DB.prepare(`
          INSERT OR REPLACE INTO heritage_translations (id, record_id, lang, title, subtitle, origin_history, timeline_json, architectural_significance, cultural_importance, interesting_facts_json, audio_script, preserved_terms_json, status, reviewer_id, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).bind(trId, row.id, lang, b.title || "", b.subtitle || "", b.originHistory || "", JSON.stringify(b.timeline || []), b.architecturalSignificance || "", b.culturalImportance || "", JSON.stringify(b.interestingFacts || []), b.audioScript || "", JSON.stringify(b.preservedTerms || []), b.status || "approved", auth.user.sub, now).run();
        await writeAuditLog(env, { actorUserId: auth.user.sub, actorRole: auth.user.role, action: "upsert_heritage_translation", targetType: "heritage_translation", targetId: trId, details: { status: b.status || "approved" } });
        return json({ ok: true, translation: formatHeritageTranslationRow(await env.DB.prepare("SELECT * FROM heritage_translations WHERE id = ?").bind(trId).first()) });
      }

      if (m === "GET" && p === "/api/admin/bookings") {
        const auth = await requireRoles(request, env, AUTHORITY_ROLES);
        if (!auth.ok) return auth.response;
        const rows = (await env.DB.prepare("SELECT t.*, u.name AS visitor_name, u.email AS visitor_email, u.phone AS visitor_phone, m.name AS monument_name FROM tickets t LEFT JOIN users u ON u.id = t.user_id LEFT JOIN monuments m ON m.id = t.monument_id ORDER BY t.created_at DESC LIMIT 120").all()).results;
        return json({ ok: true, bookings: rows });
      }

      if (m === "GET" && p === "/api/admin/evacuation/incidents") {
        const auth = await requireRoles(request, env, AUTHORITY_ROLES);
        if (!auth.ok) return auth.response;
        const rows = (await env.DB.prepare("SELECT * FROM evacuation_incidents ORDER BY started_at DESC LIMIT 30").all()).results.map((r) => ({ ...r, approvedRoutes: JSON.parse(r.approved_routes_json || "[]"), blockedExits: JSON.parse(r.blocked_exits_json || "[]") }));
        return json({ ok: true, incidents: rows });
      }

      if (m === "POST" && p === "/api/admin/evacuation/incidents") {
        const auth = await requireRoles(request, env, [ROLES.ADMIN, ROLES.SECURITY]);
        if (!auth.ok) return auth.response;
        const { siteId = "brihad-heritage-01", triggerReason = "Authority evacuation initiated", approvedRoutes = [], blockedExits = [] } = await readJsonBody(request);
        const id = `EVAC-${Date.now().toString().slice(-6)}`;
        await env.DB.prepare("INSERT INTO evacuation_incidents (id, site_id, trigger_reason, status, approved_routes_json, blocked_exits_json, started_by, started_at) VALUES (?, ?, ?, 'active', ?, ?, ?, ?)").bind(id, siteId, triggerReason, JSON.stringify(approvedRoutes), JSON.stringify(blockedExits), auth.user.sub, new Date().toISOString()).run();
        await writeAuditLog(env, { actorUserId: auth.user.sub, actorRole: auth.user.role, action: "start_evacuation_incident", targetType: "evacuation", targetId: id, details: { triggerReason, blockedExits } });
        return json({ ok: true, id, status: "active" }, 201);
      }

      const evacPatchMatch = p.match(/^\/api\/admin\/evacuation\/incidents\/([^/]+)$/);
      if (m === "PATCH" && evacPatchMatch) {
        const auth = await requireRoles(request, env, [ROLES.ADMIN, ROLES.SECURITY]);
        if (!auth.ok) return auth.response;
        const row = await env.DB.prepare("SELECT * FROM evacuation_incidents WHERE id = ?").bind(evacPatchMatch[1]).first();
        if (!row) return sendError(404, "HP_ERR_NOT_FOUND", "Evacuation incident not found");
        const { status, approvedRoutes, blockedExits } = await readJsonBody(request);
        const nextStatus = status || row.status;
        await env.DB.prepare("UPDATE evacuation_incidents SET status = ?, approved_routes_json = ?, blocked_exits_json = ?, closed_by = ?, closed_at = ? WHERE id = ?")
          .bind(nextStatus, JSON.stringify(approvedRoutes ?? JSON.parse(row.approved_routes_json || "[]")), JSON.stringify(blockedExits ?? JSON.parse(row.blocked_exits_json || "[]")), nextStatus === "closed" ? auth.user.sub : row.closed_by, nextStatus === "closed" ? new Date().toISOString() : row.closed_at, row.id).run();
        await writeAuditLog(env, { actorUserId: auth.user.sub, actorRole: auth.user.role, action: "update_evacuation_incident", targetType: "evacuation", targetId: row.id, details: { nextStatus } });
        return json({ ok: true, id: row.id, status: nextStatus });
      }

      const devTicketMatch = p.match(/^\/api\/admin\/devices\/([^/]+)\/ticket$/);
      if (m === "POST" && devTicketMatch) {
        const auth = await requireRoles(request, env, AUTHORITY_ROLES);
        if (!auth.ok) return auth.response;
        const { title = "Sensor Inspection Required", priority = "medium", zoneId = null } = await readJsonBody(request);
        const id = `MTK-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
        await env.DB.prepare("INSERT INTO maintenance_tickets (id, node_id, zone_id, title, priority, status, created_by, created_at) VALUES (?, ?, ?, ?, ?, 'open', ?, ?)").bind(id, devTicketMatch[1], zoneId, title, priority, auth.user.sub, new Date().toISOString()).run();
        await writeAuditLog(env, { actorUserId: auth.user.sub, actorRole: auth.user.role, action: "create_maintenance_ticket", targetType: "node", targetId: devTicketMatch[1], details: { id, title } });
        return json({ ok: true, ticketId: id, status: "open" }, 201);
      }

      if (m === "GET" && p === "/api/admin/devices/tickets") {
        const auth = await requireRoles(request, env, AUTHORITY_ROLES);
        if (!auth.ok) return auth.response;
        const rows = (await env.DB.prepare("SELECT * FROM maintenance_tickets ORDER BY created_at DESC LIMIT 50").all()).results;
        return json({ ok: true, tickets: rows });
      }

      const devToggleMatch = p.match(/^\/api\/admin\/devices\/([^/]+)\/toggle$/);
      if (m === "PATCH" && devToggleMatch) {
        const auth = await requireRoles(request, env, [ROLES.ADMIN, ROLES.MAINTENANCE]);
        if (!auth.ok) return auth.response;
        const { enabled = true } = await readJsonBody(request);
        await env.DB.prepare("UPDATE nodes SET calibration_status = ?, status = CASE WHEN ? = 1 THEN status ELSE 'offline' END WHERE node_id = ?").bind(enabled ? "calibrated" : "disabled_by_admin", enabled ? 1 : 0, devToggleMatch[1]).run();
        await writeAuditLog(env, { actorUserId: auth.user.sub, actorRole: auth.user.role, action: enabled ? "enable_node" : "disable_node", targetType: "node", targetId: devToggleMatch[1] });
        return json({ ok: true, nodeId: devToggleMatch[1], enabled: Boolean(enabled) });
      }

      const zoneObsMatch = p.match(/^\/api\/admin\/zones\/([^/]+)\/observation$/);
      if (m === "POST" && zoneObsMatch) {
        const auth = await requireRoles(request, env, AUTHORITY_ROLES);
        if (!auth.ok) return auth.response;
        const { occupancy, note = "" } = await readJsonBody(request);
        const z = await env.DB.prepare("SELECT * FROM zones WHERE id = ?").bind(zoneObsMatch[1]).first();
        if (!z) return sendError(404, "HP_ERR_UNKNOWN_ZONE", "Zone not found");
        const occ = Number.isFinite(Number(occupancy)) ? Math.max(0, Math.round(Number(occupancy))) : z.occupancy;
        await env.DB.prepare("UPDATE zones SET occupancy = ?, updated_at = ? WHERE id = ?").bind(occ, new Date().toISOString(), z.id).run();
        await writeAuditLog(env, { actorUserId: auth.user.sub, actorRole: auth.user.role, action: "manual_crowd_observation", targetType: "zone", targetId: z.id, details: { occupancy: occ, note } });
        broadcastEvent(env, ctx, "telemetry", { zoneId: z.id, manualObservation: true });
        return json({ ok: true, zone: formatZoneRow(await env.DB.prepare("SELECT * FROM zones WHERE id = ?").bind(z.id).first()) });
      }

      if (m === "POST" && p === "/api/reset") {
        const auth = await requireRoles(request, env, [ROLES.ADMIN]);
        if (!auth.ok) return auth.response;
        const step = await requireAdminStepUp(request, env, auth.user);
        if (!step.ok) return step.response;
        await seedDatabase(env, true);
        await writeAuditLog(env, { actorUserId: auth.user.sub, actorRole: auth.user.role, action: "reset_demo_state" });
        broadcastEvent(env, ctx, "reset", {});
        return json({ ok: true, state: await loadPublicState(env) });
      }

      return sendError(404, "HP_ERR_NOT_FOUND", `Route not found: ${m} ${p}`);
    } catch (err) {
      console.error(JSON.stringify({ level: "error", message: err?.message || String(err), path: p }));
      return sendError(500, "HP_ERR_INTERNAL", err?.message || "Internal edge error");
    }
  },
};
