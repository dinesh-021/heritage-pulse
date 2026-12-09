import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import { WebSocketServer } from "ws";
import { Store } from "./store.js";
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

function parseSmsSosPayload(rawSms = "") {
  // Format: sos:<siteId>:<zoneId>:<lat>,<lng>
  const parts = rawSms.trim().split(":");
  if (parts.length >= 3 && parts[0].toLowerCase() === "sos") {
    return {
      zoneId: parts[2],
      coordsText: parts[3] || "",
      source: "offline_sms_fallback",
      message: `Offline dead-zone SMS SOS received (${parts[3] || "zone beacon pin"})`,
    };
  }
  return null;
}

export function createApp({ dbPath, persist = true } = {}) {
  const store = new Store(dbPath, persist);
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: "/ws" });

  app.use(cors());
  app.use(express.json({ limit: "2mb" }));

  function broadcastState(event = "state_update") {
    const message = JSON.stringify({ event, state: store.state });
    for (const client of wss.clients) {
      if (client.readyState === 1) {
        client.send(message);
      }
    }
  }

  wss.on("connection", (ws) => {
    ws.send(JSON.stringify({ event: "init", state: store.state }));
  });

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", site: store.state.site.name, zones: store.state.zones.length });
  });

  app.get("/api/state", (_req, res) => {
    res.json(store.state);
  });

  app.get("/api/offline-pack", (_req, res) => {
    const { site, zones, verifiedFacts, artisans } = store.state;
    res.json({
      downloadedAt: new Date().toISOString(),
      site,
      zones: zones.map((z) => ({
        id: z.id,
        name: z.name,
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

  // ESP32 Hardware / Simulator Telemetry Endpoint
  app.post("/api/telemetry", (req, res) => {
    const updated = applyTelemetryReading(store.state.zones, req.body || {});
    if (!updated) {
      return res.status(404).json({ error: `Unknown zoneId: ${req.body?.zoneId}` });
    }
    store.save();
    broadcastState("telemetry");
    return res.json({ ok: true, zone: updated });
  });

  app.post("/api/zones/:id/recovery-lock", (req, res) => {
    const zone = store.state.zones.find((z) => z.id === req.params.id);
    if (!zone) return res.status(404).json({ error: "Zone not found" });
    zone.recoveryLocked = Boolean(req.body?.locked);
    zone.lockUntil = zone.recoveryLocked
      ? new Date(Date.now() + 30 * 60_000).toISOString()
      : null;
    if (!zone.recoveryLocked && zone.stressScore >= 85) {
      zone.stressScore = 62;
    }
    store.save();
    broadcastState("zone_lock");
    return res.json({ ok: true, zone });
  });

  app.get("/api/zones/:id/quiet-path", (req, res) => {
    const paths = recommendQuietPaths(store.state.zones, req.params.id);
    res.json({ currentZoneId: req.params.id, recommendations: paths });
  });

  // Festival What-If Digital Twin Simulator
  app.post("/api/simulate/flow", (req, res) => {
    const result = simulateFestivalFlow(store.state.zones, req.body || {});
    res.json(result);
  });

  // Dispersal-Balanced Emergency Evacuation Router
  app.get("/api/evacuation/dispersal", (req, res) => {
    const closed = typeof req.query.closed === "string" ? req.query.closed.split(",").filter(Boolean) : [];
    const routes = computeDispersalRoutes(store.state.zones, closed);
    res.json({ closedExitIds: closed, routes });
  });

  // Virtual 90-second Photo-Chokepoint Queue
  app.post("/api/photo-queue/:spotId/join", (req, res) => {
    const result = joinPhotoQueue(store.state.photoSpots, req.params.spotId, req.body?.visitorName);
    if (!result) return res.status(404).json({ error: "Photo spot not found" });
    store.save();
    broadcastState("photo_queue");
    return res.json(result);
  });

  app.post("/api/photo-queue/:spotId/advance", (req, res) => {
    const spot = advancePhotoQueue(store.state.photoSpots, req.params.spotId);
    if (!spot) return res.status(404).json({ error: "Photo spot not found" });
    store.save();
    broadcastState("photo_queue");
    return res.json({ ok: true, spot });
  });

  // Citizen Conservationist Damage Triage
  app.post("/api/damage-reports", async (req, res) => {
    const { zoneId } = req.body || {};
    if (!store.state.zones.some((z) => z.id === zoneId)) {
      return res.status(400).json({ error: "Valid zoneId is required" });
    }
    const result = await triageDamageReport(store.state.damageReports, req.body);
    store.save();
    broadcastState("damage_report");
    return res.status(201).json(result);
  });

  app.patch("/api/damage-reports/:id", (req, res) => {
    const report = store.state.damageReports.find((r) => r.id === req.params.id);
    if (!report) return res.status(404).json({ error: "Report not found" });
    if (req.body?.status) report.status = req.body.status;
    store.save();
    broadcastState("damage_report");
    return res.json({ ok: true, report });
  });

  // Zero-Click / Hardware / Offline SMS SOS Alerts
  app.post("/api/sos", (req, res) => {
    const parsedSms = req.body?.rawSms ? parseSmsSosPayload(req.body.rawSms) : null;
    const zoneId = parsedSms?.zoneId || req.body?.zoneId || "nandi-courtyard";
    const zone = store.state.zones.find((z) => z.id === zoneId) || store.state.zones[0];

    const dispersal = computeDispersalRoutes(store.state.zones);
    const zoneExit = dispersal.find((d) => d.fromZoneId === zone.id);

    const alert = {
      id: `SOS-${Math.floor(905 + Math.random() * 90)}`,
      zoneId: zone.id,
      source: parsedSms?.source || req.body?.source || "tourist_passive_tether",
      visitorName: req.body?.visitorName || "Visitor / Group Beacon",
      message: parsedSms?.message || req.body?.message || "Safety alert triggered inside monument",
      status: "dispatched",
      assignedExit: zoneExit?.assignedExitName || "North Main Gate",
      createdAt: new Date().toISOString(),
    };

    store.state.sosAlerts.unshift(alert);
    store.save();
    broadcastState("sos");
    return res.status(201).json({ ok: true, alert, evacuationRoute: zoneExit });
  });

  app.patch("/api/sos/:id", (req, res) => {
    const alert = store.state.sosAlerts.find((a) => a.id === req.params.id);
    if (!alert) return res.status(404).json({ error: "SOS alert not found" });
    if (req.body?.status) alert.status = req.body.status;
    store.save();
    broadcastState("sos");
    return res.json({ ok: true, alert });
  });

  // Provenance QR & Anti-Tout Verification
  app.get("/api/artisans", (_req, res) => {
    const enriched = store.state.artisans.map((a) => ({
      ...a,
      signedToken: signArtisanPayload(a.id),
    }));
    res.json({ artisans: enriched });
  });

  app.post("/api/artisans/verify", (req, res) => {
    const result = verifyArtisanToken(store.state.artisans, req.body?.token);
    res.json(result);
  });

  app.post("/api/fact-check", (req, res) => {
    const result = factCheckClaim(store.state.verifiedFacts, req.body?.claim);
    res.json(result);
  });

  app.get("/api/fair-fare", (req, res) => {
    const result = calculateFairFare(req.query.km, req.query.type);
    res.json(result);
  });

  app.post("/api/reset", (_req, res) => {
    const state = store.reset();
    broadcastState("reset");
    res.json({ ok: true, state });
  });

  return { app, server, store, wss };
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  const PORT = Number(process.env.PORT || 4000);
  const { server } = createApp();
  server.listen(PORT, () => {
    console.log(`HeritagePulse backend running on http://localhost:${PORT}`);
  });
}
