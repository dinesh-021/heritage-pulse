import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import { WebSocketServer } from "ws";
import { SqlStore, getDemoProfiles, isDemoModeEnabled } from "./db/database.js";
import {
  hashPassword,
  verifyPassword,
  signJwt,
  generateRefreshToken,
  hashToken,
  generateOtpCode,
  signTicketQr,
  verifyTicketQr,
  signAdminStepUpToken,
  verifyAdminStepUpToken,
} from "./auth/authService.js";
import {
  ROLES,
  AUTHORITY_ROLES,
  optionalAuth,
  requireAuth,
  requireRoles,
  requireAdminStepUp,
  createRateLimiter,
} from "./middleware/rbac.js";
import { applyTelemetryReading, recommendQuietPaths } from "./engines/stressEngine.js";
import { simulateFestivalFlow, computeDispersalRoutes } from "./engines/flowSimulator.js";
import { joinPhotoQueue, advancePhotoQueue } from "./engines/photoQueue.js";
import { triageDamageReport } from "./engines/damageTriage.js";
import {
  signArtisanPayload,
  verifyArtisanToken,
  factCheckClaim,
  calculateFairFare,
} from "./engines/provenance.js";
import {
  generateHeritageStory,
  buildVisitorIntelligence,
  answerVisitorChat,
} from "./engines/storyAndChat.js";
import {
  evaluateAdminDecisions,
  evaluateVisitorLiveDecisions,
} from "./engines/decisionMaker.js";
import {
  reverseGeocode,
  searchPlacesByText,
  discoverRealNearbyPlaces,
  computeRoadRoute,
  evaluateMapAiDecision,
  analyzeGeoTaggedPlace,
} from "./engines/placesAndAi.js";
import {
  SUPPORTED_LANGUAGES,
  normalizeQrCodeInput,
  getLanguageMeta,
  formatHeritageRecordRow,
  formatHeritageTranslationRow,
  translateHeritageWithAi,
  fetchLiveOpenMeteoWeather,
} from "./engines/heritageLocalization.js";
import { verifyHardwareAuth } from "./protocolAuth.js";
import {
  PROTOCOL_VERSIONS,
  ERROR_CODES,
  DEFAULT_TELEMETRY_INTERVAL_MS,
  normalizeTelemetryPayload,
  computeNodeStatus,
  parseSmsSosPayload,
  formatSmsAckPayload,
  localizeFromBleReadings,
  buildProtocolManifest,
} from "../../shared/protocol.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OPENAPI_PATH = path.resolve(__dirname, "../../docs/openapi.json");

function loadOpenApiSpec() {
  try {
    return JSON.parse(fs.readFileSync(OPENAPI_PATH, "utf8"));
  } catch {
    return null;
  }
}

function formatUserRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    preferredLanguage: row.preferred_language,
    otpVerified: Boolean(row.otp_verified),
    privacyPublicPassport: Boolean(row.privacy_public_passport),
    authProvider: row.auth_provider || "password",
    avatarUrl: row.avatar_url || null,
    emergencyContact: row.emergency_contact || null,
    homeCity: row.home_city || null,
    accessibilityNeeds: row.accessibility_needs || "none",
    createdAt: row.created_at,
  };
}

