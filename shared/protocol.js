/**
 * HeritagePulse Unified Communication Protocol (HP-PROTO v1.0)
 * Isomorphic module shared across Backend (Node.js ESM) and Frontend (React/Webpack).
 * Defines wire versions, BLE UUIDs, ESP32 telemetry schemas, WebSocket envelopes,
 * offline SMS SOS grammars, QR/NFC URI parsers, and RSSI localization math.
 */

export const PROTOCOL_VERSIONS = Object.freeze({
  suite: "hp-proto/1.0",
  api: "hp-api/1.0",
  hardware: "hp-hw/1.0",
  websocket: "hp-ws/1.0",
  ble: "hp-ble/1.0",
  sms: "HP1",
  provenance: "hp-art/1.0",
});

export const BLE_CONSTANTS = Object.freeze({
  siteUuid: "7a91d4b0-2026-4e11-8b02-7376251ec177",
  siteUuidUpper: "7A91D4B0-2026-4E11-8B02-7376251EC177",
  siteMajor: 101,
  calibratedTxPowerDbm: -59,
  pathLossExponent: 2.4,
  gattServiceUuid: "7a91d4b1-2026-4e11-8b02-7376251ec177",
  gattZoneMetaCharUuid: "7a91d4b2-2026-4e11-8b02-7376251ec177",
  gattTelemetryCharUuid: "7a91d4b3-2026-4e11-8b02-7376251ec177",
  gattSosWriteCharUuid: "7a91d4b4-2026-4e11-8b02-7376251ec177",
  deviceNamePrefixes: ["HeritagePulse-Beacon-", "HeritagePulse-Node-"],
});

export const DEFAULT_TELEMETRY_INTERVAL_MS = 3000;
export const NODE_ONLINE_TTL_MS = 15_000;
export const NODE_STALE_TTL_MS = 45_000;

export const WS_EVENT_TYPES = Object.freeze([
  "init",
  "state_snapshot",
  "telemetry",
  "zone_lock",
  "sos",
  "damage_report",
  "photo_queue",
  "node_status",
  "ble_localized",
  "reset",
  "pong",
  "ack",
  "error",
]);

export const ERROR_CODES = Object.freeze({
  VALIDATION: "HP_ERR_VALIDATION",
  UNKNOWN_ZONE: "HP_ERR_UNKNOWN_ZONE",
  UNKNOWN_NODE: "HP_ERR_UNKNOWN_NODE",
  NOT_FOUND: "HP_ERR_NOT_FOUND",
  NODE_AUTH: "HP_ERR_NODE_AUTH",
  MALFORMED_SMS: "HP_ERR_MALFORMED_SMS",
  MALFORMED_FRAME: "HP_ERR_MALFORMED_FRAME",
});

function isFiniteNumber(val) {
  return typeof val === "number" && Number.isFinite(val);
}

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

function sanitizeText(val, maxLen = 120) {
  if (typeof val !== "string") return "";
  return val.replace(/[\r\n|]+/g, " ").trim().slice(0, maxLen);
}

/**
 * Normalizes and validates either a structured hp-hw/1.0 telemetry payload
 * or a legacy flat ESP32 payload.
 */
export function normalizeTelemetryPayload(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, code: ERROR_CODES.VALIDATION, message: "Telemetry payload must be a JSON object" };
  }

  const sensors = body.sensors && typeof body.sensors === "object" ? body.sensors : {};
  const health = body.health && typeof body.health === "object" ? body.health : {};

  const zoneId = typeof body.zoneId === "string" ? body.zoneId.trim() : "";
  const nodeId = typeof body.nodeId === "string" ? body.nodeId.trim() : "";

  if (!zoneId) {
    return { ok: false, code: ERROR_CODES.VALIDATION, message: "zoneId is required" };
  }

  const rawOccupancy = sensors.occupancy ?? body.occupancy;
  const rawDeltaIn = sensors.deltaIn ?? body.deltaIn;
  const rawDeltaOut = sensors.deltaOut ?? body.deltaOut;
  const rawTemp = sensors.temperatureC ?? body.temperatureC;
  const rawHum = sensors.humidityPct ?? body.humidityPct;
  const rawCo2 = sensors.co2Ppm ?? body.co2Ppm;
  const rawNoise = sensors.noiseDb ?? body.noiseDb;
  const rawVib = sensors.vibrationG ?? body.vibrationG;

  const errors = [];
  if (rawOccupancy !== undefined && (!isFiniteNumber(rawOccupancy) || rawOccupancy < 0 || rawOccupancy > 10000)) {
    errors.push("occupancy must be a number between 0 and 10000");
  }
  if (rawDeltaIn !== undefined && (!isFiniteNumber(rawDeltaIn) || rawDeltaIn < 0 || rawDeltaIn > 1000)) {
    errors.push("deltaIn must be between 0 and 1000");
  }
  if (rawDeltaOut !== undefined && (!isFiniteNumber(rawDeltaOut) || rawDeltaOut < 0 || rawDeltaOut > 1000)) {
    errors.push("deltaOut must be between 0 and 1000");
  }
  if (rawTemp !== undefined && (!isFiniteNumber(rawTemp) || rawTemp < -20 || rawTemp > 80)) {
    errors.push("temperatureC must be between -20 and 80");
  }
  if (rawHum !== undefined && (!isFiniteNumber(rawHum) || rawHum < 0 || rawHum > 100)) {
    errors.push("humidityPct must be between 0 and 100");
  }
  if (rawCo2 !== undefined && (!isFiniteNumber(rawCo2) || rawCo2 < 250 || rawCo2 > 10000)) {
    errors.push("co2Ppm must be between 250 and 10000");
  }
  if (rawNoise !== undefined && (!isFiniteNumber(rawNoise) || rawNoise < 0 || rawNoise > 140)) {
    errors.push("noiseDb must be between 0 and 140");
  }
  if (rawVib !== undefined && (!isFiniteNumber(rawVib) || rawVib < 0 || rawVib > 16)) {
    errors.push("vibrationG must be between 0 and 16");
  }

  if (errors.length > 0) {
    return {
      ok: false,
      code: ERROR_CODES.VALIDATION,
      message: "Invalid telemetry sensor reading",
      details: errors,
    };
  }

  const normalized = {
    protocol: typeof body.protocol === "string" ? body.protocol : PROTOCOL_VERSIONS.hardware,
    zoneId,
    nodeId: nodeId || undefined,
    seq: isFiniteNumber(body.seq) && body.seq >= 0 ? Math.floor(body.seq) : undefined,
    timestampMs: isFiniteNumber(body.timestampMs) ? Math.floor(body.timestampMs) : undefined,
    occupancy: rawOccupancy !== undefined ? Math.round(rawOccupancy) : undefined,
    deltaIn: rawDeltaIn !== undefined ? Math.round(rawDeltaIn) : undefined,
    deltaOut: rawDeltaOut !== undefined ? Math.round(rawDeltaOut) : undefined,
    temperatureC: rawTemp !== undefined ? Number(rawTemp.toFixed(1)) : undefined,
    humidityPct: rawHum !== undefined ? Number(rawHum.toFixed(1)) : undefined,
    co2Ppm: rawCo2 !== undefined ? Math.round(rawCo2) : undefined,
    noiseDb: rawNoise !== undefined ? Number(rawNoise.toFixed(1)) : undefined,
    vibrationG: rawVib !== undefined ? Number(rawVib.toFixed(3)) : undefined,
    health: {
      wifiRssiDbm: isFiniteNumber(health.wifiRssiDbm ?? body.wifiRssiDbm)
        ? Math.round(health.wifiRssiDbm ?? body.wifiRssiDbm)
        : undefined,
      freeHeapBytes: isFiniteNumber(health.freeHeapBytes) ? Math.floor(health.freeHeapBytes) : undefined,
      uptimeSec: isFiniteNumber(health.uptimeSec) ? Math.floor(health.uptimeSec) : undefined,
      batteryPct: isFiniteNumber(health.batteryPct) ? clamp(Math.round(health.batteryPct), 0, 100) : undefined,
      vl53Ok: typeof health.vl53Ok === "boolean" ? health.vl53Ok : undefined,
      dhtOk: typeof health.dhtOk === "boolean" ? health.dhtOk : undefined,
      firmwareVersion:
        typeof (health.firmwareVersion ?? body.firmwareVersion) === "string"
          ? (health.firmwareVersion ?? body.firmwareVersion).trim().slice(0, 32)
          : undefined,
    },
  };

  return { ok: true, value: normalized };
}

/**
 * Computes hardware node online/stale/offline status from lastSeenAt ISO string.
 */