async function defaultVerifyGoogleToken({ idToken, accessToken }) {
  if (idToken) {
    const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
    if (!res.ok) return { ok: false, reason: "Google rejected id_token" };
    const info = await res.json();
    const validIss = info.iss === "accounts.google.com" || info.iss === "https://accounts.google.com";
    const expectedAud = process.env.GOOGLE_CLIENT_ID || "";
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
    if (!info.email || info.email_verified !== true) {
      return { ok: false, reason: "Google userinfo email missing or unverified" };
    }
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

function formatMonumentRow(m) {
  if (!m) return null;
  return {
    id: m.id,
    name: m.name,
    nameTa: m.name_ta,
    city: m.city,
    region: m.region,
    descriptionEn: m.description_en,
    descriptionTa: m.description_ta,
    historyEn: m.history_en,
    historyTa: m.history_ta,
    architectureEn: m.architecture_en,
    architectureTa: m.architecture_ta,
    accessibilityEn: m.accessibility_en,
    weather: JSON.parse(m.weather_json || "{}"),
    recommendedTimes: JSON.parse(m.recommended_times_json || "[]"),
    festivals: JSON.parse(m.festivals_json || "[]"),
    entryFeeInr: m.entry_fee_inr,
    lat: m.lat,
    lng: m.lng,
    imageKey: m.image_key,
    emergencyPhone: m.emergency_phone,
    offlinePackVersion: m.offline_pack_version,
  };
}

export function createApp({
  dbPath,
  persist = true,
  nodeSharedSecret = process.env.NODE_SHARED_SECRET || "",
  verifyGoogleToken = defaultVerifyGoogleToken,
} = {}) {
  const store = new SqlStore(dbPath, persist);
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: "/ws" });
  const openApiSpec = loadOpenApiSpec();
  const clientChannels = new WeakMap();
  let wsSeq = 0;

  const authRateLimit = createRateLimiter({ windowMs: 60_000, max: 40 });
  const sosRateLimit = createRateLimiter({ windowMs: 60_000, max: 30 });

  app.use(cors());
  app.use(express.json({ limit: "6mb" }));
  app.use(express.urlencoded({ extended: false }));

  function sendError(res, status, code, message, details) {
    return res.status(status).json({
      ok: false,
      protocol: PROTOCOL_VERSIONS.api,
      error: {
        code,
        message,
        ...(details ? { details } : {}),
      },
    });
  }

  function getNodesWithStatus() {
    const nowMs = Date.now();
    return (store.state.nodes || []).map((n) => ({
      ...n,
      status: computeNodeStatus(n.lastSeenAt, nowMs),
    }));
  }

  function getPublicState() {
    return {
      ...store.state,
      nodes: getNodesWithStatus(),
      demoMode: isDemoModeEnabled(),
    };
  }

  function buildNodeDirectives(zone, node, ackSeq = null) {
    const dispersal = computeDispersalRoutes(store.state.zones);
    const route = dispersal.find((d) => d.fromZoneId === zone.id);
    const activeSosInZone = (store.state.sosAlerts || []).some(
      (a) => a.zoneId === zone.id && a.status !== "resolved"
    );
    const intervalMs = Number(process.env.NODE_TELEMETRY_INTERVAL_MS || DEFAULT_TELEMETRY_INTERVAL_MS);

    return {
      recoveryLocked: Boolean(zone.recoveryLocked),
      lockUntil: zone.lockUntil || null,
      lockLed: Boolean(zone.recoveryLocked),
      alertLed: Boolean(activeSosInZone || zone.stressScore >= (zone.criticalThreshold || 85)),
      telemetryIntervalMs: intervalMs,
      assignedExitId: route?.assignedExitId || zone.exitGate?.id || "EXIT-NORTH",
      assignedExitName: route?.assignedExitName || zone.exitGate?.name || "North Main Gate",
      ackSeq: ackSeq ?? node?.lastSeq ?? null,
      serverTime: new Date().toISOString(),
    };
  }

  function upsertNodeRecord({ nodeId, zone, seq, firmwareVersion, bleMinor, ipAddress, capabilities, health }) {
    if (!Array.isArray(store.state.nodes)) store.state.nodes = [];
    const resolvedId = nodeId || zone.nodeId || `ROUTER-${zone.id}`;
    let node = store.state.nodes.find((n) => n.nodeId === resolvedId || n.zoneId === zone.id);
    const nowIso = new Date().toISOString();

    if (!node) {
      node = {
        nodeId: resolvedId,
        zoneId: zone.id,
        zoneName: zone.name,
        bleMinor: bleMinor ?? zone.bleMinor,
        protocol: PROTOCOL_VERSIONS.api,
        firmwareVersion: firmwareVersion || "software-2.0",
        status: "online",
        lastSeenAt: nowIso,
        packetCount: 0,
        lastSeq: null,
        droppedSeqCount: 0,
        ipAddress: ipAddress || null,
        calibrationStatus: "calibrated",
        capabilities: Array.isArray(capabilities)
          ? capabilities
          : ["wifi_router_relay", "qr_checkin", "ai_forecast", "weather_feed", "sos_relay"],
        health: {},
      };
      store.state.nodes.push(node);
    }

    node.nodeId = resolvedId;
    node.zoneId = zone.id;
    node.zoneName = zone.name;
    if (bleMinor !== undefined) node.bleMinor = bleMinor;
    if (firmwareVersion) node.firmwareVersion = firmwareVersion;
    if (ipAddress) node.ipAddress = ipAddress;
    if (Array.isArray(capabilities) && capabilities.length > 0) node.capabilities = capabilities;

    if (typeof seq === "number") {
      if (node.lastSeq !== null && seq > node.lastSeq + 1) {
        node.droppedSeqCount = (node.droppedSeqCount || 0) + (seq - node.lastSeq - 1);
      }
      node.lastSeq = seq;
    }

    node.packetCount = (node.packetCount || 0) + 1;
    node.lastSeenAt = nowIso;
    node.status = "online";

    if (health && typeof health === "object") {
      const cleanedHealth = Object.fromEntries(Object.entries(health).filter(([, v]) => v !== undefined));
      node.health = { ...(node.health || {}), ...cleanedHealth };
      if (cleanedHealth.firmwareVersion) node.firmwareVersion = cleanedHealth.firmwareVersion;
    }
    return node;
  }

  function broadcastState(event = "state_update", payload = {}) {
    wsSeq += 1;
    const state = getPublicState();
    const message = JSON.stringify({
      protocol: PROTOCOL_VERSIONS.websocket,
      type: event,
      event,
      seq: wsSeq,
      timestamp: new Date().toISOString(),
      payload,
      state,
    });
    for (const client of wss.clients) {
      if (client.readyState !== 1) continue;
      const subs = clientChannels.get(client);
      if (!subs || subs.has("all") || subs.has(event)) {
        client.send(message);
      }
    }
  }

  function issueAuthSession(userRow) {
    const user = formatUserRow(userRow);
    const accessToken = signJwt({ sub: user.id, role: user.role, name: user.name, email: user.email }, 7200);
    const refreshToken = generateRefreshToken();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 7 * 86400_000).toISOString();
    store.db
      .prepare("INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)")
      .run(`RT-${crypto.randomUUID().slice(0, 12)}`, user.id, hashToken(refreshToken), expiresAt, now.toISOString());
    return { user, accessToken, refreshToken, expiresInSec: 7200 };
  }

  function ingestTelemetry(rawBody) {
    const normalized = normalizeTelemetryPayload(rawBody);
    if (!normalized.ok) {
      return { ok: false, status: 400, ...normalized };
    }
    const packet = normalized.value;
    const updated = applyTelemetryReading(store.state.zones, packet);
    if (!updated) {
      return { ok: false, status: 404, code: ERROR_CODES.UNKNOWN_ZONE, message: `Unknown zoneId: ${packet.zoneId}` };
    }
    const node = upsertNodeRecord({
      nodeId: packet.nodeId,
      zone: updated,
      seq: packet.seq,
      firmwareVersion: packet.health?.firmwareVersion,
      health: packet.health,
    });
    store.save();
    store.recordTelemetryHistory(updated, Boolean(rawBody?.simulated));

    const directives = buildNodeDirectives(updated, node, packet.seq);
    broadcastState("telemetry", {
      zoneId: updated.id,
      nodeId: node.nodeId,
      seq: packet.seq ?? null,
      stressScore: updated.stressScore,
      recoveryLocked: updated.recoveryLocked,
    });
    return { ok: true, zone: updated, node: { ...node, status: "online" }, directives };
  }

  function createSosRecord({ rawSms, zoneId, locationName, zoneLabel, source, visitorName, message, nodeId, userId, coords } = {}) {
    const parsedSms = rawSms ? parseSmsSosPayload(rawSms, store.state.zones) : null;
    if (rawSms && !parsedSms) {
      return {
        ok: false,
        status: 400,
        code: ERROR_CODES.MALFORMED_SMS,
        message: "Unrecognized SMS SOS payload (expected HP1|SOS|... or sos:<site>:<zone>:<lat,lng>)",
      };
    }

    const explicitLocation = String(locationName || zoneLabel || "").trim();
    const candidateZoneId = parsedSms?.zoneId || zoneId || "";
    const matchedZone = candidateZoneId ? store.state.zones.find((z) => z.id === candidateZoneId) : null;
    if (nodeId && matchedZone) upsertNodeRecord({ nodeId, zone: matchedZone });

    const dispersal = computeDispersalRoutes(store.state.zones);
    const zoneExit = matchedZone ? dispersal.find((d) => d.fromZoneId === matchedZone.id) : null;

    // Check if coordinates are within ~3 km of matched heritage campus; if elsewhere, report the user's real location
    const lat = Number(coords?.lat);
    const lng = Number(coords?.lng);
    const hasCoords = Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);
    const nearMatchedZone =
      matchedZone &&
      (!hasCoords ||
        (Math.abs(lat - (matchedZone.coords?.lat ?? 10.7828)) <= 0.03 &&
          Math.abs(lng - (matchedZone.coords?.lng ?? 79.1318)) <= 0.03));

    const resolvedPlace =
      explicitLocation ||
      (matchedZone && nearMatchedZone ? matchedZone.id : candidateZoneId) ||
      (hasCoords ? `GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})` : "Live Location");

    const isCampusAlert = Boolean(matchedZone && nearMatchedZone && (!explicitLocation || matchedZone.id === explicitLocation));
    const finalZoneId = isCampusAlert ? matchedZone.id : resolvedPlace;
    const finalAssignedExit = isCampusAlert
      ? zoneExit?.assignedExitName || "North Main Gate"
      : hasCoords
      ? `Nearby Help / 112 (${lat.toFixed(4)}, ${lng.toFixed(4)})`
      : `Nearby Help / 112 (${resolvedPlace})`;

    const alert = {
      id: `SOS-${Math.floor(905 + Math.random() * 890)}`,
      zoneId: finalZoneId,
      locationName: explicitLocation || (isCampusAlert ? matchedZone.name : finalZoneId),
      source: parsedSms?.source || source || "mobile_app_gps",
      visitorName: parsedSms?.visitorName || visitorName || "Visitor",
      userId: userId || null,
      message: parsedSms?.message || message || `Emergency SOS from ${resolvedPlace}`,
      status: "dispatched",
      assignedExit: finalAssignedExit,
      assignedOfficerId: null,
      deliveryConfirmed: true,
      coords: hasCoords ? { lat, lng } : coords || null,
      createdAt: new Date().toISOString(),
    };

    store.state.sosAlerts.unshift(alert);
    store.save();
    broadcastState("sos", { alertId: alert.id, zoneId: alert.zoneId, source: alert.source, alert });

    const smsAck = formatSmsAckPayload({
      alertId: alert.id,
      zoneId: finalZoneId,
      assignedExitId: isCampusAlert ? zoneExit?.assignedExitId || "EXIT-NORTH" : "LOCAL-112",
      assignedExitName: alert.assignedExit,
    });
    return { ok: true, alert, evacuationRoute: isCampusAlert ? zoneExit : { assignedExitName: finalAssignedExit }, smsAck };
  }

  function logDeniedRbac(req) {
    store.writeAuditLog({
      actorUserId: req.user?.sub || null,
      actorRole: req.user?.role || "anonymous",
      action: "rbac_denied",
      targetType: "endpoint",
      targetId: `${req.method} ${req.path}`,
    });
  }

  // WebSocket (hp-ws/1.0)
  wss.on("connection", (ws) => {
    clientChannels.set(ws, new Set(["all"]));
    ws.send(
      JSON.stringify({
        protocol: PROTOCOL_VERSIONS.websocket,
        type: "init",
        event: "init",
        seq: wsSeq,
        timestamp: new Date().toISOString(),
        payload: { protocolVersions: PROTOCOL_VERSIONS },
        state: getPublicState(),
      })
    );

    ws.on("message", (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString("utf8"));
      } catch {
        ws.send(JSON.stringify({ protocol: PROTOCOL_VERSIONS.websocket, type: "error", error: { code: ERROR_CODES.MALFORMED_FRAME, message: "Invalid JSON WebSocket frame" } }));
        return;
      }

      const frameType = msg?.type;
      if (frameType === "ping") {
        ws.send(JSON.stringify({ protocol: PROTOCOL_VERSIONS.websocket, type: "pong", clientTime: msg.clientTime ?? null, serverTime: new Date().toISOString() }));
        return;
      }
      if (frameType === "subscribe") {
        const channels = Array.isArray(msg.channels) && msg.channels.length > 0 ? msg.channels : ["all"];
        clientChannels.set(ws, new Set(channels));
        ws.send(JSON.stringify({ protocol: PROTOCOL_VERSIONS.websocket, type: "ack", payload: { subscribed: channels } }));
        return;
      }
      if (frameType === "hardware_telemetry") {
        const result = ingestTelemetry(msg.payload);
        if (!result.ok) {
          ws.send(JSON.stringify({ protocol: PROTOCOL_VERSIONS.websocket, type: "error", error: { code: result.code, message: result.message, details: result.details } }));
          return;
        }
        ws.send(JSON.stringify({ protocol: PROTOCOL_VERSIONS.websocket, type: "ack", payload: { zoneId: result.zone.id, directives: result.directives } }));
        return;
      }
      if (frameType === "ble_sighting") {
        const localized = localizeFromBleReadings(store.state.zones, msg.payload?.readings || []);
        ws.send(JSON.stringify({ protocol: PROTOCOL_VERSIONS.websocket, type: "ble_localized", timestamp: new Date().toISOString(), payload: localized }));
        return;
      }
      ws.send(JSON.stringify({ protocol: PROTOCOL_VERSIONS.websocket, type: "error", error: { code: ERROR_CODES.MALFORMED_FRAME, message: `Unsupported WebSocket command type: ${frameType || "unknown"}` } }));
    });
  });

  // -------- System & Protocol Discovery --------
  app.get("/api/health", (_req, res) => {
    const nodes = getNodesWithStatus();
    res.json({
      status: "ok",
      protocol: PROTOCOL_VERSIONS.api,
      versions: PROTOCOL_VERSIONS,
      database: "sqlite",
      demoMode: isDemoModeEnabled(),
      site: store.state.site.name,
      zones: store.state.zones.length,
      nodesTotal: nodes.length,
      nodesOnline: nodes.filter((n) => n.status === "online").length,
    });
  });

  app.get("/api/protocol", (_req, res) => res.json(buildProtocolManifest(store.state)));
  app.get("/api/openapi.json", (_req, res) =>
    openApiSpec ? res.json(openApiSpec) : sendError(res, 404, ERROR_CODES.NOT_FOUND, "OpenAPI specification file not found")
  );
  app.get("/api/state", (_req, res) => res.json(getPublicState()));

  // Demo Mode Account Discovery (ONLY active when ENABLE_DEMO_MODE != false & non-production)
  app.get("/api/demo/info", (_req, res) => {
    if (!isDemoModeEnabled()) {
      return res.json({ enabled: false, accounts: [] });
    }
    const profiles = getDemoProfiles().map((p) => ({
      name: p.name,
      email: p.email,
      password: p.password,
      role: p.role,
    }));
    return res.json({
      enabled: true,
      warning: "Demo accounts & sample sensors are strictly for demonstration and isolated from production credentials.",
      accounts: profiles,
    });
  });

  // -------- Authentication & RBAC --------
  app.post("/api/auth/register", authRateLimit, (req, res) => {
    const { name, email, phone, password, preferredLanguage = "en" } = req.body || {};
    if (!name || typeof name !== "string" || (!email && !phone) || !password || String(password).length < 6) {
      return sendError(res, 400, ERROR_CODES.VALIDATION, "Valid name, email or phone, and password (min 6 chars) are required");
    }

    const cleanEmail = email ? String(email).trim().toLowerCase() : null;
    const cleanPhone = phone ? String(phone).trim() : null;
    const existing = store.db
      .prepare("SELECT id FROM users WHERE (email IS NOT NULL AND email = ?) OR (phone IS NOT NULL AND phone = ?)")
      .get(cleanEmail, cleanPhone);
    if (existing) {
      return sendError(res, 409, ERROR_CODES.VALIDATION, "Account already registered with this email or phone");
    }

    const userId = `USR-${crypto.randomUUID().slice(0, 8)}`;
    const { salt, hash } = hashPassword(password);
    const now = new Date().toISOString();
    // Self-registration strictly creates 'visitor' role (never admin/staff!)
    store.db
      .prepare(
        "INSERT INTO users (id, name, email, phone, password_hash, password_salt, role, preferred_language, otp_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, 'visitor', ?, 0, ?)"
      )
      .run(userId, name.trim().slice(0, 80), cleanEmail, cleanPhone, hash, salt, preferredLanguage === "ta" ? "ta" : "en", now);

    const otpCode = generateOtpCode();
    store.db
      .prepare("INSERT INTO otp_challenges (id, identifier, purpose, code_hash, expires_at, consumed, created_at) VALUES (?, ?, 'verify', ?, ?, 0, ?)")
      .run(`OTP-${crypto.randomUUID().slice(0, 8)}`, cleanEmail || cleanPhone, hashToken(otpCode), new Date(Date.now() + 10 * 60_000).toISOString(), now);

    const userRow = store.db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
    const session = issueAuthSession(userRow);
    store.writeAuditLog({ actorUserId: userId, actorRole: ROLES.VISITOR, action: "user_register", targetType: "user", targetId: userId });

    return res.status(201).json({
      ok: true,
      ...session,
      otpRequired: true,
      ...(isDemoModeEnabled() ? { demoOtpCode: otpCode } : {}),
    });
  });

  app.post("/api/auth/verify-otp", authRateLimit, (req, res) => {
    const { identifier, code } = req.body || {};
    if (!identifier || !code) return sendError(res, 400, ERROR_CODES.VALIDATION, "identifier and code are required");
    const cleanId = String(identifier).trim().toLowerCase();
    const challenge = store.db
      .prepare("SELECT * FROM otp_challenges WHERE lower(identifier) = ? AND purpose = 'verify' AND consumed = 0 ORDER BY created_at DESC LIMIT 1")
      .get(cleanId);

    if (!challenge || challenge.code_hash !== hashToken(String(code).trim()) || Date.parse(challenge.expires_at) < Date.now()) {
      return sendError(res, 400, ERROR_CODES.VALIDATION, "Invalid or expired OTP code");
    }

    store.db.prepare("UPDATE otp_challenges SET consumed = 1 WHERE id = ?").run(challenge.id);
    store.db.prepare("UPDATE users SET otp_verified = 1 WHERE lower(email) = ? OR phone = ?").run(cleanId, String(identifier).trim());
    const userRow = store.db.prepare("SELECT * FROM users WHERE lower(email) = ? OR phone = ?").get(cleanId, String(identifier).trim());
    return res.json({ ok: true, verified: true, user: formatUserRow(userRow) });
  });

  app.post("/api/auth/login", authRateLimit, (req, res) => {
    const { identifier, email, phone, password, portal } = req.body || {};
    const rawId = String(identifier || email || phone || "").trim();
    if (!rawId || !password) {
      return sendError(res, 400, ERROR_CODES.VALIDATION, "identifier (email or phone) and password are required");
    }
    const row = store.db
      .prepare("SELECT * FROM users WHERE lower(id) = lower(?) OR lower(email) = lower(?) OR phone = ?")
      .get(rawId, rawId, rawId);
    if (!row || !verifyPassword(password, row.password_salt, row.password_hash)) {
      return sendError(res, 401, "HP_ERR_UNAUTHORIZED", "Invalid credentials");
    }
    if (portal === "authority" && !AUTHORITY_ROLES.includes(row.role)) {
      store.writeAuditLog({
        actorUserId: row.id,
        actorRole: row.role,
        action: "portal_access_denied",
        targetType: "portal",
        targetId: "authority",
      });
      return sendError(res, 403, "HP_ERR_PORTAL_DENIED", "Public visitor accounts cannot access the protected Authority Portal");
    }
    const session = issueAuthSession(row);
    store.writeAuditLog({ actorUserId: row.id, actorRole: row.role, action: "user_login", targetType: "user", targetId: row.id, details: { portal: portal || "auto" } });
    return res.json({ ok: true, ...session });
  });

  app.get("/api/auth/providers", (req, res) => {
    const publicUrl =
      process.env.PUBLIC_URL || `${req.get("x-forwarded-proto") || req.protocol}://${req.get("host")}`;
    return res.json({
      ok: true,
      passwordEnabled: true,
      googleOAuthConfigured: Boolean(process.env.GOOGLE_CLIENT_ID),
      googleClientId: process.env.GOOGLE_CLIENT_ID || null,
      googleWebRedirectConfigured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
      demoGooglePreviewEnabled: isDemoModeEnabled(),
      publicUrl,
      androidPackageName: "com.heritagepulse.heritage_pulse_mobile",
    });
  });

  app.post("/api/auth/google", authRateLimit, async (req, res) => {
    const { idToken, accessToken, portal = "visitor", demoGoogleEmail, demoGoogleName } = req.body || {};
    let gProfile = null;

    if (idToken || accessToken) {
      const check = await verifyGoogleToken({ idToken, accessToken });
      if (!check.ok) {
        return sendError(res, 401, "HP_ERR_GOOGLE_INVALID", check.reason || "Invalid Google token");
      }
      gProfile = check;
    } else if (demoGoogleEmail && isDemoModeEnabled()) {
      const cleanDemo = String(demoGoogleEmail).trim().toLowerCase();
      gProfile = {
        sub: `demo-google-${cleanDemo}`,
        email: cleanDemo,
        name: String(demoGoogleName || cleanDemo.split("@")[0] || "Google Demo Visitor").slice(0, 80),
        picture: null,
        isDemoSandbox: true,
      };
    } else {
      return sendError(
        res,
        400,
        ERROR_CODES.VALIDATION,
        "Google idToken or accessToken is required for Google Sign-In"
      );
    }

    let userRow = store.db
      .prepare("SELECT * FROM users WHERE lower(email) = lower(?) OR (google_sub IS NOT NULL AND google_sub = ?)")
      .get(gProfile.email, gProfile.sub);

    if (!userRow) {
      if (portal === "authority") {
        store.writeAuditLog({
          actorUserId: null,
          actorRole: "google_unregistered",
          action: "portal_access_denied",
          targetType: "portal",
          targetId: "authority",
          details: { email: gProfile.email },
        });
        return sendError(
          res,
          403,
          "HP_ERR_PORTAL_DENIED",
          "Unregistered Google accounts cannot access the protected Authority Console"
        );
      }
      const userId = `USR-G-${crypto.randomUUID().slice(0, 8)}`;
      const { salt, hash } = hashPassword(crypto.randomBytes(32).toString("hex"));
      const now = new Date().toISOString();
      store.db
        .prepare(
          "INSERT INTO users (id, name, email, phone, password_hash, password_salt, role, preferred_language, otp_verified, google_sub, auth_provider, avatar_url, created_at) VALUES (?, ?, ?, NULL, ?, ?, 'visitor', 'en', 1, ?, 'google', ?, ?)"
        )
        .run(userId, gProfile.name.slice(0, 80), gProfile.email, hash, salt, gProfile.sub, gProfile.picture, now);
      userRow = store.db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
    } else {
      store.db
        .prepare("UPDATE users SET google_sub = COALESCE(google_sub, ?), avatar_url = COALESCE(?, avatar_url), otp_verified = 1 WHERE id = ?")
        .run(gProfile.sub, gProfile.picture, userRow.id);
      userRow = store.db.prepare("SELECT * FROM users WHERE id = ?").get(userRow.id);
    }

    if (portal === "authority" && !AUTHORITY_ROLES.includes(userRow.role)) {
      store.writeAuditLog({
        actorUserId: userRow.id,
        actorRole: userRow.role,
        action: "portal_access_denied",
        targetType: "portal",
        targetId: "authority",
      });
      return sendError(
        res,
        403,
        "HP_ERR_PORTAL_DENIED",
        "Public Google visitor accounts cannot access the protected Authority Console"
      );
    }

    const session = issueAuthSession(userRow);
    store.writeAuditLog({
      actorUserId: userRow.id,
      actorRole: userRow.role,
      action: gProfile.isDemoSandbox ? "google_demo_login" : "google_oauth_login",
      targetType: "user",
      targetId: userRow.id,
      details: { portal },
    });
    return res.json({ ok: true, ...session, demoGoogleSandbox: Boolean(gProfile.isDemoSandbox) });
  });

  app.get("/api/auth/google/start", (req, res) => {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      return sendError(
        res,
        501,
        "HP_ERR_GOOGLE_NOT_CONFIGURED",
        "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the backend to enable browser Google OAuth"
      );
    }
    const base = process.env.PUBLIC_URL || `${req.get("x-forwarded-proto") || req.protocol}://${req.get("host")}`;
    const callbackUrl = `${base}/api/auth/google/callback`;
    const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authUrl.searchParams.set("client_id", clientId);
    authUrl.searchParams.set("redirect_uri", callbackUrl);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("scope", "openid email profile");
    authUrl.searchParams.set("access_type", "online");
    return res.redirect(authUrl.toString());
  });

  app.get("/api/auth/google/callback", async (req, res) => {
    const code = String(req.query.code || "");
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    if (!code || !clientId || !clientSecret) {
      return sendError(res, 400, ERROR_CODES.VALIDATION, "Missing OAuth authorization code or server client config");
    }
    const base = process.env.PUBLIC_URL || `${req.get("x-forwarded-proto") || req.protocol}://${req.get("host")}`;
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${base}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });
    if (!tokenRes.ok) return sendError(res, 401, "HP_ERR_GOOGLE_INVALID", "OAuth code exchange failed");
    const tokenData = await tokenRes.json();
    const check = await verifyGoogleToken({ idToken: tokenData.id_token, accessToken: tokenData.access_token });
    if (!check.ok) return sendError(res, 401, "HP_ERR_GOOGLE_INVALID", check.reason);

    let row = store.db.prepare("SELECT * FROM users WHERE lower(email) = lower(?)").get(check.email);
    if (!row) {
      const userId = `USR-G-${crypto.randomUUID().slice(0, 8)}`;
      const { salt, hash } = hashPassword(crypto.randomBytes(32).toString("hex"));
      store.db
        .prepare("INSERT INTO users (id, name, email, phone, password_hash, password_salt, role, preferred_language, otp_verified, google_sub, auth_provider, avatar_url, created_at) VALUES (?, ?, ?, NULL, ?, ?, 'visitor', 'en', 1, ?, 'google', ?, ?)")
        .run(userId, check.name.slice(0, 80), check.email, hash, salt, check.sub, check.picture, new Date().toISOString());
      row = store.db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
    }
    const session = issueAuthSession(row);
    const appDeepLink = `heritagepulse://auth/callback?accessToken=${encodeURIComponent(session.accessToken)}&refreshToken=${encodeURIComponent(session.refreshToken)}`;
    return res.redirect(appDeepLink);
  });

  app.post("/api/auth/admin-challenge", requireAuth, requireRoles(AUTHORITY_ROLES, logDeniedRbac), (req, res) => {
    const otpCode = generateOtpCode();
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 5 * 60_000).toISOString();
    store.db
      .prepare("INSERT INTO otp_challenges (id, identifier, purpose, code_hash, expires_at, consumed, created_at) VALUES (?, ?, 'admin_stepup', ?, ?, 0, ?)")
      .run(`OTP-ADM-${crypto.randomUUID().slice(0, 8)}`, req.user.sub, hashToken(otpCode), expiresAt, now);

    return res.json({
      ok: true,
      challengeSent: true,
      expiresAt,
      ...(isDemoModeEnabled() ? { demoOtpCode: otpCode } : {}),
    });
  });

  app.post("/api/auth/admin-stepup", authRateLimit, requireAuth, requireRoles(AUTHORITY_ROLES, logDeniedRbac), (req, res) => {
    const { otpCode, securityPin } = req.body || {};
    let verified = false;

    if (otpCode) {
      const challenge = store.db
        .prepare("SELECT * FROM otp_challenges WHERE identifier = ? AND purpose = 'admin_stepup' AND consumed = 0 ORDER BY created_at DESC LIMIT 1")
        .get(req.user.sub);
      if (challenge && challenge.code_hash === hashToken(String(otpCode).trim()) && Date.parse(challenge.expires_at) >= Date.now()) {
        store.db.prepare("UPDATE otp_challenges SET consumed = 1 WHERE id = ?").run(challenge.id);
        verified = true;
      }
    } else if (securityPin) {
      const configuredPin = process.env.AUTHORITY_SECURITY_PIN || (isDemoModeEnabled() ? "2026" : "");
      if (configuredPin && String(securityPin).trim() === configuredPin) {
        verified = true;
      }
    }

    if (!verified) {
      store.writeAuditLog({
        actorUserId: req.user.sub,
        actorRole: req.user.role,
        action: "admin_stepup_failed",
        targetType: "auth",
        targetId: req.user.sub,
      });
      return sendError(res, 403, "HP_ERR_STEPUP_INVALID", "Invalid Authority clearance PIN or OTP code");
    }

    const adminStepUpToken = signAdminStepUpToken(req.user.sub, req.user.role);
    store.writeAuditLog({
      actorUserId: req.user.sub,
      actorRole: req.user.role,
      action: "admin_stepup_verified",
      targetType: "auth",
      targetId: req.user.sub,
    });
    return res.json({
      ok: true,
      adminStepUpToken,
      expiresInSec: 900,
    });
  });

  app.post("/api/auth/revoke-sessions", requireAuth, (req, res) => {
    store.db.prepare("UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL").run(new Date().toISOString(), req.user.sub);
    store.writeAuditLog({ actorUserId: req.user.sub, actorRole: req.user.role, action: "revoke_all_sessions", targetType: "user", targetId: req.user.sub });
    return res.json({ ok: true, revoked: true });
  });

  app.post("/api/auth/refresh", authRateLimit, (req, res) => {
    const { refreshToken } = req.body || {};
    if (!refreshToken) return sendError(res, 400, ERROR_CODES.VALIDATION, "refreshToken is required");
    const row = store.db
      .prepare("SELECT * FROM refresh_tokens WHERE token_hash = ? AND revoked_at IS NULL")
      .get(hashToken(refreshToken));
    if (!row || Date.parse(row.expires_at) < Date.now()) {
      return sendError(res, 401, "HP_ERR_UNAUTHORIZED", "Refresh token expired or revoked");
    }
    store.db.prepare("UPDATE refresh_tokens SET revoked_at = ? WHERE id = ?").run(new Date().toISOString(), row.id);
    const userRow = store.db.prepare("SELECT * FROM users WHERE id = ?").get(row.user_id);
    if (!userRow) return sendError(res, 401, "HP_ERR_UNAUTHORIZED", "User not found");
    return res.json({ ok: true, ...issueAuthSession(userRow) });
  });

  app.post("/api/auth/forgot-password", authRateLimit, (req, res) => {
    const { identifier } = req.body || {};
    if (!identifier) return sendError(res, 400, ERROR_CODES.VALIDATION, "identifier is required");
    const cleanId = String(identifier).trim().toLowerCase();
    const user = store.db.prepare("SELECT id FROM users WHERE lower(email) = ? OR phone = ?").get(cleanId, String(identifier).trim());
    const otpCode = generateOtpCode();
    if (user) {
      store.db
        .prepare("INSERT INTO otp_challenges (id, identifier, purpose, code_hash, expires_at, consumed, created_at) VALUES (?, ?, 'reset', ?, ?, 0, ?)")
        .run(`OTP-${crypto.randomUUID().slice(0, 8)}`, cleanId, hashToken(otpCode), new Date(Date.now() + 10 * 60_000).toISOString(), new Date().toISOString());
    }
    return res.json({
      ok: true,
      message: "If the account exists, an OTP verification code has been issued.",
      ...(isDemoModeEnabled() && user ? { demoOtpCode: otpCode } : {}),
    });
  });

  app.post("/api/auth/reset-password", authRateLimit, (req, res) => {
    const { identifier, code, newPassword } = req.body || {};
    if (!identifier || !code || !newPassword || String(newPassword).length < 6) {
      return sendError(res, 400, ERROR_CODES.VALIDATION, "identifier, code, and newPassword (min 6 chars) are required");
    }
    const cleanId = String(identifier).trim().toLowerCase();
    const challenge = store.db
      .prepare("SELECT * FROM otp_challenges WHERE lower(identifier) = ? AND purpose = 'reset' AND consumed = 0 ORDER BY created_at DESC LIMIT 1")
      .get(cleanId);
    if (!challenge || challenge.code_hash !== hashToken(String(code).trim()) || Date.parse(challenge.expires_at) < Date.now()) {
      return sendError(res, 400, ERROR_CODES.VALIDATION, "Invalid or expired reset OTP");
    }
    const { salt, hash } = hashPassword(newPassword);
    store.db.prepare("UPDATE otp_challenges SET consumed = 1 WHERE id = ?").run(challenge.id);
    store.db.prepare("UPDATE users SET password_hash = ?, password_salt = ? WHERE lower(email) = ? OR phone = ?").run(hash, salt, cleanId, String(identifier).trim());
    return res.json({ ok: true, message: "Password updated" });
  });

  app.post("/api/auth/logout", optionalAuth, (req, res) => {
    const { refreshToken } = req.body || {};
    if (refreshToken) {
      store.db.prepare("UPDATE refresh_tokens SET revoked_at = ? WHERE token_hash = ?").run(new Date().toISOString(), hashToken(refreshToken));
    }
    return res.json({ ok: true });
  });

  app.get("/api/auth/me", requireAuth, (req, res) => {
    const row = store.db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.sub);
    if (!row) return sendError(res, 404, ERROR_CODES.NOT_FOUND, "User not found");
    return res.json({ ok: true, user: formatUserRow(row) });
  });

  const handleProfileUpdate = (req, res) => {
    const {
      preferredLanguage,
      privacyPublicPassport,
      name,
      phone,
      emergencyContact,
      homeCity,
      accessibilityNeeds,
    } = req.body || {};
    const row = store.db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.sub);
    if (!row) return sendError(res, 404, ERROR_CODES.NOT_FOUND, "User not found");

    const nextLang = preferredLanguage === "ta" ? "ta" : preferredLanguage === "en" ? "en" : row.preferred_language;
    const nextPrivacy = typeof privacyPublicPassport === "boolean" ? (privacyPublicPassport ? 1 : 0) : row.privacy_public_passport;
    const nextName = typeof name === "string" && name.trim().length >= 2 ? name.trim().slice(0, 80) : row.name;

    let nextPhone = row.phone;
    if (typeof phone === "string") {
      const cleanedPhone = phone.trim().slice(0, 32) || null;
      if (cleanedPhone && cleanedPhone !== row.phone) {
        const dup = store.db.prepare("SELECT id FROM users WHERE phone = ? AND id != ?").get(cleanedPhone, row.id);
        if (dup) return sendError(res, 409, ERROR_CODES.DUPLICATE, "Phone number already used by another account");
      }
      nextPhone = cleanedPhone;
    }

    const nextEmergency = typeof emergencyContact === "string"
      ? (emergencyContact.trim().slice(0, 40) || null)
      : row.emergency_contact;
    const nextCity = typeof homeCity === "string"
      ? (homeCity.trim().slice(0, 60) || null)
      : row.home_city;
    const nextAccess = typeof accessibilityNeeds === "string" && accessibilityNeeds.trim()
      ? accessibilityNeeds.trim().slice(0, 32)
      : (row.accessibility_needs || "none");

    store.db
      .prepare(
        "UPDATE users SET preferred_language = ?, privacy_public_passport = ?, name = ?, phone = ?, emergency_contact = ?, home_city = ?, accessibility_needs = ? WHERE id = ?"
      )
      .run(nextLang, nextPrivacy, nextName, nextPhone, nextEmergency, nextCity, nextAccess, row.id);

    const updated = store.db.prepare("SELECT * FROM users WHERE id = ?").get(row.id);
    store.writeAuditLog({
      actorUserId: row.id,
      actorRole: row.role,
      action: "profile_updated",
      targetType: "user",
      targetId: row.id,
      details: { name: nextName, homeCity: nextCity, accessibilityNeeds: nextAccess },
    });
    return res.json({ ok: true, user: formatUserRow(updated) });
  };

  app.patch("/api/auth/preferences", requireAuth, handleProfileUpdate);
  app.patch("/api/auth/profile", requireAuth, handleProfileUpdate);
  app.put("/api/auth/profile", requireAuth, handleProfileUpdate);

  // -------- Monuments, Offline Pack, Intelligence & AI --------
  app.get("/api/monuments", (req, res) => {
    const q = String(req.query.q || "").trim().toLowerCase();
    const region = String(req.query.region || "").trim().toLowerCase();
    const rows = store.db.prepare("SELECT * FROM monuments").all().map(formatMonumentRow);
    const filtered = rows.filter((m) => {
      const matchQ = !q || m.name.toLowerCase().includes(q) || m.city.toLowerCase().includes(q) || m.descriptionEn.toLowerCase().includes(q);
      const matchR = !region || m.region.toLowerCase().includes(region);
      return matchQ && matchR;
    });
    return res.json({ ok: true, monuments: filtered });
  });

  app.get("/api/monuments/:id", (req, res) => {
    const row = store.db.prepare("SELECT * FROM monuments WHERE id = ?").get(req.params.id);
    if (!row) return sendError(res, 404, ERROR_CODES.NOT_FOUND, "Monument not found");
    const monument = formatMonumentRow(row);
    const zones = store.state.zones.filter((z) => z.monumentId === monument.id);
    return res.json({ ok: true, monument, zones });
  });

  app.get("/api/monuments/:id/intelligence", (req, res) => {
    const monRow = store.db.prepare("SELECT * FROM monuments WHERE id = ?").get(req.params.id);
    if (!monRow) return sendError(res, 404, ERROR_CODES.NOT_FOUND, "Monument not found");
    const intel = buildVisitorIntelligence({ zones: store.state.zones, monument: monRow });
    return res.json({ ok: true, ...intel });
  });

  app.post("/api/ai/story", async (req, res) => {
    const { monumentId = "brihad-heritage-01", zoneId, language = "en" } = req.body || {};
    const monRow = store.db.prepare("SELECT * FROM monuments WHERE id = ?").get(monumentId);
    if (!monRow) return sendError(res, 404, ERROR_CODES.NOT_FOUND, "Monument not found");
    const zone = zoneId ? store.state.zones.find((z) => z.id === zoneId) : store.state.zones[0];
    const story = await generateHeritageStory({ monument: monRow, zone, language });
    return res.json({ ok: true, ...story });
  });

  app.post("/api/ai/chat", async (req, res) => {
    const { message, language = "en" } = req.body || {};
    const monuments = store.db.prepare("SELECT * FROM monuments").all();
    const reply = await answerVisitorChat({
      message,
      language,
      monuments,
      zones: store.state.zones,
      facts: store.state.verifiedFacts,
    });
    return res.json({ ok: true, ...reply });
  });

  app.post("/api/ai/analyze-place", optionalAuth, async (req, res) => {
    const { imageBase64, photoDataUrl, lat, lng, locationHint = "", language = "en" } = req.body || {};
    const monuments = store.db.prepare("SELECT * FROM monuments").all();
    const analysis = await analyzeGeoTaggedPlace({
      env: null,
      imageBase64: imageBase64 || photoDataUrl || "",
      lat,
      lng,
      locationHint,
      language,
      monuments,
      zones: store.state.zones,
      geminiApiKey: process.env.GEMINI_API_KEY || "",
    });
    return res.json(analysis);
  });

  app.get("/api/offline-pack", (_req, res) => {
    const monuments = store.db.prepare("SELECT * FROM monuments").all().map(formatMonumentRow);
    const { site, zones, verifiedFacts, artisans } = store.state;
    res.json({
      downloadedAt: new Date().toISOString(),
      protocol: PROTOCOL_VERSIONS.api,
      site,
      monuments,
      zones: zones.map((z) => ({
        id: z.id,
        monumentId: z.monumentId,
        name: z.name,
        nameTa: z.nameTa,
        nodeId: z.nodeId,
        coords: z.coords,
        bleMinor: z.bleMinor,
        exitGate: z.exitGate,
        ancientScience: z.ancientScience,
      })),
      verifiedFacts,
      artisans: artisans.map((a) => ({
        ...a,
        sampleToken: signArtisanPayload(a.id),
      })),
    });
  });

  // -------- Tickets & Digital Heritage Passport --------
  app.post("/api/tickets", requireAuth, (req, res) => {
    const { monumentId = "brihad-heritage-01", visitDate, timeSlot = "07:00 - 09:00", visitorCount = 1 } = req.body || {};
    const mon = store.db.prepare("SELECT id, name FROM monuments WHERE id = ?").get(monumentId);
    if (!mon) return sendError(res, 404, ERROR_CODES.NOT_FOUND, "Monument not found");
    const count = Math.max(1, Math.min(12, Number(visitorCount) || 1));
    const dateStr = typeof visitDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(visitDate) ? visitDate : new Date().toISOString().slice(0, 10);
    const ticketId = `TKT-${Math.floor(100000 + Math.random() * 899999)}`;
    const qrToken = signTicketQr(ticketId, req.user.sub, monumentId);
    const now = new Date().toISOString();

    store.db
      .prepare("INSERT INTO tickets (id, user_id, monument_id, visit_date, time_slot, visitor_count, status, qr_token, created_at) VALUES (?, ?, ?, ?, ?, ?, 'booked', ?, ?)")
      .run(ticketId, req.user.sub, monumentId, dateStr, String(timeSlot).slice(0, 40), count, qrToken, now);

    return res.status(201).json({
      ok: true,
      ticket: { id: ticketId, userId: req.user.sub, monumentId, monumentName: mon.name, visitDate: dateStr, timeSlot, visitorCount: count, status: "booked", qrToken, createdAt: now },
    });
  });

  app.get("/api/tickets", requireAuth, (req, res) => {
    const rows = store.db
      .prepare(`
        SELECT t.*, m.name AS monument_name, m.city AS monument_city
        FROM tickets t JOIN monuments m ON t.monument_id = m.id
        WHERE t.user_id = ? ORDER BY t.created_at DESC
      `)
      .all(req.user.sub);
    return res.json({
      ok: true,
      tickets: rows.map((r) => ({
        id: r.id,
        monumentId: r.monument_id,
        monumentName: r.monument_name,
        monumentCity: r.monument_city,
        visitDate: r.visit_date,
        timeSlot: r.time_slot,
        visitorCount: r.visitor_count,
        status: r.status,
        qrToken: r.qr_token,
        checkedInAt: r.checked_in_at,
        createdAt: r.created_at,
      })),
    });
  });

  app.post("/api/tickets/verify", requireAuth, requireRoles(AUTHORITY_ROLES, logDeniedRbac), (req, res) => {
    const check = verifyTicketQr(req.body?.qrToken);
    if (!check.valid) return res.json({ ok: true, valid: false, reason: check.reason });
    const tkt = store.db.prepare("SELECT * FROM tickets WHERE id = ?").get(check.ticketId);
    if (!tkt) return res.json({ ok: true, valid: false, reason: "Ticket not found in database" });

    const now = new Date().toISOString();
    if (tkt.status === "booked") {
      store.db.prepare("UPDATE tickets SET status = 'checked_in', checked_in_at = ? WHERE id = ?").run(now, tkt.id);
      const hasStamp = store.db.prepare("SELECT id FROM passport_stamps WHERE user_id = ? AND monument_id = ?").get(tkt.user_id, tkt.monument_id);
      if (!hasStamp) {
        store.db
          .prepare("INSERT INTO passport_stamps (id, user_id, monument_id, ticket_id, badge_title, earned_at) VALUES (?, ?, ?, ?, ?, ?)")
          .run(`PASS-${crypto.randomUUID().slice(0, 6)}`, tkt.user_id, tkt.monument_id, tkt.id, "Verified Heritage Guardian", now);
      }
      store.writeAuditLog({ actorUserId: req.user.sub, actorRole: req.user.role, action: "ticket_checkin", targetType: "ticket", targetId: tkt.id });
    }
    return res.json({ ok: true, valid: true, ticket: { ...tkt, status: "checked_in" } });
  });

  app.get("/api/passport", requireAuth, (req, res) => {
    const user = formatUserRow(store.db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.sub));
    const stamps = store.db
      .prepare(`
        SELECT p.*, m.name AS monument_name, m.city
        FROM passport_stamps p JOIN monuments m ON p.monument_id = m.id
        WHERE p.user_id = ? ORDER BY p.earned_at DESC
      `)
      .all(req.user.sub);
    return res.json({
      ok: true,
      privacyPublicPassport: user?.privacyPublicPassport || false,
      passportId: `HP-PASS-${req.user.sub.slice(-6).toUpperCase()}`,
      stamps: stamps.map((s) => ({
        id: s.id,
        monumentId: s.monument_id,
        monumentName: s.monument_name,
        city: s.city,
        badgeTitle: s.badge_title,
        earnedAt: s.earned_at,
      })),
    });
  });

  // -------- Hardware Node Registry, Telemetry & BLE (HP-HW/1.0, HP-BLE/1.0) --------
  app.get("/api/nodes", requireAuth, requireRoles(AUTHORITY_ROLES, logDeniedRbac), (_req, res) => {
    res.json({ ok: true, protocol: PROTOCOL_VERSIONS.hardware, nodes: getNodesWithStatus() });
  });

  app.post("/api/nodes/register", (req, res) => {
    const { nodeId, zoneId, firmwareVersion, bleMinor, ipAddress, capabilities } = req.body || {};
    const auth = verifyHardwareAuth(req, { nodeId, zoneId }, nodeSharedSecret);
    if (!auth.authenticated) return sendError(res, 401, ERROR_CODES.NODE_AUTH, auth.reason);
    if (!nodeId || typeof nodeId !== "string" || !zoneId || typeof zoneId !== "string") {
      return sendError(res, 400, ERROR_CODES.VALIDATION, "nodeId and zoneId are required");
    }
    const zone = store.state.zones.find((z) => z.id === zoneId.trim());
    if (!zone) return sendError(res, 404, ERROR_CODES.UNKNOWN_ZONE, `Unknown zoneId: ${zoneId}`);
    const node = upsertNodeRecord({ nodeId: nodeId.trim(), zone, firmwareVersion, bleMinor, ipAddress, capabilities });
    store.save();
    broadcastState("node_status", { nodeId: node.nodeId, zoneId: zone.id, status: "online" });
    return res.json({ ok: true, protocol: PROTOCOL_VERSIONS.hardware, node: { ...node, status: "online" }, directives: buildNodeDirectives(zone, node) });
  });

  app.post("/api/nodes/:nodeId/heartbeat", (req, res) => {
    const node = (store.state.nodes || []).find((n) => n.nodeId === req.params.nodeId);
    if (!node) return sendError(res, 404, ERROR_CODES.UNKNOWN_NODE, `Unknown nodeId: ${req.params.nodeId}`);
    const auth = verifyHardwareAuth(req, { nodeId: node.nodeId, zoneId: node.zoneId }, nodeSharedSecret);
    if (!auth.authenticated) return sendError(res, 401, ERROR_CODES.NODE_AUTH, auth.reason);
    const zone = store.state.zones.find((z) => z.id === node.zoneId) || store.state.zones[0];
    const updatedNode = upsertNodeRecord({ nodeId: node.nodeId, zone, seq: typeof req.body?.seq === "number" ? req.body.seq : undefined, health: req.body?.health });
    store.save();
    return res.json({ ok: true, protocol: PROTOCOL_VERSIONS.hardware, node: { ...updatedNode, status: "online" }, directives: buildNodeDirectives(zone, updatedNode) });
  });

  app.get("/api/nodes/:nodeId/directives", (req, res) => {
    const node = (store.state.nodes || []).find((n) => n.nodeId === req.params.nodeId);
    if (!node) return sendError(res, 404, ERROR_CODES.UNKNOWN_NODE, `Unknown nodeId: ${req.params.nodeId}`);
    const zone = store.state.zones.find((z) => z.id === node.zoneId);
    if (!zone) return sendError(res, 404, ERROR_CODES.UNKNOWN_ZONE, `Zone not found for node ${node.nodeId}`);
    return res.json({ ok: true, protocol: PROTOCOL_VERSIONS.hardware, node: { ...node, status: computeNodeStatus(node.lastSeenAt) }, directives: buildNodeDirectives(zone, node) });
  });

  app.post("/api/telemetry", (req, res) => {
    const auth = verifyHardwareAuth(req, { nodeId: req.body?.nodeId || "", zoneId: req.body?.zoneId || "" }, nodeSharedSecret);
    if (!auth.authenticated) return sendError(res, 401, ERROR_CODES.NODE_AUTH, auth.reason);
    const result = ingestTelemetry(req.body);
    if (!result.ok) return sendError(res, result.status, result.code, result.message, result.details);
    return res.json({ ok: true, protocol: PROTOCOL_VERSIONS.hardware, zone: result.zone, node: result.node, directives: result.directives });
  });

  app.post("/api/ble/localize", (req, res) => {
    const result = localizeFromBleReadings(store.state.zones, req.body?.readings);
    if (!result.matched) return sendError(res, 400, ERROR_CODES.VALIDATION, result.reason);
    const zone = store.state.zones.find((z) => z.id === result.zoneId);
    const dispersal = computeDispersalRoutes(store.state.zones).find((d) => d.fromZoneId === result.zoneId);
    return res.json({ ok: true, ...result, zone, evacuationRoute: dispersal || null });
  });

  function formatActivityRow(r) {
    return {
      id: r.id,
      userId: r.user_id,
      title: r.title,
      category: r.category,
      durationMin: r.duration_min,
      preferredPeriod: r.preferred_period,
      scheduledTime: r.scheduled_time,
      locationName: r.location_name,
      lat: r.lat,
      lng: r.lng,
      zoneId: r.zone_id,
      assignedTo: r.assigned_to,
      notes: r.notes,
      status: r.status,
      createdAt: r.created_at,
    };
  }

  function handleLiveDecisions(req, res) {
    const src = req.method === "POST" ? req.body || {} : req.query || {};
    const monuments = store.db.prepare("SELECT * FROM monuments").all().map(formatMonumentRow);
    let userRow = null;
    let savedActivities = [];
    if (req.user?.sub) {
      userRow = store.db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.sub);
      savedActivities = store.db
        .prepare("SELECT * FROM user_activities WHERE user_id = ? AND status != 'completed' ORDER BY created_at ASC")
        .all(req.user.sub)
        .map(formatActivityRow);
    }
    const reqActs = Array.isArray(src.activities) ? src.activities : savedActivities;
    const evaluation = evaluateVisitorLiveDecisions(getPublicState(), {
      lat: src.lat,
      lng: src.lng,
      localHour: src.hour ?? src.localHour,
      localMinute: src.minute ?? src.localMinute,
      availableMinutes: src.availableMinutes,
      locationLabel: src.locationLabel,
      accessibilityNeeds: src.accessibilityNeeds || userRow?.accessibility_needs || "none",
      activities: reqActs,
      monuments,
    });
    return res.json({ ok: true, ...evaluation, activities: savedActivities });
  }

  // -------- Real-Location Google Map Discovery, Routing & Map AI --------
  app.get("/api/places/reverse", async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return sendError(res, 400, ERROR_CODES.VALIDATION, "lat and lng required");
    return res.json(await reverseGeocode(lat, lng));
  });

  app.get("/api/places/geocode", async (req, res) => {
    const q = String(req.query.q || "");
    if (q.trim().length < 2) return sendError(res, 400, ERROR_CODES.VALIDATION, "Search query q required");
    const lat = req.query.lat != null ? Number(req.query.lat) : null;
    const lng = req.query.lng != null ? Number(req.query.lng) : null;
    return res.json({ ok: true, results: await searchPlacesByText(q, lat, lng) });
  });

  app.get("/api/places/nearby", async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return sendError(res, 400, ERROR_CODES.VALIDATION, "Valid lat and lng required");
    const radiusKm = Number(req.query.radiusKm || 5);
    const localHour = req.query.localHour != null ? Number(req.query.localHour) : null;
    return res.json(await discoverRealNearbyPlaces(lat, lng, { radiusKm, localHour }));
  });

  app.get("/api/places/route", async (req, res) => {
    const fromLat = Number(req.query.fromLat);
    const fromLng = Number(req.query.fromLng);
    const toLat = Number(req.query.toLat);
    const toLng = Number(req.query.toLng);
    const mode = String(req.query.mode || "auto");
    const localHour = req.query.localHour != null ? Number(req.query.localHour) : null;
    if (![fromLat, fromLng, toLat, toLng].every(Number.isFinite)) {
      return sendError(res, 400, ERROR_CODES.VALIDATION, "fromLat, fromLng, toLat, toLng required");
    }
    return res.json(await computeRoadRoute({ fromLat, fromLng, toLat, toLng, mode, localHour }));
  });

  app.post("/api/ai/map-decision", optionalAuth, async (req, res) => {
    const body = req.body || {};
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return sendError(res, 400, ERROR_CODES.VALIDATION, "Valid GPS coordinates (lat, lng) are required for Map AI");
    }
    let savedActivities = [];
    if (req.user?.sub) {
      savedActivities = store.db
        .prepare("SELECT * FROM user_activities WHERE user_id = ? AND status != 'completed' ORDER BY created_at ASC")
        .all(req.user.sub)
        .map(formatActivityRow);
    }
    let places = Array.isArray(body.places) ? body.places : [];
    let locationName = body.locationName ? String(body.locationName).trim() : "";
    const localHour = Number.isFinite(Number(body.localHour)) ? Number(body.localHour) : new Date().getHours();
    const localMinute = Number.isFinite(Number(body.localMinute)) ? Number(body.localMinute) : new Date().getMinutes();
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
      env: null,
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
    return res.json(plan);
  });

  // -------- Assigned Activities & Time/Location On-the-Spot Decision Maker --------
  app.get("/api/decisions/live", optionalAuth, handleLiveDecisions);
  app.post("/api/decisions/live", optionalAuth, handleLiveDecisions);

  app.get("/api/activities", requireAuth, (req, res) => {
    const includeAll = req.query.all === "true" && AUTHORITY_ROLES.includes(req.user.role);
    const rows = includeAll
      ? store.db.prepare("SELECT * FROM user_activities ORDER BY created_at DESC LIMIT 80").all()
      : store.db.prepare("SELECT * FROM user_activities WHERE user_id = ? ORDER BY created_at DESC").all(req.user.sub);
    return res.json({ ok: true, activities: rows.map(formatActivityRow) });
  });

  app.post("/api/activities", requireAuth, (req, res) => {
    const {
      title,
      category = "custom",
      durationMin = 30,
      preferredPeriod = "mid_break",
      scheduledTime = null,
      locationName = null,
      lat = null,
      lng = null,
      zoneId = null,
      assignedTo = null,
      notes = null,
    } = req.body || {};
    if (!title || String(title).trim().length < 2) {
      return sendError(res, 400, ERROR_CODES.VALIDATION, "Activity title is required");
    }
    const id = `ACT-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const safeAssign = AUTHORITY_ROLES.includes(req.user.role) && assignedTo ? String(assignedTo).trim().slice(0, 80) : null;
    store.db
      .prepare(
        `INSERT INTO user_activities (id, user_id, title, category, duration_min, preferred_period, scheduled_time, location_name, lat, lng, zone_id, assigned_to, notes, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'planned', ?)`
      )
      .run(
        id,
        req.user.sub,
        String(title).trim().slice(0, 100),
        String(category).trim().slice(0, 32) || "custom",
        Math.max(5, Math.min(360, Number(durationMin || 30))),
        ["before_visit", "mid_break", "after_visit", "flexible"].includes(preferredPeriod) ? preferredPeriod : "mid_break",
        scheduledTime ? String(scheduledTime).slice(0, 16) : null,
        locationName ? String(locationName).trim().slice(0, 80) : null,
        Number.isFinite(Number(lat)) ? Number(lat) : null,
        Number.isFinite(Number(lng)) ? Number(lng) : null,
        zoneId ? String(zoneId).slice(0, 50) : null,
        safeAssign,
        notes ? String(notes).trim().slice(0, 200) : null,
        now
      );
    const created = formatActivityRow(store.db.prepare("SELECT * FROM user_activities WHERE id = ?").get(id));
    return res.status(201).json({ ok: true, activity: created });
  });

  app.patch("/api/activities/:id", requireAuth, (req, res) => {
    const existing = store.db.prepare("SELECT * FROM user_activities WHERE id = ?").get(req.params.id);
    if (!existing) return sendError(res, 404, ERROR_CODES.NOT_FOUND, "Activity not found");
    if (existing.user_id !== req.user.sub && !AUTHORITY_ROLES.includes(req.user.role)) {
      return sendError(res, 403, ERROR_CODES.FORBIDDEN, "Cannot modify another user's activity");
    }
    const { status, title, durationMin, preferredPeriod, notes } = req.body || {};
    const nextStatus = ["planned", "in_progress", "completed", "cancelled"].includes(status) ? status : existing.status;
    const nextTitle = typeof title === "string" && title.trim() ? title.trim().slice(0, 100) : existing.title;
    const nextDur = durationMin != null ? Math.max(5, Math.min(360, Number(durationMin))) : existing.duration_min;
    const nextPeriod = ["before_visit", "mid_break", "after_visit", "flexible"].includes(preferredPeriod) ? preferredPeriod : existing.preferred_period;
    const nextNotes = typeof notes === "string" ? notes.trim().slice(0, 200) : existing.notes;
    store.db
      .prepare("UPDATE user_activities SET status = ?, title = ?, duration_min = ?, preferred_period = ?, notes = ? WHERE id = ?")
      .run(nextStatus, nextTitle, nextDur, nextPeriod, nextNotes, existing.id);
    const updated = formatActivityRow(store.db.prepare("SELECT * FROM user_activities WHERE id = ?").get(existing.id));
    return res.json({ ok: true, activity: updated });
  });

  app.delete("/api/activities/:id", requireAuth, (req, res) => {
    const existing = store.db.prepare("SELECT * FROM user_activities WHERE id = ?").get(req.params.id);
    if (!existing) return sendError(res, 404, ERROR_CODES.NOT_FOUND, "Activity not found");
    if (existing.user_id !== req.user.sub && !AUTHORITY_ROLES.includes(req.user.role)) {
      return sendError(res, 403, ERROR_CODES.FORBIDDEN, "Cannot delete another user's activity");
    }
    store.db.prepare("DELETE FROM user_activities WHERE id = ?").run(existing.id);
    return res.json({ ok: true, deletedId: existing.id });
  });

  app.get("/api/admin/decisions", requireAuth, requireRoles(AUTHORITY_ROLES, logDeniedRbac), (_req, res) => {
    const evaluation = evaluateAdminDecisions(getPublicState());
    return res.json({ ok: true, ...evaluation });
  });

  app.post("/api/admin/decisions/apply", requireAuth, requireRoles(AUTHORITY_ROLES, logDeniedRbac), (req, res) => {
    const { actionType, actionPayload = {}, decisionId = "manual" } = req.body || {};
    if (!actionType) return sendError(res, 400, ERROR_CODES.VALIDATION, "actionType is required");

    const criticalActions = new Set(["engage_recovery_lock", "release_recovery_lock", "activate_dispersal_diversion"]);
    if (criticalActions.has(actionType)) {
      const stepToken = req.get("x-hp-admin-stepup") || "";
      const stepCheck = verifyAdminStepUpToken(stepToken, req.user.sub);
      if (!stepCheck.valid) {
        logDeniedRbac(req);
        return res.status(403).json({
          ok: false,
          protocol: PROTOCOL_VERSIONS.api,
          error: {
            code: "HP_ERR_STEPUP_REQUIRED",
            message: "Secondary Admin Security Clearance required to execute lock or gate diversion decisions",
          },
        });
      }
    }

    let summary = "Operational decision executed";
    if (actionType === "engage_recovery_lock" || actionType === "release_recovery_lock") {
      const zone = store.state.zones.find((z) => z.id === actionPayload.zoneId);
      if (!zone) return sendError(res, 404, ERROR_CODES.UNKNOWN_ZONE, "Target zone not found");
      zone.recoveryLocked = actionType === "engage_recovery_lock";
      zone.lockUntil = zone.recoveryLocked ? new Date(Date.now() + 30 * 60_000).toISOString() : null;
      if (!zone.recoveryLocked && zone.stressScore >= (zone.criticalThreshold || 85)) zone.stressScore = 58;
      summary = `${zone.name} ${zone.recoveryLocked ? "locked for 30-min conservation recovery" : "reopened safely"}`;
    } else if (actionType === "activate_dispersal_diversion") {
      const fromZone = store.state.zones.find((z) => z.id === actionPayload.fromZoneId);
      const toZone = store.state.zones.find((z) => z.id === actionPayload.toZoneId);
      if (fromZone && toZone && fromZone.occupancy > 5) {
        const shift = Math.min(8, fromZone.occupancy);
        fromZone.occupancy = Math.max(0, fromZone.occupancy - shift);
        toZone.occupancy = toZone.occupancy + shift;
        fromZone.stressScore = Math.max(20, fromZone.stressScore - 10);
        summary = `Diverted ${shift} queued visitors from ${fromZone.name} to ${toZone.name}`;
      } else {
        summary = "Dispersal advisory broadcast to gate stewards";
      }
    } else if (actionType === "dispatch_security_sos") {
      const alert = store.state.sosAlerts.find((a) => a.id === actionPayload.alertId);
      if (!alert) return sendError(res, 404, ERROR_CODES.NOT_FOUND, "SOS alert not found");
      alert.status = "dispatched";
      alert.assignedOfficerId = req.user.sub;
      summary = `Security officer assigned to ${alert.id} (${alert.zoneId})`;
    } else if (actionType === "advance_photo_queue") {
      const spot = advancePhotoQueue(store.state.photoSpots, actionPayload.spotId);
      if (!spot) return sendError(res, 404, ERROR_CODES.NOT_FOUND, "Photo spot not found");
      summary = `Advanced 90s virtual queue at ${spot.name}`;
    } else if (actionType === "assign_maintenance_triage") {
      const report = store.state.damageReports.find((r) => r.id === actionPayload.reportId);
      if (!report) return sendError(res, 404, ERROR_CODES.NOT_FOUND, "Damage report not found");
      report.status = "in_progress";
      report.assignedTo = actionPayload.assignedTo || req.user.name;
      summary = `Assigned crew to ${report.id} in ${report.zoneId}`;
    } else if (actionType === "log_status_check") {
      summary = "Hourly heritage operations check verified";
    } else {
      return sendError(res, 400, ERROR_CODES.VALIDATION, `Unsupported decision actionType: ${actionType}`);
    }

    store.save();
    store.writeAuditLog({
      actorUserId: req.user.sub,
      actorRole: req.user.role,
      action: "decision_executed",
      targetType: "decision",
      targetId: String(decisionId),
      details: { actionType, summary, actionPayload },
    });
    broadcastState("decision_applied", { decisionId, actionType, summary });

    return res.json({
      ok: true,
      summary,
      updatedDecisions: evaluateAdminDecisions(getPublicState()),
      state: getPublicState(),
    });
  });

  // -------- Protected Operations & Crowd Control Routes --------
  app.post("/api/zones/:id/recovery-lock", requireAuth, requireRoles([ROLES.ADMIN, ROLES.CONSERVATION], logDeniedRbac), requireAdminStepUp(logDeniedRbac), (req, res) => {
    const zone = store.state.zones.find((z) => z.id === req.params.id);
    if (!zone) return sendError(res, 404, ERROR_CODES.UNKNOWN_ZONE, "Zone not found");
    zone.recoveryLocked = Boolean(req.body?.locked);
    zone.lockUntil = zone.recoveryLocked ? new Date(Date.now() + 30 * 60_000).toISOString() : null;
    if (!zone.recoveryLocked && zone.stressScore >= (zone.criticalThreshold || 85)) {
      zone.stressScore = 62;
    }
    store.save();
    store.writeAuditLog({
      actorUserId: req.user.sub,
      actorRole: req.user.role,
      action: zone.recoveryLocked ? "engage_recovery_lock" : "release_recovery_lock",
      targetType: "zone",
      targetId: zone.id,
      details: { clearanceNote: req.body?.note || "" },
    });
    broadcastState("zone_lock", { zoneId: zone.id, recoveryLocked: zone.recoveryLocked });
    return res.json({ ok: true, zone });
  });

  app.get("/api/zones/:id/quiet-path", (req, res) => {
    const paths = recommendQuietPaths(store.state.zones, req.params.id);
    res.json({ currentZoneId: req.params.id, recommendations: paths });
  });

  app.post("/api/simulate/flow", requireAuth, requireRoles(AUTHORITY_ROLES, logDeniedRbac), (req, res) => {
    const result = simulateFestivalFlow(store.state.zones, req.body || {});
    res.json({ ...result, simulated: true });
  });

  app.get("/api/evacuation/dispersal", (req, res) => {
    const closed = typeof req.query.closed === "string" ? req.query.closed.split(",").filter(Boolean) : [];
    const routes = computeDispersalRoutes(store.state.zones, closed);
    res.json({ closedExitIds: closed, routes });
  });

  // -------- Photo Chokepoint Queue --------
  app.post("/api/photo-queue/:spotId/join", optionalAuth, (req, res) => {
    const visitorLabel = req.body?.visitorName || req.user?.name;
    const result = joinPhotoQueue(store.state.photoSpots, req.params.spotId, visitorLabel);
    if (!result) return sendError(res, 404, ERROR_CODES.NOT_FOUND, "Photo spot not found");
    store.save();
    broadcastState("photo_queue", { spotId: req.params.spotId });
    return res.json(result);
  });

  app.post("/api/photo-queue/:spotId/advance", requireAuth, requireRoles(AUTHORITY_ROLES, logDeniedRbac), (req, res) => {
    const spot = advancePhotoQueue(store.state.photoSpots, req.params.spotId);
    if (!spot) return sendError(res, 404, ERROR_CODES.NOT_FOUND, "Photo spot not found");
    store.save();
    broadcastState("photo_queue", { spotId: req.params.spotId });
    return res.json({ ok: true, spot });
  });

  // -------- Citizen Damage Triage & Protected Status Updates --------
  app.post("/api/damage-reports", optionalAuth, async (req, res) => {
    const { zoneId } = req.body || {};
    if (!store.state.zones.some((z) => z.id === zoneId)) {
      return sendError(res, 400, ERROR_CODES.UNKNOWN_ZONE, "Valid zoneId is required");
    }
    const result = await triageDamageReport(store.state.damageReports, {
      ...req.body,
      reporterName: req.body?.reporterName || req.user?.name || "Citizen Visitor",
    });
    if (req.user?.sub) result.ticket.userId = req.user.sub;
    store.save();
    broadcastState("damage_report", { ticketId: result.ticket.id, zoneId, ticket: result.ticket });
    return res.status(201).json(result);
  });

  app.patch("/api/damage-reports/:id", requireAuth, requireRoles([ROLES.ADMIN, ROLES.CONSERVATION, ROLES.MAINTENANCE], logDeniedRbac), (req, res) => {
    const report = store.state.damageReports.find((r) => r.id === req.params.id);
    if (!report) return sendError(res, 404, ERROR_CODES.NOT_FOUND, "Report not found");
    if (req.body?.status) report.status = req.body.status;
    if (req.body?.assignedOfficerId !== undefined) report.assignedOfficerId = req.body.assignedOfficerId;
    store.save();
    store.writeAuditLog({ actorUserId: req.user.sub, actorRole: req.user.role, action: "update_damage_report", targetType: "damage_report", targetId: report.id, details: { status: report.status } });
    broadcastState("damage_report", { ticketId: report.id, status: report.status });
    return res.json({ ok: true, report });
  });

  app.delete("/api/damage-reports/:id", requireAuth, (req, res) => {
    const idx = store.state.damageReports.findIndex((r) => r.id === req.params.id);
    if (idx === -1) return sendError(res, 404, ERROR_CODES.NOT_FOUND, "Damage report not found");
    const report = store.state.damageReports[idx];
    const isAuthority = AUTHORITY_ROLES.includes(req.user.role);
    const ownsByUserId = report.userId && report.userId === req.user.sub;
    let ownsLegacyByName = false;
    if (!report.userId && report.reporterName) {
      const caller = store.db.prepare("SELECT name FROM users WHERE id = ?").get(req.user.sub);
      if (caller?.name && caller.name.trim().toLowerCase() === String(report.reporterName).trim().toLowerCase()) {
        ownsLegacyByName = true;
      }
    }
    if (!isAuthority && !ownsByUserId && !ownsLegacyByName) {
      logDeniedRbac(req);
      return sendError(res, 403, ERROR_CODES.FORBIDDEN, "You may only delete your own damage report.");
    }
    store.state.damageReports.splice(idx, 1);
    store.save();
    store.writeAuditLog({
      actorUserId: req.user.sub,
      actorRole: req.user.role,
      action: "delete_damage_report",
      targetType: "damage_report",
      targetId: report.id,
      details: { zoneId: report.zoneId, ownerUserId: report.userId || null },
    });
    broadcastState("damage_deleted", { reportId: report.id, zoneId: report.zoneId });
    return res.json({ ok: true, deletedId: report.id });
  });

  // -------- Emergency SOS & SMS Gateway --------
  app.post("/api/sos", sosRateLimit, optionalAuth, (req, res) => {
    const result = createSosRecord({ ...(req.body || {}), userId: req.user?.sub });
    if (!result.ok) return sendError(res, result.status, result.code, result.message);
    return res.status(201).json({
      ok: true,
      protocol: PROTOCOL_VERSIONS.api,
      deliveryConfirmed: true,
      alert: result.alert,
      evacuationRoute: result.evacuationRoute,
      smsAck: result.smsAck,
    });
  });

  app.post("/api/sms/inbound", sosRateLimit, (req, res) => {
    const rawSms = req.body?.rawSms || req.body?.body || req.body?.Body || "";
    const fromPhone = req.body?.from || req.body?.From || "";
    if (!rawSms) return sendError(res, 400, ERROR_CODES.MALFORMED_SMS, "rawSms or body SMS text is required");
    const result = createSosRecord({ rawSms, visitorName: fromPhone ? `SMS ${fromPhone}` : undefined });
    if (!result.ok) return sendError(res, result.status, result.code, result.message);
    return res.status(201).json({ ok: true, protocol: PROTOCOL_VERSIONS.sms, alert: result.alert, evacuationRoute: result.evacuationRoute, smsAck: result.smsAck });
  });

  app.patch("/api/sos/:id", requireAuth, requireRoles([ROLES.ADMIN, ROLES.SECURITY], logDeniedRbac), (req, res) => {
    const alert = store.state.sosAlerts.find((a) => a.id === req.params.id);
    if (!alert) return sendError(res, 404, ERROR_CODES.NOT_FOUND, "SOS alert not found");
    if (req.body?.status) {
      alert.status = req.body.status;
      if (req.body.status === "resolved") alert.resolvedAt = new Date().toISOString();
    }
    if (req.body?.assignedOfficerId !== undefined) alert.assignedOfficerId = req.body.assignedOfficerId;
    store.save();
    store.writeAuditLog({ actorUserId: req.user.sub, actorRole: req.user.role, action: "update_sos", targetType: "sos", targetId: alert.id, details: { status: alert.status } });
    broadcastState("sos", { alertId: alert.id, status: alert.status });
    return res.json({ ok: true, alert });
  });

  app.delete("/api/sos/:id", requireAuth, (req, res) => {
    const idx = store.state.sosAlerts.findIndex((a) => a.id === req.params.id);
    if (idx === -1) return sendError(res, 404, ERROR_CODES.NOT_FOUND, "SOS alert not found");
    const alert = store.state.sosAlerts[idx];
    const isAuthority = AUTHORITY_ROLES.includes(req.user.role);
    const ownsByUserId = alert.userId && alert.userId === req.user.sub;
    let ownsLegacyByName = false;
    if (!alert.userId && alert.visitorName) {
      const caller = store.db.prepare("SELECT name FROM users WHERE id = ?").get(req.user.sub);
      if (caller?.name && caller.name.trim().toLowerCase() === String(alert.visitorName).trim().toLowerCase()) {
        ownsLegacyByName = true;
      }
    }
    if (!isAuthority && !ownsByUserId && !ownsLegacyByName) {
      logDeniedRbac(req);
      return sendError(res, 403, ERROR_CODES.FORBIDDEN, "You may only delete your own SOS request.");
    }
    store.state.sosAlerts.splice(idx, 1);
    store.save();
    store.writeAuditLog({
      actorUserId: req.user.sub,
      actorRole: req.user.role,
      action: "delete_sos",
      targetType: "sos",
      targetId: alert.id,
      details: { zoneId: alert.zoneId, ownerUserId: alert.userId || null },
    });
    broadcastState("sos_deleted", { alertId: alert.id, zoneId: alert.zoneId });
    return res.json({ ok: true, deletedId: alert.id });
  });

  // -------- Artisans, Provenance & Fact Check --------
  app.get("/api/artisans", (_req, res) => {
    const enriched = store.state.artisans.map((a) => ({ ...a, signedToken: signArtisanPayload(a.id) }));
    res.json({ artisans: enriched });
  });

  app.post("/api/artisans/verify", (req, res) => {
    res.json(verifyArtisanToken(store.state.artisans, req.body?.token));
  });

  app.post("/api/fact-check", (req, res) => {
    res.json(factCheckClaim(store.state.verifiedFacts, req.body?.claim));
  });

  app.get("/api/fair-fare", (req, res) => {
    res.json(calculateFairFare(req.query.km, req.query.type));
  });

  // -------- Protected Admin Endpoints (Analytics, Users, Thresholds, Audit Logs, Artisans) --------
  app.get("/api/admin/analytics", requireAuth, requireRoles(AUTHORITY_ROLES, logDeniedRbac), (_req, res) => {
    const history = store.db
      .prepare("SELECT zone_id, occupancy, stress_score, temp_c, humidity_pct, simulated, recorded_at FROM telemetry_history ORDER BY id DESC LIMIT 100")
      .all();
    const ticketSummary = store.db
      .prepare("SELECT status, COUNT(*) AS count, COALESCE(SUM(visitor_count), 0) AS visitors FROM tickets GROUP BY status")
      .all();
    const avgStress = store.state.zones.length
      ? Math.round(store.state.zones.reduce((s, z) => s + z.stressScore, 0) / store.state.zones.length)
      : 0;
    return res.json({
      ok: true,
      summary: {
        totalOccupancy: store.state.zones.reduce((s, z) => s + z.occupancy, 0),
        activeZones: store.state.zones.length,
        criticalZones: store.state.zones.filter((z) => z.stressScore >= (z.criticalThreshold || 85) || z.recoveryLocked).length,
        averageStressBudget: avgStress,
        openSosCount: store.state.sosAlerts.filter((a) => a.status !== "resolved").length,
        openDamageCount: store.state.damageReports.filter((d) => d.status !== "resolved").length,
      },
      ticketSummary,
      telemetryHistory: history.reverse(),
    });
  });

  app.get("/api/admin/analytics/export", requireAuth, requireRoles(AUTHORITY_ROLES, logDeniedRbac), (req, res) => {
    const rows = store.db
      .prepare("SELECT zone_id, occupancy, stress_score, temp_c, humidity_pct, co2_ppm, noise_db, vibration_g, simulated, recorded_at FROM telemetry_history ORDER BY id DESC LIMIT 200")
      .all();
    const header = "zone_id,occupancy,stress_score,temp_c,humidity_pct,co2_ppm,noise_db,vibration_g,simulated,recorded_at";
    const lines = rows.map((r) =>
      [r.zone_id, r.occupancy, r.stress_score, r.temp_c, r.humidity_pct, r.co2_ppm, r.noise_db, r.vibration_g, r.simulated, r.recorded_at].join(",")
    );
    const csv = [header, ...lines].join("\n");
    if (req.query.download === "1") {
      res.setHeader("Content-Disposition", 'attachment; filename="heritagepulse-analytics.csv"');
    }
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    return res.send(csv);
  });

  app.get("/api/admin/users", requireAuth, requireRoles([ROLES.ADMIN], logDeniedRbac), (_req, res) => {
    const rows = store.db.prepare("SELECT * FROM users ORDER BY created_at DESC").all();
    return res.json({ ok: true, users: rows.map(formatUserRow) });
  });

  app.patch("/api/admin/users/:id/role", requireAuth, requireRoles([ROLES.ADMIN], logDeniedRbac), requireAdminStepUp(logDeniedRbac), (req, res) => {
    const { role } = req.body || {};
    if (!Object.values(ROLES).includes(role)) {
      return sendError(res, 400, ERROR_CODES.VALIDATION, "Invalid role");
    }
    const existing = store.db.prepare("SELECT * FROM users WHERE id = ?").get(req.params.id);
    if (!existing) return sendError(res, 404, ERROR_CODES.NOT_FOUND, "User not found");
    store.db.prepare("UPDATE users SET role = ? WHERE id = ?").run(role, req.params.id);
    store.writeAuditLog({ actorUserId: req.user.sub, actorRole: req.user.role, action: "change_user_role", targetType: "user", targetId: req.params.id, details: { role } });
    return res.json({ ok: true, user: formatUserRow(store.db.prepare("SELECT * FROM users WHERE id = ?").get(req.params.id)) });
  });

  app.patch("/api/admin/zones/:id/thresholds", requireAuth, requireRoles([ROLES.ADMIN, ROLES.CONSERVATION], logDeniedRbac), requireAdminStepUp(logDeniedRbac), (req, res) => {
    const zone = store.state.zones.find((z) => z.id === req.params.id);
    if (!zone) return sendError(res, 404, ERROR_CODES.UNKNOWN_ZONE, "Zone not found");
    const warn = Number(req.body?.warningThreshold);
    const crit = Number(req.body?.criticalThreshold);
    const cap = Number(req.body?.capacity);
    if (Number.isFinite(warn) && warn >= 30 && warn <= 95) zone.warningThreshold = Math.round(warn);
    if (Number.isFinite(crit) && crit >= 50 && crit <= 100) zone.criticalThreshold = Math.round(crit);
    if (Number.isFinite(cap) && cap >= 10 && cap <= 5000) zone.capacity = Math.round(cap);
    store.save();
    store.writeAuditLog({ actorUserId: req.user.sub, actorRole: req.user.role, action: "update_zone_thresholds", targetType: "zone", targetId: zone.id, details: { warningThreshold: zone.warningThreshold, criticalThreshold: zone.criticalThreshold, capacity: zone.capacity } });
    broadcastState("zone_thresholds", { zoneId: zone.id });
    return res.json({ ok: true, zone });
  });

  app.post("/api/admin/artisans/sign", requireAuth, requireRoles([ROLES.ADMIN, ROLES.CONSERVATION], logDeniedRbac), (req, res) => {
    const { artisanId, batchCode = "GI-2026" } = req.body || {};
    const artisan = store.state.artisans.find((a) => a.id === artisanId);
    if (!artisan) return sendError(res, 404, ERROR_CODES.NOT_FOUND, "Artisan not found");
    const token = signArtisanPayload(artisan.id, String(batchCode).slice(0, 24));
    return res.json({ ok: true, artisanId: artisan.id, token, uri: `heritagepulse://artisan/${token}` });
  });

  app.patch("/api/admin/artisans/:id/flag", requireAuth, requireRoles([ROLES.ADMIN, ROLES.CONSERVATION], logDeniedRbac), (req, res) => {
    const artisan = store.state.artisans.find((a) => a.id === req.params.id);
    if (!artisan) return sendError(res, 404, ERROR_CODES.NOT_FOUND, "Artisan not found");
    artisan.flagged = Boolean(req.body?.flagged);
    artisan.flaggedReason = req.body?.reason || null;
    store.db.prepare("UPDATE artisans SET flagged = ?, flagged_reason = ? WHERE id = ?").run(artisan.flagged ? 1 : 0, artisan.flaggedReason, artisan.id);
    store.writeAuditLog({ actorUserId: req.user.sub, actorRole: req.user.role, action: "flag_artisan", targetType: "artisan", targetId: artisan.id, details: { flagged: artisan.flagged } });
    return res.json({ ok: true, artisan });
  });

  app.get("/api/admin/audit-logs", requireAuth, requireRoles([ROLES.ADMIN], logDeniedRbac), (_req, res) => {
    const logs = store.db.prepare("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 60").all();
    return res.json({
      ok: true,
      logs: logs.map((l) => ({
        id: l.id,
        actorUserId: l.actor_user_id,
        actorRole: l.actor_role,
        action: l.action,
        targetType: l.target_type,
        targetId: l.target_id,
        details: l.details_json ? JSON.parse(l.details_json) : {},
        createdAt: l.created_at,
      })),
    });
  });

  app.get("/api/admin/security-posture", requireAuth, requireRoles([ROLES.ADMIN], logDeniedRbac), (_req, res) => {
    const deniedCount = store.db.prepare("SELECT COUNT(*) AS c FROM audit_logs WHERE action IN ('rbac_denied', 'portal_access_denied', 'admin_stepup_failed')").get().c;
    const activeSessions = store.db.prepare("SELECT COUNT(*) AS c FROM refresh_tokens WHERE revoked_at IS NULL").get().c;
    return res.json({
      ok: true,
      posture: {
        rbacEnforced: true,
        adminStepUpRequired: true,
        portalSeparationEnforced: true,
        demoModeEnabled: isDemoModeEnabled(),
        hardwareHmacRequired: Boolean(nodeSharedSecret || process.env.NODE_SHARED_SECRET),
        deniedAttemptsLogged: deniedCount,
        activeRefreshSessions: activeSessions,
      },
    });
  });

  // -------- Heritage QR Scanner, Multilingual Registry & Control Centre Ops --------
  app.get("/api/languages", (_req, res) => {
    return res.json({ ok: true, count: SUPPORTED_LANGUAGES.length, languages: SUPPORTED_LANGUAGES });
  });

  app.get("/api/weather/live", async (req, res) => {
    const lat = Number(req.query.lat ?? 10.7828);
    const lng = Number(req.query.lng ?? 79.1318);
    return res.json(await fetchLiveOpenMeteoWeather(lat, lng));
  });

  const buildFullQrRecord = (recRow, preferredLang = "en") => {
    const rec = formatHeritageRecordRow(recRow);
    const trRows = store.db.prepare("SELECT * FROM heritage_translations WHERE record_id = ? ORDER BY updated_at DESC").all(rec.id);
    const translations = trRows.map(formatHeritageTranslationRow);
    const langCode = getLanguageMeta(preferredLang).code;
    const activeTr = translations.find((t) => t.lang === langCode) || translations.find((t) => t.lang === "en") || translations[0] || null;
    const originalTr = translations.find((t) => t.lang === "ta") || translations.find((t) => t.lang === "en") || activeTr;
    const related = [];
    for (const rid of rec.relatedIds || []) {
      const rRow = store.db.prepare("SELECT * FROM heritage_qr_records WHERE id = ?").get(rid);
      if (rRow) {
        const rTr = store.db.prepare("SELECT title, subtitle FROM heritage_translations WHERE record_id = ? AND lang IN (?, 'en') ORDER BY CASE WHEN lang = ? THEN 0 ELSE 1 END LIMIT 1").get(rid, langCode, langCode);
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

  app.get("/api/heritage-qr", (req, res) => {
    const lang = req.query.lang || "en";
    const q = String(req.query.q || "").trim().toLowerCase();
    const cat = String(req.query.category || "").trim().toLowerCase();
    const rows = store.db.prepare("SELECT * FROM heritage_qr_records ORDER BY scan_count DESC, updated_at DESC").all();
    let list = rows.map((r) => buildFullQrRecord(r, lang));
    if (cat && cat !== "all") list = list.filter((x) => x.category === cat);
    if (q) {
      list = list.filter((x) =>
        x.qrCode.toLowerCase().includes(q) ||
        x.city.toLowerCase().includes(q) ||
        (x.translation?.title || "").toLowerCase().includes(q) ||
        (x.translation?.originHistory || "").toLowerCase().includes(q)
      );
    }
    return res.json({ ok: true, count: list.length, records: list });
  });

  app.get("/api/heritage-qr/scan", optionalAuth, (req, res) => {
    const code = normalizeQrCodeInput(req.query.code || req.query.qr || req.query.id || "");
    const lang = getLanguageMeta(req.query.lang || "en").code;
    const source = String(req.query.source || "camera").slice(0, 32);
    if (!code) return sendError(res, 400, ERROR_CODES.VALIDATION, "Valid QR code or Heritage ID is required");
    const row = store.db.prepare("SELECT * FROM heritage_qr_records WHERE UPPER(qr_code) = ? OR UPPER(id) = ? LIMIT 1").get(code, code);
    if (!row) {
      return sendError(res, 404, ERROR_CODES.NOT_FOUND, `Invalid or unrecognized HeritagePulse QR code '${code}'. Try a monument plaque QR or enter Heritage ID (e.g., HP-QR-BRIHAD-01).`);
    }
    store.db.prepare("UPDATE heritage_qr_records SET scan_count = scan_count + 1, updated_at = ? WHERE id = ?").run(new Date().toISOString(), row.id);
    store.db.prepare("INSERT INTO qr_scan_events (id, record_id, qr_code, lang, user_id, source, scanned_at) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
      `QRS-${crypto.randomUUID().slice(0, 10)}`, row.id, row.qr_code, lang, req.user?.sub || null, source, new Date().toISOString()
    );
    const updatedRow = store.db.prepare("SELECT * FROM heritage_qr_records WHERE id = ?").get(row.id);
    return res.json({ ok: true, scannedCode: code, record: buildFullQrRecord(updatedRow, lang) });
  });

  app.get("/api/heritage-qr/:idOrCode", (req, res) => {
    const code = normalizeQrCodeInput(req.params.idOrCode);
    const lang = getLanguageMeta(req.query.lang || "en").code;
    const row = store.db.prepare("SELECT * FROM heritage_qr_records WHERE UPPER(qr_code) = ? OR UPPER(id) = ? LIMIT 1").get(code, code);
    if (!row) return sendError(res, 404, ERROR_CODES.NOT_FOUND, "Heritage QR record not found");
    return res.json({ ok: true, record: buildFullQrRecord(row, lang) });
  });

  app.post("/api/heritage-qr/translate", optionalAuth, async (req, res) => {
    const { recordId, targetLang = "en" } = req.body || {};
    if (!recordId) return sendError(res, 400, ERROR_CODES.VALIDATION, "recordId is required");
    const langCode = getLanguageMeta(targetLang).code;
    const existing = store.db.prepare("SELECT * FROM heritage_translations WHERE record_id = ? AND lang = ?").get(recordId, langCode);
    if (existing) {
      return res.json({ ok: true, cached: true, translation: formatHeritageTranslationRow(existing) });
    }
    const sourceRow = store.db.prepare("SELECT * FROM heritage_translations WHERE record_id = ? AND lang IN ('en', 'ta') ORDER BY CASE WHEN lang = 'en' THEN 0 ELSE 1 END LIMIT 1").get(recordId);
    if (!sourceRow) return sendError(res, 404, ERROR_CODES.NOT_FOUND, "Source record translation not found");
    const translated = await translateHeritageWithAi({ env: null, sourceTranslation: formatHeritageTranslationRow(sourceRow), targetLang: langCode });
    const now = new Date().toISOString();
    const trId = `${recordId}:${langCode}`;
    store.db.prepare(`
      INSERT OR REPLACE INTO heritage_translations (id, record_id, lang, title, subtitle, origin_history, timeline_json, architectural_significance, cultural_importance, interesting_facts_json, audio_script, preserved_terms_json, status, reviewer_id, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(trId, recordId, langCode, translated.title, translated.subtitle, translated.originHistory, JSON.stringify(translated.timeline || []), translated.architecturalSignificance, translated.culturalImportance, JSON.stringify(translated.interestingFacts || []), translated.audioScript, JSON.stringify(translated.preservedTerms || []), translated.status, req.user?.sub || null, now);
    return res.json({ ok: true, cached: false, translation: formatHeritageTranslationRow(store.db.prepare("SELECT * FROM heritage_translations WHERE id = ?").get(trId)) });
  });

  app.post("/api/admin/heritage-qr", requireAuth, requireRoles([ROLES.ADMIN, ROLES.CONSERVATION], logDeniedRbac), (req, res) => {
    const b = req.body || {};
    const title = String(b.title || "").trim();
    if (title.length < 2) return sendError(res, 400, ERROR_CODES.VALIDATION, "Heritage title required");
    const now = new Date().toISOString();
    const id = `HQ-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const qrCode = normalizeQrCodeInput(b.qrCode || `HP-QR-${title.replace(/[^A-Za-z0-9]/g, "").slice(0, 8).toUpperCase()}-${Math.floor(10 + Math.random() * 89)}`);
    store.db.prepare(`
      INSERT INTO heritage_qr_records (id, qr_code, site_id, category, city, region, era, lat, lng, image_urls_json, video_urls_json, audio_urls_json, related_ids_json, scan_count, active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?)
    `).run(id, qrCode, b.siteId || "brihad-heritage-01", b.category || "heritage_sites", b.city || "", b.region || "Tamil Nadu", b.era || "", b.lat ?? null, b.lng ?? null, JSON.stringify(b.imageUrls || []), JSON.stringify(b.videoUrls || []), JSON.stringify(b.audioUrls || []), JSON.stringify(b.relatedIds || []), now, now);
    const lang = getLanguageMeta(b.lang || "en").code;
    store.db.prepare(`
      INSERT INTO heritage_translations (id, record_id, lang, title, subtitle, origin_history, timeline_json, architectural_significance, cultural_importance, interesting_facts_json, audio_script, preserved_terms_json, status, reviewer_id, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(`${id}:${lang}`, id, lang, title, b.subtitle || "", b.originHistory || "", JSON.stringify(b.timeline || []), b.architecturalSignificance || "", b.culturalImportance || "", JSON.stringify(b.interestingFacts || []), b.audioScript || "", JSON.stringify(b.preservedTerms || []), "approved", req.user.sub, now);
    store.writeAuditLog({ actorUserId: req.user.sub, actorRole: req.user.role, action: "create_heritage_qr", targetType: "heritage_qr", targetId: id, details: { qrCode, lang } });
    return res.status(201).json({ ok: true, record: buildFullQrRecord(store.db.prepare("SELECT * FROM heritage_qr_records WHERE id = ?").get(id), lang) });
  });

  app.patch("/api/admin/heritage-qr/:id", requireAuth, requireRoles([ROLES.ADMIN, ROLES.CONSERVATION], logDeniedRbac), (req, res) => {
    const row = store.db.prepare("SELECT * FROM heritage_qr_records WHERE id = ?").get(req.params.id);
    if (!row) return sendError(res, 404, ERROR_CODES.NOT_FOUND, "Heritage QR record not found");
    const b = req.body || {};
    const now = new Date().toISOString();
    store.db.prepare(`
      UPDATE heritage_qr_records SET
        category = COALESCE(?, category), city = COALESCE(?, city), region = COALESCE(?, region), era = COALESCE(?, era),
        lat = COALESCE(?, lat), lng = COALESCE(?, lng), image_urls_json = COALESCE(?, image_urls_json),
        video_urls_json = COALESCE(?, video_urls_json), audio_urls_json = COALESCE(?, audio_urls_json),
        related_ids_json = COALESCE(?, related_ids_json), active = COALESCE(?, active), updated_at = ?
      WHERE id = ?
    `).run(b.category ?? null, b.city ?? null, b.region ?? null, b.era ?? null, b.lat ?? null, b.lng ?? null, b.imageUrls ? JSON.stringify(b.imageUrls) : null, b.videoUrls ? JSON.stringify(b.videoUrls) : null, b.audioUrls ? JSON.stringify(b.audioUrls) : null, b.relatedIds ? JSON.stringify(b.relatedIds) : null, b.active != null ? (b.active ? 1 : 0) : null, now, row.id);
    store.writeAuditLog({ actorUserId: req.user.sub, actorRole: req.user.role, action: "update_heritage_qr", targetType: "heritage_qr", targetId: row.id });
    return res.json({ ok: true, record: buildFullQrRecord(store.db.prepare("SELECT * FROM heritage_qr_records WHERE id = ?").get(row.id), "en") });
  });

  app.put("/api/admin/heritage-qr/:id/translations/:lang", requireAuth, requireRoles([ROLES.ADMIN, ROLES.CONSERVATION], logDeniedRbac), (req, res) => {
    const row = store.db.prepare("SELECT * FROM heritage_qr_records WHERE id = ?").get(req.params.id);
    if (!row) return sendError(res, 404, ERROR_CODES.NOT_FOUND, "Heritage QR record not found");
    const lang = getLanguageMeta(req.params.lang).code;
    const b = req.body || {};
    const now = new Date().toISOString();
    const trId = `${row.id}:${lang}`;
    store.db.prepare(`
      INSERT INTO heritage_translations (id, record_id, lang, title, subtitle, origin_history, timeline_json, architectural_significance, cultural_importance, interesting_facts_json, audio_script, preserved_terms_json, status, reviewer_id, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title, subtitle = excluded.subtitle, origin_history = excluded.origin_history,
        timeline_json = excluded.timeline_json, architectural_significance = excluded.architectural_significance,
        cultural_importance = excluded.cultural_importance, interesting_facts_json = excluded.interesting_facts_json,
        audio_script = excluded.audio_script, preserved_terms_json = excluded.preserved_terms_json,
        status = excluded.status, reviewer_id = excluded.reviewer_id, updated_at = excluded.updated_at
    `).run(trId, row.id, lang, b.title || "", b.subtitle || "", b.originHistory || "", JSON.stringify(b.timeline || []), b.architecturalSignificance || "", b.culturalImportance || "", JSON.stringify(b.interestingFacts || []), b.audioScript || "", JSON.stringify(b.preservedTerms || []), b.status || "approved", req.user.sub, now);
    store.writeAuditLog({ actorUserId: req.user.sub, actorRole: req.user.role, action: "upsert_heritage_translation", targetType: "heritage_translation", targetId: trId, details: { status: b.status || "approved" } });
    return res.json({ ok: true, translation: formatHeritageTranslationRow(store.db.prepare("SELECT * FROM heritage_translations WHERE id = ?").get(trId)) });
  });

  app.get("/api/admin/heritage-qr/analytics", requireAuth, requireRoles(AUTHORITY_ROLES, logDeniedRbac), (_req, res) => {
    const topLocations = store.db.prepare("SELECT r.id, r.qr_code, r.city, r.category, r.scan_count, t.title FROM heritage_qr_records r LEFT JOIN heritage_translations t ON t.record_id = r.id AND t.lang = 'en' ORDER BY r.scan_count DESC LIMIT 15").all();
    const byLanguage = store.db.prepare("SELECT lang, COUNT(*) AS scans FROM qr_scan_events GROUP BY lang ORDER BY scans DESC").all();
    const translationStats = store.db.prepare("SELECT status, COUNT(*) AS count FROM heritage_translations GROUP BY status").all();
    const recentScans = store.db.prepare("SELECT * FROM qr_scan_events ORDER BY scanned_at DESC LIMIT 20").all();
    return res.json({ ok: true, topLocations, byLanguage, translationStats, recentScans });
  });

  // Control Centre Extended Ops: Bookings List, Evacuation Incidents, Device Management & Manual Observations
  app.get("/api/admin/bookings", requireAuth, requireRoles(AUTHORITY_ROLES, logDeniedRbac), (_req, res) => {
    const rows = store.db.prepare(`
      SELECT t.*, u.name AS visitor_name, u.email AS visitor_email, u.phone AS visitor_phone, m.name AS monument_name
      FROM tickets t LEFT JOIN users u ON u.id = t.user_id LEFT JOIN monuments m ON m.id = t.monument_id
      ORDER BY t.created_at DESC LIMIT 120
    `).all();
    return res.json({ ok: true, bookings: rows });
  });

  app.get("/api/admin/evacuation/incidents", requireAuth, requireRoles(AUTHORITY_ROLES, logDeniedRbac), (_req, res) => {
    const rows = store.db.prepare("SELECT * FROM evacuation_incidents ORDER BY started_at DESC LIMIT 30").all().map((r) => ({
      ...r,
      approvedRoutes: JSON.parse(r.approved_routes_json || "[]"),
      blockedExits: JSON.parse(r.blocked_exits_json || "[]"),
    }));
    return res.json({ ok: true, incidents: rows });
  });

  app.post("/api/admin/evacuation/incidents", requireAuth, requireRoles([ROLES.ADMIN, ROLES.SECURITY], logDeniedRbac), (req, res) => {
    const { siteId = "brihad-heritage-01", triggerReason = "Authority evacuation drill / threshold alert", approvedRoutes = [], blockedExits = [] } = req.body || {};
    const id = `EVAC-${Date.now().toString().slice(-6)}`;
    const now = new Date().toISOString();
    store.db.prepare("INSERT INTO evacuation_incidents (id, site_id, trigger_reason, status, approved_routes_json, blocked_exits_json, started_by, started_at) VALUES (?, ?, ?, 'active', ?, ?, ?, ?)").run(id, siteId, triggerReason, JSON.stringify(approvedRoutes), JSON.stringify(blockedExits), req.user.sub, now);
    store.writeAuditLog({ actorUserId: req.user.sub, actorRole: req.user.role, action: "start_evacuation_incident", targetType: "evacuation", targetId: id, details: { triggerReason, blockedExits } });
    return res.status(201).json({ ok: true, id, status: "active" });
  });

  app.patch("/api/admin/evacuation/incidents/:id", requireAuth, requireRoles([ROLES.ADMIN, ROLES.SECURITY], logDeniedRbac), (req, res) => {
    const { status, approvedRoutes, blockedExits } = req.body || {};
    const row = store.db.prepare("SELECT * FROM evacuation_incidents WHERE id = ?").get(req.params.id);
    if (!row) return sendError(res, 404, ERROR_CODES.NOT_FOUND, "Evacuation incident not found");
    const nextStatus = status || row.status;
    store.db.prepare("UPDATE evacuation_incidents SET status = ?, approved_routes_json = ?, blocked_exits_json = ?, closed_by = ?, closed_at = ? WHERE id = ?").run(
      nextStatus,
      JSON.stringify(approvedRoutes ?? JSON.parse(row.approved_routes_json || "[]")),
      JSON.stringify(blockedExits ?? JSON.parse(row.blocked_exits_json || "[]")),
      nextStatus === "closed" ? req.user.sub : row.closed_by,
      nextStatus === "closed" ? new Date().toISOString() : row.closed_at,
      row.id
    );
    store.writeAuditLog({ actorUserId: req.user.sub, actorRole: req.user.role, action: "update_evacuation_incident", targetType: "evacuation", targetId: row.id, details: { nextStatus } });
    return res.json({ ok: true, id: row.id, status: nextStatus });
  });

  app.post("/api/admin/devices/:nodeId/ticket", requireAuth, requireRoles(AUTHORITY_ROLES, logDeniedRbac), (req, res) => {
    const { title = "Sensor Inspection Required", priority = "medium", zoneId = null } = req.body || {};
    const id = `MTK-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    store.db.prepare("INSERT INTO maintenance_tickets (id, node_id, zone_id, title, priority, status, created_by, created_at) VALUES (?, ?, ?, ?, ?, 'open', ?, ?)").run(id, req.params.nodeId, zoneId, title, priority, req.user.sub, new Date().toISOString());
    store.writeAuditLog({ actorUserId: req.user.sub, actorRole: req.user.role, action: "create_maintenance_ticket", targetType: "node", targetId: req.params.nodeId, details: { id, title } });
    return res.status(201).json({ ok: true, ticketId: id, status: "open" });
  });

  app.get("/api/admin/devices/tickets", requireAuth, requireRoles(AUTHORITY_ROLES, logDeniedRbac), (_req, res) => {
    return res.json({ ok: true, tickets: store.db.prepare("SELECT * FROM maintenance_tickets ORDER BY created_at DESC LIMIT 50").all() });
  });

  app.patch("/api/admin/devices/:nodeId/toggle", requireAuth, requireRoles([ROLES.ADMIN, ROLES.MAINTENANCE], logDeniedRbac), (req, res) => {
    const node = store.state.nodes.find((n) => n.nodeId === req.params.nodeId);
    if (!node) return sendError(404, ERROR_CODES.NOT_FOUND, "Zone monitor not found");
    const enabled = req.body?.enabled !== false;
    node.calibrationStatus = enabled ? "calibrated" : "disabled_by_admin";
    if (!enabled) node.status = "offline";
    store.save();
    store.writeAuditLog({ actorUserId: req.user.sub, actorRole: req.user.role, action: enabled ? "enable_node" : "disable_node", targetType: "node", targetId: node.nodeId });
    broadcastState("nodes_update", { nodeId: node.nodeId, enabled });
    return res.json({ ok: true, node });
  });

  app.post("/api/admin/zones/:id/observation", requireAuth, requireRoles(AUTHORITY_ROLES, logDeniedRbac), (req, res) => {
    const z = store.state.zones.find((item) => item.id === req.params.id);
    if (!z) return sendError(404, ERROR_CODES.UNKNOWN_ZONE, "Zone not found");
    const obsOcc = Number(req.body?.occupancy);
    if (Number.isFinite(obsOcc) && obsOcc >= 0) z.occupancy = Math.round(obsOcc);
    z.updatedAt = new Date().toISOString();
    store.save();
    store.writeAuditLog({ actorUserId: req.user.sub, actorRole: req.user.role, action: "manual_crowd_observation", targetType: "zone", targetId: z.id, details: { occupancy: z.occupancy, note: req.body?.note || "" } });
    broadcastState("telemetry", { zoneId: z.id, manualObservation: true });
    return res.json({ ok: true, zone: z });
  });

  app.post("/api/reset", requireAuth, requireRoles([ROLES.ADMIN], logDeniedRbac), requireAdminStepUp(logDeniedRbac), (req, res) => {
    const state = store.reset();
    store.writeAuditLog({ actorUserId: req.user.sub, actorRole: req.user.role, action: "reset_demo_state" });
    broadcastState("reset", {});
    res.json({ ok: true, state });
  });

  return { app, server, store, wss };
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  const PORT = Number(process.env.PORT || 4000);
  const HOST = process.env.HOST || "0.0.0.0";
  const { server } = createApp();
  server.listen(PORT, HOST, () => {
    console.log(`HeritagePulse backend running on http://localhost:${PORT} (${PROTOCOL_VERSIONS.suite}, SQLite)`);
    const nets = os.networkInterfaces();
    for (const entries of Object.values(nets)) {
      for (const net of entries || []) {
        if (net.family === "IPv4" && !net.internal) {
          console.log(`  LAN Gateway (for Mobile APK): http://${net.address}:${PORT}`);
        }
      }
    }
  });
}