export function computeNodeStatus(lastSeenAt, nowMs = Date.now()) {
  if (!lastSeenAt) return "offline";
  const seenMs = Date.parse(lastSeenAt);
  if (!Number.isFinite(seenMs)) return "offline";
  const age = Math.max(0, nowMs - seenMs);
  if (age <= NODE_ONLINE_TTL_MS) return "online";
  if (age <= NODE_STALE_TTL_MS) return "stale";
  return "offline";
}

/**
 * Builds the HP1 compact Dead-Zone SMS SOS wire string (fits inside 160-char GSM SMS).
 */
export function formatSmsSosPayload({
  siteId = "brihad-heritage-01",
  zoneId = "nandi-courtyard",
  bleMinor = null,
  source = "offline_sms_fallback",
  lat = "",
  lng = "",
  visitorName = "",
} = {}) {
  const minorPart = bleMinor ? `M${bleMinor}` : "";
  const coordsPart = lat !== "" && lng !== "" ? `${Number(lat).toFixed(4)},${Number(lng).toFixed(4)}` : "";
  const visitorPart = sanitizeText(visitorName, 24);
  const fields = [
    PROTOCOL_VERSIONS.sms,
    "SOS",
    sanitizeText(siteId, 32),
    sanitizeText(zoneId, 32),
    minorPart,
    sanitizeText(source, 24),
    coordsPart,
    visitorPart,
  ];
  return fields.join("|").slice(0, 160);
}

/**
 * Builds legacy v1 SMS payload (`sos:<siteId>:<zoneId>:<lat>,<lng>`).
 */
export function formatLegacySmsSosPayload({ siteId = "brihad-heritage-01", zoneId, lat, lng }) {
  const coords = lat !== undefined && lng !== undefined ? `${lat},${lng}` : "";
  return `sos:${siteId}:${zoneId}:${coords}`;
}

/**
 * Formats an outbound SMS confirmation response for GSM gateways / visitor handsets.
 */
export function formatSmsAckPayload({ alertId, zoneId, assignedExitId = "", assignedExitName = "" }) {
  return [
    PROTOCOL_VERSIONS.sms,
    "ACK",
    sanitizeText(alertId, 20),
    sanitizeText(zoneId, 32),
    sanitizeText(assignedExitId, 20),
    sanitizeText(assignedExitName, 40),
  ].join("|");
}

/**
 * Parses both v2 (`HP1|SOS|...`) and legacy v1 (`sos:<siteId>:<zoneId>:<lat>,<lng>`) SMS SOS payloads.
 */
export function parseSmsSosPayload(rawSms = "", zones = []) {
  if (typeof rawSms !== "string" || !rawSms.trim()) return null;
  const trimmed = rawSms.trim();

  // V2 Pipe-delimited HP1 protocol: HP1|SOS|<siteId>|<zoneId>|M<minor>|<source>|<lat>,<lng>|<visitor>
  if (trimmed.toUpperCase().startsWith("HP1|")) {
    const parts = trimmed.split("|");
    if (parts.length >= 4 && parts[1].toUpperCase() === "SOS") {
      const siteId = parts[2] || "brihad-heritage-01";
      let zoneId = parts[3] || "";
      const minorMatch = (parts[4] || "").match(/^M(\d+)$/i);
      const bleMinor = minorMatch ? Number(minorMatch[1]) : null;
      const source = parts[5] || "offline_sms_fallback";
      const coordsText = parts[6] || "";
      const visitorName = parts[7] || "";

      if ((!zoneId || !zones.some((z) => z.id === zoneId)) && bleMinor !== null && zones.length > 0) {
        const byMinor = zones.find((z) => z.bleMinor === bleMinor);
        if (byMinor) zoneId = byMinor.id;
      }

      return {
        protocol: PROTOCOL_VERSIONS.sms,
        siteId,
        zoneId: zoneId || "nandi-courtyard",
        bleMinor,
        source,
        coordsText,
        visitorName: visitorName || undefined,
        message: `Offline dead-zone SMS SOS received (${bleMinor ? `BLE Minor #${bleMinor}` : coordsText || "zone beacon pin"})`,
      };
    }
    return null;
  }

  // V1 Legacy Colon-delimited protocol: sos:<siteId>:<zoneId>:<lat>,<lng>
  const parts = trimmed.split(":");
  if (parts.length >= 3 && parts[0].toLowerCase() === "sos") {
    return {
      protocol: "sos-v1",
      siteId: parts[1] || "brihad-heritage-01",
      zoneId: parts[2],
      bleMinor: null,
      coordsText: parts[3] || "",
      source: "offline_sms_fallback",
      message: `Offline dead-zone SMS SOS received (${parts[3] || "zone beacon pin"})`,
    };
  }

  return null;
}

/**
 * Estimates distance in meters from BLE RSSI using log-distance path loss.
 */
export function estimateDistanceFromRssi(
  rssiDbm,
  txPowerDbm = BLE_CONSTANTS.calibratedTxPowerDbm,
  n = BLE_CONSTANTS.pathLossExponent
) {
  if (!isFiniteNumber(rssiDbm)) return null;
  if (rssiDbm === 0) return null;
  const ratio = (txPowerDbm - rssiDbm) / (10 * n);
  return Number(Math.pow(10, ratio).toFixed(2));
}

/**
 * Resolves a set of BLE beacon sightings [{ minor, rssi }] against known monument zones.
 */
export function localizeFromBleReadings(zones = [], readings = []) {
  if (!Array.isArray(readings) || readings.length === 0) {
    return { matched: false, reason: "No BLE beacon readings provided" };
  }

  const ranked = readings
    .filter((r) => r && isFiniteNumber(Number(r.minor)))
    .map((r) => {
      const minor = Number(r.minor);
      const rssi = isFiniteNumber(Number(r.rssi)) ? Number(r.rssi) : -85;
      const zone = zones.find((z) => z.bleMinor === minor);
      return {
        minor,
        rssi,
        estimatedDistanceMeters: estimateDistanceFromRssi(rssi),
        zone,
      };
    })
    .filter((item) => Boolean(item.zone))
    .sort((a, b) => b.rssi - a.rssi);

  if (ranked.length === 0) {
    return { matched: false, reason: "No readings matched known zone BLE minor IDs" };
  }

  const nearest = ranked[0];
  return {
    matched: true,
    protocol: PROTOCOL_VERSIONS.ble,
    zoneId: nearest.zone.id,
    zoneName: nearest.zone.name,
    bleMinor: nearest.minor,
    rssiDbm: nearest.rssi,
    estimatedDistanceMeters: nearest.estimatedDistanceMeters,
    candidates: ranked.map((c) => ({
      zoneId: c.zone.id,
      zoneName: c.zone.name,
      bleMinor: c.minor,
      rssiDbm: c.rssi,
      estimatedDistanceMeters: c.estimatedDistanceMeters,
    })),
  };
}

/**
 * Parses compact semicolon-delimited BLE GATT metadata or telemetry strings
 * emitted by HeritagePulse ESP32 BLE firmware.
 */
export function parseBleGattKv(rawText = "") {
  if (typeof rawText !== "string" || !rawText.trim()) return {};
  const result = {};
  for (const segment of rawText.trim().split(";")) {
    const idx = segment.indexOf("=");
    if (idx <= 0) continue;
    const key = segment.slice(0, idx).trim();
    const val = segment.slice(idx + 1).trim();
    if (val === "") continue;
    const asNum = Number(val);
    result[key] = Number.isFinite(asNum) && /^-?\d+(\.\d+)?$/.test(val) ? asNum : val;
  }
  return result;
}

/**
 * Formats BLE GATT Zone Metadata string (<= 512 bytes) for ESP32 firmware & tests.
 */
export function formatBleZoneMeta(zone, siteId = "brihad-heritage-01") {
  return [
    `site=${siteId}`,
    `zone=${zone.id}`,
    `minor=${zone.bleMinor}`,
    `exit=${zone.exitGate?.id || "EXIT-SOUTH"}`,
    `name=${sanitizeText(zone.name, 48)}`,
  ].join(";");
}

/**
 * Parses QR / NFC Zone Plaque or Artisan URI payloads:
 *  - heritagepulse://zone/<siteId>/<zoneId>?minor=3
 *  - https://.../guide?zone=inner-sanctum&minor=3
 *  - heritagepulse://artisan/ART-01:GI-2026:<sig>
 *  - ART-01:GI-2026:<sig>
 */
export function parsePlaqueUri(raw = "", zones = []) {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const text = raw.trim();

  if (text.startsWith("heritagepulse://")) {
    const withoutScheme = text.slice("heritagepulse://".length);
    const [pathPart, queryPart = ""] = withoutScheme.split("?");
    const segments = pathPart.split("/").filter(Boolean);
    const params = new URLSearchParams(queryPart);

    if (segments[0] === "zone") {
      const siteId = segments[1] || "brihad-heritage-01";
      let zoneId = segments[2] || params.get("zone") || "";
      const minorParam = params.get("minor");
      const bleMinor = minorParam ? Number(minorParam) : null;
      if (!zoneId && bleMinor !== null) {
        const hit = zones.find((z) => z.bleMinor === bleMinor);
        if (hit) zoneId = hit.id;
      }
      return { kind: "zone", siteId, zoneId, bleMinor };
    }

    if (segments[0] === "artisan" && segments[1]) {
      return { kind: "artisan", token: decodeURIComponent(segments[1]) };
    }
  }

  if (text.startsWith("http://") || text.startsWith("https://")) {
    try {
      const url = new URL(text);
      const zoneId = url.searchParams.get("zone");
      const minor = url.searchParams.get("minor");
      const artisanToken = url.searchParams.get("token");
      if (artisanToken) return { kind: "artisan", token: artisanToken };
      if (zoneId || minor) {
        return {
          kind: "zone",
          siteId: url.searchParams.get("site") || "brihad-heritage-01",
          zoneId: zoneId || zones.find((z) => z.bleMinor === Number(minor))?.id || "",
          bleMinor: minor ? Number(minor) : null,
        };
      }
    } catch {
      return null;
    }
  }

  if (/^ART-\d+:[A-Za-z0-9-]+:[a-f0-9]+$/i.test(text)) {
    return { kind: "artisan", token: text };
  }

  if (zones.some((z) => z.id === text)) {
    return { kind: "zone", siteId: "brihad-heritage-01", zoneId: text, bleMinor: null };
  }

  return null;
}

/**
 * Returns the machine-readable protocol manifest served at GET /api/protocol.
 */
export function buildProtocolManifest(state = {}) {
  const zones = state.zones || [];
  return {
    name: "HeritagePulse Unified App & Hardware Communication Protocol",
    versions: PROTOCOL_VERSIONS,
    ble: {
      ...BLE_CONSTANTS,
      zoneMinorMap: zones.map((z) => ({
        zoneId: z.id,
        zoneName: z.name,
        nodeId: z.nodeId,
        bleMinor: z.bleMinor,
        exitGateId: z.exitGate?.id || null,
      })),
    },
    hardware: {
      protocol: PROTOCOL_VERSIONS.hardware,
      defaultIntervalMs: DEFAULT_TELEMETRY_INTERVAL_MS,
      onlineTtlMs: NODE_ONLINE_TTL_MS,
      staleTtlMs: NODE_STALE_TTL_MS,
      authHeaders: ["X-HP-Node-Key", "X-HP-Signature", "X-HP-Timestamp"],
      endpoints: {
        register: "POST /api/nodes/register",
        heartbeat: "POST /api/nodes/:nodeId/heartbeat",
        directives: "GET /api/nodes/:nodeId/directives",
        telemetry: "POST /api/telemetry",
        sos: "POST /api/sos",
        fleet: "GET /api/nodes",
      },
    },
    websocket: {
      protocol: PROTOCOL_VERSIONS.websocket,
      path: "/ws",
      serverEvents: WS_EVENT_TYPES,
      clientCommands: ["ping", "subscribe", "hardware_telemetry", "ble_sighting"],
    },
    sms: {
      protocol: PROTOCOL_VERSIONS.sms,
      v2Format: "HP1|SOS|<siteId>|<zoneId>|M<bleMinor>|<source>|<lat>,<lng>|<visitor>",
      v1LegacyFormat: "sos:<siteId>:<zoneId>:<lat>,<lng>",
      ackFormat: "HP1|ACK|<alertId>|<zoneId>|<assignedExitId>|<assignedExitName>",
      inboundEndpoint: "POST /api/sms/inbound",
      emergencyPhone: state.site?.emergencyPhone || "+911800112202",
    },
    uris: {
      zonePlaque: "heritagepulse://zone/<siteId>/<zoneId>?minor=<bleMinor>",
      artisanProvenance: "heritagepulse://artisan/<artisanId>:<batchCode>:<hmac16>",
    },
  };
}
