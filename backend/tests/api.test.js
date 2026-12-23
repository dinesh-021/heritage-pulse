import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { createApp } from "../src/server.js";
import { signArtisanPayload } from "../src/engines/provenance.js";
import { signHardwarePacket } from "../src/protocolAuth.js";
import {
  BLE_CONSTANTS,
  formatSmsSosPayload,
  parseBleGattKv,
  parsePlaqueUri,
} from "../../shared/protocol.js";

async function loginAs(baseUrl, identifier, password = process.env.DEMO_ACCOUNT_PASSWORD || "HeritageDemo@2026") {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier, password }),
  });
  assert.equal(res.status, 200);
  return await res.json();
}

describe("HeritagePulse SQLite Backend, Auth/RBAC & Unified Protocol Suite", () => {
  let server;
  let baseUrl;
  let wsUrl;

  beforeEach(async () => {
    const instance = createApp({ persist: false });
    server = instance.server;
    await new Promise((resolve) => server.listen(0, resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
    wsUrl = `ws://127.0.0.1:${port}/ws`;
  });

  afterEach(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it("registers visitor with OTP, enforces RBAC boundaries, and rotates refresh tokens", async () => {
    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Kavya S.",
        email: "kavya@example.com",
        password: "StrongPassword123!",
        preferredLanguage: "ta",
      }),
    });
    assert.equal(reg.status, 201);
    const regData = await reg.json();
    assert.equal(regData.user.role, "visitor");
    assert.ok(regData.accessToken);
    assert.ok(regData.demoOtpCode);

    const otpRes = await fetch(`${baseUrl}/api/auth/verify-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: "kavya@example.com", code: regData.demoOtpCode }),
    });
    assert.equal(otpRes.status, 200);
    const otpJson = await otpRes.json();
    assert.equal(otpJson.verified, true);

    // Visitor MUST be blocked (403) from admin & officer routes
    const deniedLock = await fetch(`${baseUrl}/api/zones/inner-sanctum/recovery-lock`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${regData.accessToken}` },
      body: JSON.stringify({ locked: true }),
    });
    assert.equal(deniedLock.status, 403);

    const deniedUsers = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${regData.accessToken}` },
    });
    assert.equal(deniedUsers.status, 403);

    // Unauthenticated admin access MUST be rejected with 401
    const unauthAnalytics = await fetch(`${baseUrl}/api/admin/analytics`);
    assert.equal(unauthAnalytics.status, 401);

    // Refresh token rotation works and invalidates old refresh token
    const refreshRes = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: regData.refreshToken }),
    });
    assert.equal(refreshRes.status, 200);
    const refreshed = await refreshRes.json();
    assert.ok(refreshed.accessToken);

    const reuseRes = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: regData.refreshToken }),
    });
    assert.equal(reuseRes.status, 401);
  });

  it("supports visitor ticket booking, officer QR check-in, digital passport & Tamil storytelling", async () => {
    const visitor = await loginAs(baseUrl, "visitor@heritagepulse.demo");
    const admin = await loginAs(baseUrl, "admin@heritagepulse.demo");

    // Book ticket as visitor
    const bookRes = await fetch(`${baseUrl}/api/tickets`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${visitor.accessToken}` },
      body: JSON.stringify({ monumentId: "mahabalipuram-shore-02", visitDate: "2026-12-25", timeSlot: "06:30 - 08:30", visitorCount: 2 }),
    });
    assert.equal(bookRes.status, 201);
    const { ticket } = await bookRes.json();
    assert.ok(ticket.qrToken.startsWith("HP-TKT:"));

    // Verify ticket as admin -> awards passport stamp
    const verifyRes = await fetch(`${baseUrl}/api/tickets/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${admin.accessToken}` },
      body: JSON.stringify({ qrToken: ticket.qrToken }),
    });
    const verifyJson = await verifyRes.json();
    assert.equal(verifyJson.valid, true);
    assert.equal(verifyJson.ticket.status, "checked_in");

    const passRes = await fetch(`${baseUrl}/api/passport`, {
      headers: { Authorization: `Bearer ${visitor.accessToken}` },
    });
    const passJson = await passRes.json();
    assert.ok(passJson.stamps.some((s) => s.monumentId === "mahabalipuram-shore-02"));

    // Context-aware storytelling in Tamil separates facts vs interpretations
    const storyRes = await fetch(`${baseUrl}/api/ai/story`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ monumentId: "brihad-heritage-01", zoneId: "inner-sanctum", language: "ta" }),
    });
    const story = await storyRes.json();
    assert.equal(story.language, "ta");
    assert.ok(story.documentedFacts.length >= 2);
    assert.ok(story.interpretations.length >= 1);

    // Connected Visitor Intelligence clearly tags predictions
    const intelRes = await fetch(`${baseUrl}/api/monuments/brihad-heritage-01/intelligence`);
    const intel = await intelRes.json();
    assert.equal(intel.isPrediction, true);
    assert.ok(intel.forecasts.every((f) => f.isPrediction && f.confidenceLabel));
  });

  it("auto-locks fragile zone when Stress Budget >= 85% and exports SQLite admin CSV analytics", async () => {
    const admin = await loginAs(baseUrl, "admin@heritagepulse.demo");

    const res = await fetch(`${baseUrl}/api/telemetry`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        zoneId: "inner-sanctum",
        occupancy: 44,
        humidityPct: 86,
        co2Ppm: 1450,
        noiseDb: 82,
        vibrationG: 0.12,
      }),
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.protocol, "hp-hw/1.0");
    assert.ok(data.zone.stressScore >= 85);
    assert.equal(data.zone.recoveryLocked, true);
    assert.equal(data.directives.lockLed, true);

    const analyticsRes = await fetch(`${baseUrl}/api/admin/analytics`, {
      headers: { Authorization: `Bearer ${admin.accessToken}` },
    });
    assert.equal(analyticsRes.status, 200);
    const analytics = await analyticsRes.json();
    assert.ok(analytics.telemetryHistory.length >= 5);

    const csvRes = await fetch(`${baseUrl}/api/admin/analytics/export`, {
      headers: { Authorization: `Bearer ${admin.accessToken}` },
    });
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert.ok(csvText.startsWith("zone_id,occupancy,stress_score"));
  });

  it("registers Wi-Fi router / software zone channels, tracks seq drops, and validates telemetry bounds", async () => {
    const admin = await loginAs(baseUrl, "admin@heritagepulse.demo");

    const regRes = await fetch(`${baseUrl}/api/nodes/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        protocol: "hp-hw/1.0",
        nodeId: "ROUTER-ZONE-03",
        zoneId: "inner-sanctum",
        firmwareVersion: "software-2.0",
        bleMinor: 3,
      }),
    });
    assert.equal(regRes.status, 200);

    await fetch(`${baseUrl}/api/telemetry`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        protocol: "hp-hw/1.0",
        nodeId: "ROUTER-ZONE-03",
        zoneId: "inner-sanctum",
        seq: 1,
        sensors: { occupancy: 20, humidityPct: 60, temperatureC: 28.4 },
      }),
    });

    const tel2 = await fetch(`${baseUrl}/api/telemetry`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        protocol: "hp-hw/1.0",
        nodeId: "ROUTER-ZONE-03",
        zoneId: "inner-sanctum",
        seq: 4,
        sensors: { deltaIn: 3, deltaOut: 1, humidityPct: 62 },
      }),
    });
    const t2Data = await tel2.json();
    assert.equal(tel2.status, 200);
    assert.equal(t2Data.zone.occupancy, 22);
    assert.equal(t2Data.node.droppedSeqCount, 2);

    const fleetRes = await fetch(`${baseUrl}/api/nodes`, {
      headers: { Authorization: `Bearer ${admin.accessToken}` },
    });
    assert.equal(fleetRes.status, 200);
    const fleet = await fleetRes.json();
    assert.equal(fleet.nodes.find((n) => n.nodeId === "ROUTER-ZONE-03").status, "online");
  });

  it("enforces optional NODE_SHARED_SECRET HMAC authentication on Wi-Fi router / software channel telemetry", async () => {
    const secured = createApp({ persist: false, nodeSharedSecret: "top-secret-site-key" });
    await new Promise((resolve) => secured.server.listen(0, resolve));
    const secUrl = `http://127.0.0.1:${secured.server.address().port}`;
    try {
      const unauth = await fetch(`${secUrl}/api/telemetry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nodeId: "ROUTER-ZONE-03", zoneId: "inner-sanctum", occupancy: 20 }),
      });
      assert.equal(unauth.status, 401);

      const ts = String(Date.now());
      const sig = signHardwarePacket("ROUTER-ZONE-03", "inner-sanctum", ts, "top-secret-site-key");
      const authed = await fetch(`${secUrl}/api/telemetry`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-HP-Timestamp": ts, "X-HP-Signature": sig },
        body: JSON.stringify({ nodeId: "ROUTER-ZONE-03", zoneId: "inner-sanctum", occupancy: 21 }),
      });
      assert.equal(authed.status, 200);
    } finally {
      await new Promise((resolve) => secured.server.close(resolve));
    }
  });

  it("simulates festival rain-rush bottlenecks for authorized officers & computes dispersal exits", async () => {
    const conservation = await loginAs(baseUrl, "conservation@heritagepulse.demo");
    const simRes = await fetch(`${baseUrl}/api/simulate/flow`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${conservation.accessToken}` },
      body: JSON.stringify({ crowdMultiplier: 1.5, rainRush: true, closeEastGate: true, vipMovement: true }),
    });
    assert.equal(simRes.status, 200);
    const simData = await simRes.json();
    assert.equal(simData.simulated, true);
    assert.equal(simData.timeline.length, 6);
    assert.ok(simData.bottleneckZones.length > 0);

    const evacRes = await fetch(`${baseUrl}/api/evacuation/dispersal`);
    const evacData = await evacRes.json();
    assert.equal(evacData.routes.length, 5);
  });

  it("deduplicates damage reports and verifies HMAC artisan QR + SMS SOS + BLE + WebSocket", async () => {
    const first = await fetch(`${baseUrl}/api/damage-reports`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ zoneId: "inner-sanctum", description: "Fresh hairline crack on west stone lintel" }),
    });
    const d1 = await first.json();
    assert.equal(first.status, 201);
    assert.equal(d1.ticket.category, "structural_crack");

    const second = await fetch(`${baseUrl}/api/damage-reports`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ zoneId: "inner-sanctum", description: "Crack near pillar in inner sanctum" }),
    });
    const d2 = await second.json();
    assert.equal(d2.deduplicated, true);
    assert.equal(d2.ticket.reportCount, 2);

    const validToken = signArtisanPayload("ART-01", "GI-2026");
    const okRes = await fetch(`${baseUrl}/api/artisans/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: `heritagepulse://artisan/${validToken}` }),
    });
    assert.equal((await okRes.json()).valid, true);

    const hp1Wire = formatSmsSosPayload({ siteId: "brihad-heritage-01", zoneId: "", bleMinor: 4, source: "ble_gatt", visitorName: "Ananya" });
    const inboundRes = await fetch(`${baseUrl}/api/sms/inbound`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ Body: hp1Wire, From: "+919900112233" }),
    });
    assert.equal(inboundRes.status, 201);
    assert.equal((await inboundRes.json()).alert.zoneId, "fresco-hall");

    const bleRes = await fetch(`${baseUrl}/api/ble/localize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ siteUuid: BLE_CONSTANTS.siteUuid, major: BLE_CONSTANTS.siteMajor, readings: [{ minor: 5, rssi: -59 }] }),
    });
    assert.equal((await bleRes.json()).zoneId, "stepwell-pavilion");
    assert.equal(parseBleGattKv("occ=28;stress=76").stress, 76);
    assert.equal(parsePlaqueUri("heritagepulse://zone/brihad-heritage-01/inner-sanctum?minor=3").zoneId, "inner-sanctum");

    const frames = [];
    await new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      ws.on("error", reject);
      ws.on("message", (raw) => {
        const msg = JSON.parse(raw.toString("utf8"));
        frames.push(msg);
        if (msg.type === "init") ws.send(JSON.stringify({ type: "ping", clientTime: 12345 }));
        else if (msg.type === "pong") ws.close(), resolve();
      });
    });
    assert.ok(frames.some((f) => f.type === "pong" && f.clientTime === 12345));
  });

  it("enforces portal separation, admin step-up security clearance & executes live on-the-spot decisions", async () => {
    // Visitor blocked at Authority Portal login
    const portalDenyRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        identifier: "visitor@heritagepulse.demo",
        password: process.env.DEMO_ACCOUNT_PASSWORD || "HeritageDemo@2026",
        portal: "authority",
      }),
    });
    assert.equal(portalDenyRes.status, 403);
    assert.equal((await portalDenyRes.json()).error.code, "HP_ERR_PORTAL_DENIED");

    // Admin login succeeds on authority portal, but critical lock requires Step-Up clearance
    const adminRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        identifier: "admin@heritagepulse.demo",
        password: process.env.DEMO_ACCOUNT_PASSWORD || "HeritageDemo@2026",
        portal: "authority",
      }),
    });
    assert.equal(adminRes.status, 200);
    const admin = await adminRes.json();

    const noStepUpLock = await fetch(`${baseUrl}/api/zones/inner-sanctum/recovery-lock`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${admin.accessToken}` },
      body: JSON.stringify({ locked: true }),
    });
    assert.equal(noStepUpLock.status, 403);
    assert.equal((await noStepUpLock.json()).error.code, "HP_ERR_STEPUP_REQUIRED");

    // Challenge -> OTP step-up verification
    const chalRes = await fetch(`${baseUrl}/api/auth/admin-challenge`, {
      method: "POST",
      headers: { Authorization: `Bearer ${admin.accessToken}` },
    });
    assert.equal(chalRes.status, 200);
    const chal = await chalRes.json();
    assert.ok(chal.demoOtpCode);

    const stepRes = await fetch(`${baseUrl}/api/auth/admin-stepup`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${admin.accessToken}` },
      body: JSON.stringify({ otpCode: chal.demoOtpCode }),
    });
    assert.equal(stepRes.status, 200);
    const { adminStepUpToken } = await stepRes.json();
    assert.ok(adminStepUpToken);

    // Public live advisories work without admin credentials
    const publicDecRes = await fetch(`${baseUrl}/api/decisions/live`);
    assert.equal(publicDecRes.status, 200);
    const publicDec = await publicDecRes.json();
    assert.ok(publicDec.bestZoneNow);
    assert.ok(Array.isArray(publicDec.advisories));

    // Push inner-sanctum into high stress so decision engine proposes concrete diversion/lock
    await fetch(`${baseUrl}/api/telemetry`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ zoneId: "inner-sanctum", occupancy: 38, humidityPct: 80, co2Ppm: 1200 }),
    });

    const adminDecRes = await fetch(`${baseUrl}/api/admin/decisions`, {
      headers: { Authorization: `Bearer ${admin.accessToken}` },
    });
    assert.equal(adminDecRes.status, 200);
    const adminDec = await adminDecRes.json();
    const lockOrDivert = adminDec.decisions.find(
      (d) => d.actionType === "engage_recovery_lock" || d.actionType === "activate_dispersal_diversion"
    );
    assert.ok(lockOrDivert);

    const execRes = await fetch(`${baseUrl}/api/admin/decisions/apply`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${admin.accessToken}`,
        "X-HP-Admin-StepUp": adminStepUpToken,
      },
      body: JSON.stringify({
        decisionId: lockOrDivert.id,
        actionType: lockOrDivert.actionType,
        actionPayload: lockOrDivert.actionPayload,
      }),
    });
    assert.equal(execRes.status, 200);
    const execJson = await execRes.json();
    assert.equal(execJson.ok, true);

    const postureRes = await fetch(`${baseUrl}/api/admin/security-posture`, {
      headers: { Authorization: `Bearer ${admin.accessToken}` },
    });
    assert.equal(postureRes.status, 200);
    const posture = await postureRes.json();
    assert.equal(posture.posture.adminStepUpRequired, true);
    assert.ok(posture.posture.deniedAttemptsLogged >= 1);
  });

  it("verifies Google OAuth Sign-In tokens, registers visitors, and blocks Google visitors from Authority Portal", async () => {
    // Reject forged Google ID tokens against Google token verifier
    const badRes = await fetch(`${baseUrl}/api/auth/google`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: "forged-invalid-token", portal: "visitor" }),
    });
    assert.equal(badRes.status, 401);

    // Custom isolated instance with deterministic Google verifier verifying strict RBAC/portal isolation
    const mockGoogleApp = createApp({
      persist: false,
      verifyGoogleToken: async ({ idToken }) => {
        if (idToken === "valid-google-visitor-token") {
          return {
            ok: true,
            sub: "google-sub-9991",
            email: "priya.google@gmail.com",
            name: "Priya Google",
            picture: "https://example.com/p.png",
          };
        }
        return { ok: false, reason: "Invalid token" };
      },
    });
    await new Promise((resolve) => mockGoogleApp.server.listen(0, resolve));
    const gUrl = `http://127.0.0.1:${mockGoogleApp.server.address().port}`;
    try {
      const provRes = await fetch(`${gUrl}/api/auth/providers`);
      assert.equal(provRes.status, 200);
      assert.equal((await provRes.json()).passwordEnabled, true);

      // Google Visitor cannot sign into Authority Console
      const gAdminDenied = await fetch(`${gUrl}/api/auth/google`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: "valid-google-visitor-token", portal: "authority" }),
      });
      assert.equal(gAdminDenied.status, 403);
      assert.equal((await gAdminDenied.json()).error.code, "HP_ERR_PORTAL_DENIED");

      // Google Visitor succeeds cleanly on Public Visitor portal
      const gVisitorRes = await fetch(`${gUrl}/api/auth/google`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: "valid-google-visitor-token", portal: "visitor" }),
      });
      assert.equal(gVisitorRes.status, 200);
      const gData = await gVisitorRes.json();
      assert.equal(gData.user.role, "visitor");
      assert.equal(gData.user.authProvider, "google");
      assert.ok(gData.accessToken);
    } finally {
      await new Promise((resolve) => mockGoogleApp.server.close(resolve));
    }
  });

  it("edits user profile persistently and runs time/location/activity-aware on-the-spot decisions", async () => {
    const visitor = await loginAs(baseUrl, "visitor@heritagepulse.demo");

    // 1. Profile Editing (name, phone, homeCity, emergencyContact, accessibilityNeeds, language, privacy)
    const editRes = await fetch(`${baseUrl}/api/auth/profile`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${visitor.accessToken}` },
      body: JSON.stringify({
        name: "Ananya R. Updated",
        phone: "+919840099111",
        homeCity: "Thanjavur Junction",
        emergencyContact: "+911122334455",
        accessibilityNeeds: "wheelchair",
        preferredLanguage: "ta",
        privacyPublicPassport: true,
      }),
    });
    assert.equal(editRes.status, 200);
    const edited = await editRes.json();
    assert.equal(edited.user.name, "Ananya R. Updated");
    assert.equal(edited.user.phone, "+919840099111");
    assert.equal(edited.user.homeCity, "Thanjavur Junction");
    assert.equal(edited.user.emergencyContact, "+911122334455");
    assert.equal(edited.user.accessibilityNeeds, "wheelchair");
    assert.equal(edited.user.preferredLanguage, "ta");
    assert.equal(edited.user.privacyPublicPassport, true);

    // 2. Assign other activities alongside heritage visit
    const actRes = await fetch(`${baseUrl}/api/activities`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${visitor.accessToken}` },
      body: JSON.stringify({
        title: "Authentic Thanjavur Lunch Break",
        category: "dining",
        durationMin: 40,
        preferredPeriod: "mid_break",
        locationName: "Medical College Road",
      }),
    });
    assert.equal(actRes.status, 201);
    const { activity } = await actRes.json();
    assert.equal(activity.title, "Authentic Thanjavur Lunch Break");

    // 3. Time + Phone GPS Location + Activity Decision Analysis (13:15 midday heat, ~1.4 km away)
    const decRes = await fetch(`${baseUrl}/api/decisions/live`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${visitor.accessToken}` },
      body: JSON.stringify({
        lat: 10.7745,
        lng: 79.1395,
        localHour: 13,
        localMinute: 15,
        availableMinutes: 150,
        locationLabel: "Thanjavur Railway Station",
      }),
    });
    assert.equal(decRes.status, 200);
    const dec = await decRes.json();
    assert.equal(dec.analysisContext.timePhase, "midday_heat");
    assert.ok(dec.analysisContext.distanceKm > 0.5);
    assert.ok(dec.analysisContext.travelMinutes >= 2);
    assert.equal(dec.analysisContext.assignedActivitiesMinutes, 40);
    assert.equal(dec.analysisContext.accessibilityApplied, "wheelchair");
    assert.ok(dec.recommendedSchedule.some((s) => s.kind === "transit"));
    assert.ok(dec.recommendedSchedule.some((s) => s.kind === "heritage_zone"));
    assert.ok(dec.recommendedSchedule.some((s) => s.kind === "activity" && s.title.includes("Lunch")));

    // 4. Complete and clean up assigned activity
    const patchAct = await fetch(`${baseUrl}/api/activities/${activity.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${visitor.accessToken}` },
      body: JSON.stringify({ status: "completed" }),
    });
    assert.equal(patchAct.status, 200);
    assert.equal((await patchAct.json()).activity.status, "completed");

    const delAct = await fetch(`${baseUrl}/api/activities/${activity.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${visitor.accessToken}` },
    });
    assert.equal(delAct.status, 200);
  });

  it("evaluates Real-Location Map AI across Tourist Places, Hotels, and Shops with Zero Demo Leakage", async () => {
    const login = await loginAs(baseUrl, "visitor@heritagepulse.demo");
    const samplePlaces = [
      { id: "P-TOUR-1", name: "Kapaleeshwarar Temple", category: "tourist", subcategory: "Historic Temple", lat: 13.0338, lng: 80.2698, distanceKm: 0.9, distanceLabel: "900 m", walkMinutes: 14, autoMinutes: 5, carMinutes: 4, sheltered: false, ratingScore: 86 },
      { id: "P-TOUR-2", name: "Government Museum Egmore", category: "tourist", subcategory: "Museum", lat: 13.0715, lng: 80.2564, distanceKm: 3.1, distanceLabel: "3.1 km", walkMinutes: 48, autoMinutes: 12, carMinutes: 10, sheltered: true, ratingScore: 84 },
      { id: "P-HOT-1", name: "Residency Towers T. Nagar", category: "hotel", subcategory: "Hotel", lat: 13.0445, lng: 80.2422, distanceKm: 1.3, distanceLabel: "1.3 km", walkMinutes: 21, autoMinutes: 6, carMinutes: 5, sheltered: true, ratingScore: 78 },
      { id: "P-SHOP-1", name: "Pondy Bazaar Craft Market", category: "shop", subcategory: "Marketplace", lat: 13.0402, lng: 80.2371, distanceKm: 0.8, distanceLabel: "800 m", walkMinutes: 12, autoMinutes: 4, carMinutes: 4, sheltered: true, ratingScore: 74 },
      { id: "P-FOOD-1", name: "Saravana Bhavan Anna Salai", category: "food", subcategory: "Restaurant", lat: 13.0472, lng: 80.2495, distanceKm: 1.1, distanceLabel: "1.1 km", walkMinutes: 17, autoMinutes: 5, carMinutes: 5, sheltered: true, ratingScore: 76 },
    ];

    const aiRes = await fetch(`${baseUrl}/api/ai/map-decision`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${login.accessToken}` },
      body: JSON.stringify({
        lat: 13.0418,
        lng: 80.2341,
        locationName: "T. Nagar, Chennai",
        localHour: 13,
        localMinute: 20,
        preferences: {
          categories: ["tourist", "hotel", "shop", "food"],
          travelMode: "auto",
          budgetTier: "moderate",
          pace: "balanced",
          radiusKm: 5,
          availableMinutes: 240,
          groupType: "family",
        },
        places: samplePlaces,
        userQuestion: "Best indoor tourist museum, nearby hotel and craft shop right now?",
      }),
    });
    assert.equal(aiRes.status, 200);
    const plan = await aiRes.json();
    assert.equal(plan.ok, true);
    assert.equal(plan.location.name, "T. Nagar, Chennai");
    assert.ok(plan.bestTouristPlace, "Should select top tourist place");
    assert.equal(plan.bestTouristPlace.name, "Government Museum Egmore");
    assert.equal(plan.bestHotel.name, "Residency Towers T. Nagar");
    assert.equal(plan.bestShop.name, "Pondy Bazaar Craft Market");
    assert.ok(plan.recommendedSchedule.length >= 4);
    assert.ok(plan.suggestedAssignments.length >= 3);
    assert.ok(!JSON.stringify(plan).includes("Brihadisvara"), "Real-location AI must not leak Brihadisvara demo data");
  });

  it("supports QR heritage scanning across multilingual localizations and Admin CMS + Control Centre workflows", async () => {
    const visitor = await loginAs(baseUrl, "visitor@heritagepulse.demo");
    const admin = await loginAs(baseUrl, "admin@heritagepulse.demo");

    // 1. Multilingual catalog includes Tamil, English, Hindi, Urdu (RTL), etc.
    const langRes = await fetch(`${baseUrl}/api/languages`);
    assert.equal(langRes.status, 200);
    const langs = await langRes.json();
    assert.ok(langs.count >= 15);
    assert.equal(langs.languages.find((l) => l.code === "ur")?.dir, "rtl");

    // 2. Scan plaque QR in Tamil & Urdu
    const scanTa = await fetch(`${baseUrl}/api/heritage-qr/scan?code=${encodeURIComponent("heritagepulse://qr/HP-QR-BRIHAD-01")}&lang=ta&source=camera`);
    assert.equal(scanTa.status, 200);
    const dTa = await scanTa.json();
    assert.equal(dTa.record.qrCode, "HP-QR-BRIHAD-01");
    assert.equal(dTa.record.translation.lang, "ta");
    assert.ok(dTa.record.translation.title.includes("பெருவுடையார்"));

    // 3. Invalid QR returns clear 404
    const badScan = await fetch(`${baseUrl}/api/heritage-qr/scan?code=INVALID-QR-999&lang=en`);
    assert.equal(badScan.status, 404);

    // 4. Visitor blocked from Admin QR CMS, Admin allowed + keeps immutable QR code
    const denyVisitor = await fetch(`${baseUrl}/api/admin/heritage-qr`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${visitor.accessToken}` },
      body: JSON.stringify({ title: "Unauthorized Plaque" }),
    });
    assert.equal(denyVisitor.status, 403);

    const createQr = await fetch(`${baseUrl}/api/admin/heritage-qr`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${admin.accessToken}` },
      body: JSON.stringify({
        qrCode: "HP-QR-DARASURAM-07",
        category: "temples",
        city: "Kumbakonam",
        title: "Airavatesvara Temple Plaque",
        originHistory: "12th-century Chola temple built under Rajaraja Chola II.",
      }),
    });
    assert.equal(createQr.status, 201);
    const created = await createQr.json();
    assert.equal(created.record.qrCode, "HP-QR-DARASURAM-07");

    // Add Tamil translation & update record without changing physical QR code
    const upTr = await fetch(`${baseUrl}/api/admin/heritage-qr/${created.record.id}/translations/ta`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${admin.accessToken}` },
      body: JSON.stringify({
        title: "ஐராவதேஸ்வரர் திருக்கோயில்",
        originHistory: "கி.பி. 12-ஆம் நூற்றாண்டில் இரண்டாம் இராஜராஜ சோழனால் கட்டப்பட்டது.",
        status: "approved",
      }),
    });
    assert.equal(upTr.status, 200);
    const rescan = await fetch(`${baseUrl}/api/heritage-qr/scan?code=HP-QR-DARASURAM-07&lang=ta`);
    assert.equal(rescan.status, 200);
    assert.equal((await rescan.json()).record.translation.title, "ஐராவதேஸ்வரர் திருக்கோயில்");

    // 5. Control Centre Evacuation & Hardware Ticket
    const evacRes = await fetch(`${baseUrl}/api/admin/evacuation/incidents`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${admin.accessToken}` },
      body: JSON.stringify({ triggerReason: "Gate inspection drill", blockedExits: ["EXIT-EAST"] }),
    });
    assert.equal(evacRes.status, 201);
    const { id: evacId } = await evacRes.json();
    const closeEvac = await fetch(`${baseUrl}/api/admin/evacuation/incidents/${evacId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${admin.accessToken}` },
      body: JSON.stringify({ status: "closed" }),
    });
    assert.equal(closeEvac.status, 200);

    const qrAnalytics = await fetch(`${baseUrl}/api/admin/heritage-qr/analytics`, {
      headers: { Authorization: `Bearer ${admin.accessToken}` },
    });
    assert.equal(qrAnalytics.status, 200);
    assert.ok((await qrAnalytics.json()).topLocations.length >= 6);
  });

  it("answers AI chat strictly to the specific question and analyzes geo-tagged camera places", async () => {
    const meenakshiRes = await fetch(`${baseUrl}/api/ai/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Tell me about Meenakshi Amman Temple architecture", language: "en" }),
    });
    assert.equal(meenakshiRes.status, 200);
    const meenakshiJson = await meenakshiRes.json();
    assert.ok(meenakshiJson.reply.includes("Meenakshi"));
    assert.ok(!meenakshiJson.reply.includes("Stepwell Pavilion"), "Chat must answer only what was asked");
    assert.ok(!meenakshiJson.reply.includes("Rs 40"), "Chat must not dump unasked ticket pricing");

    const geoRes = await fetch(`${baseUrl}/api/ai/analyze-place`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lat: 10.7828,
        lng: 79.1318,
        locationHint: "Brihadisvara Temple Courtyard, Thanjavur",
        language: "en",
      }),
    });
    assert.equal(geoRes.status, 200);
    const geoJson = await geoRes.json();
    assert.equal(geoJson.ok, true);
    assert.ok(geoJson.placeName.includes("Brihadisvara"));
    assert.equal(geoJson.matchedQrCode, "HP-QR-BRIHAD-01");
    assert.ok(geoJson.history.length > 30);
    assert.ok(geoJson.architecture.length > 20);
    assert.ok(Array.isArray(geoJson.funFacts) && geoJson.funFacts.length >= 2);
    assert.ok(geoJson.audioScript.includes("Brihadisvara"));
  });

  it("authenticates 2 provisioned Admin IDs and 5 User IDs with manual credentials and streams SOS over WebSocket", async () => {
    const admins = [
      { id: "admin1", email: "admin1@heritagepulse.app", pass: "Admin@101" },
      { id: "admin2", email: "admin2@heritagepulse.app", pass: "Admin@202" },
    ];
    for (const a of admins) {
      const r1 = await loginAs(baseUrl, a.id, a.pass);
      assert.equal(r1.user.role, "admin");
      const r2 = await loginAs(baseUrl, a.email, a.pass);
      assert.equal(r2.user.id, a.id);
    }

    const users = [
      { id: "user1", email: "user1@heritagepulse.app", pass: "User@101" },
      { id: "user2", email: "user2@heritagepulse.app", pass: "User@202" },
      { id: "user3", email: "user3@heritagepulse.app", pass: "User@303" },
      { id: "user4", email: "user4@heritagepulse.app", pass: "User@404" },
      { id: "user5", email: "user5@heritagepulse.app", pass: "User@505" },
    ];
    for (const u of users) {
      const r1 = await loginAs(baseUrl, u.id, u.pass);
      assert.equal(r1.user.role, "visitor");
      const r2 = await loginAs(baseUrl, u.email, u.pass);
      assert.equal(r2.user.id, u.id);
    }

    // Verify provisioned visitor cannot login with authority portal
    const denied = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: "user1", password: "User@101", portal: "authority" }),
    });
    assert.equal(denied.status, 403);

    // Real-time WebSocket broadcasts new SOS payload immediately
    const ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error("WS connect timeout")), 3000);
      ws.on("open", () => { clearTimeout(t); resolve(); });
    });
    const sosReceived = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error("SOS WS timeout")), 3000);
      ws.on("message", (raw) => {
        const msg = JSON.parse(raw.toString());
        if (msg.event === "sos" && msg.payload?.alert?.message === "Fast real-time SOS check") {
          clearTimeout(t);
          resolve(msg);
        }
      });
    });
    const sosPost = await fetch(`${baseUrl}/api/sos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ zoneId: "inner-sanctum", visitorName: "Dinesh", message: "Fast real-time SOS check" }),
    });
    assert.equal(sosPost.status, 201);
    const wsMsg = await sosReceived;
    assert.equal(wsMsg.payload.alert.zoneId, "inner-sanctum");

    // Visitor photo report preserves image data URL, streams over WS, and returns in GET /api/state
    const fakePhoto = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";
    const dmgWsPromise = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error("Damage WS timeout")), 3000);
      ws.on("message", (raw) => {
        const msg = JSON.parse(raw.toString());
        if (msg.event === "damage_report" && msg.payload?.ticket?.photoDataUrl === fakePhoto) {
          clearTimeout(t);
          resolve(msg);
        }
      });
    });
    const dmgPost = await fetch(`${baseUrl}/api/damage-reports`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        zoneId: "inner-sanctum",
        category: "structural_crack",
        severity: "high",
        description: "Stone crack photo uploaded from visitor app",
        photoBase64: fakePhoto,
      }),
    });
    assert.equal(dmgPost.status, 201);
    const dmgJson = await dmgPost.json();
    assert.equal(dmgJson.ticket.photoDataUrl, fakePhoto);
    const dmgWsMsg = await dmgWsPromise;
    assert.equal(dmgWsMsg.payload.ticket.photoDataUrl, fakePhoto);
    const stateRes = await fetch(`${baseUrl}/api/state`);
    const stateJson = await stateRes.json();
    assert.equal(stateJson.damageReports[0].photoDataUrl, fakePhoto);

    // SOS Delete Permissions: user owns & deletes own SOS, another visitor gets 403, admin deletes any SOS
    const u1Login = await loginAs(baseUrl, "user1", "User@101");
    const u2Login = await loginAs(baseUrl, "user2", "User@202");
    const admLogin = await loginAs(baseUrl, "admin1", "Admin@101", "authority");

    const u1SosRes = await fetch(`${baseUrl}/api/sos`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${u1Login.accessToken}` },
      body: JSON.stringify({ zoneId: "inner-sanctum", visitorName: u1Login.user.name, message: "Owner delete test SOS" }),
    });
    assert.equal(u1SosRes.status, 201);
    const u1Sos = (await u1SosRes.json()).alert;
    assert.equal(u1Sos.userId, "user1");

    const u2ForbidDel = await fetch(`${baseUrl}/api/sos/${u1Sos.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${u2Login.accessToken}` },
    });
    assert.equal(u2ForbidDel.status, 403);

    const sosDelWsPromise = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error("SOS delete WS timeout")), 3000);
      ws.on("message", (raw) => {
        const msg = JSON.parse(raw.toString());
        if (msg.event === "sos_deleted" && msg.payload?.alertId === u1Sos.id) {
          clearTimeout(t);
          resolve(msg);
        }
      });
    });
    const u1OwnDel = await fetch(`${baseUrl}/api/sos/${u1Sos.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${u1Login.accessToken}` },
    });
    assert.equal(u1OwnDel.status, 200);
    assert.equal((await u1OwnDel.json()).deletedId, u1Sos.id);
    await sosDelWsPromise;

    const u2SosRes = await fetch(`${baseUrl}/api/sos`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${u2Login.accessToken}` },
      body: JSON.stringify({ zoneId: "nandi-courtyard", visitorName: u2Login.user.name, message: "Admin delete test SOS" }),
    });
    const u2Sos = (await u2SosRes.json()).alert;
    const admDel = await fetch(`${baseUrl}/api/sos/${u2Sos.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${admLogin.accessToken}` },
    });
    assert.equal(admDel.status, 200);
    const afterState = await (await fetch(`${baseUrl}/api/state`)).json();
    assert.equal(afterState.sosAlerts.some((a) => a.id === u1Sos.id || a.id === u2Sos.id), false);

    // Real-location SOS sends real city/coordinates instead of hardcoded Inner Sanctum/Pavilion
    const maduraiSosRes = await fetch(`${baseUrl}/api/sos`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${u1Login.accessToken}` },
      body: JSON.stringify({
        locationName: "Madurai, Tamil Nadu",
        visitorName: "Dinesh",
        message: "Help needed near Madurai Temple",
        coords: { lat: 9.9195, lng: 78.1193 },
      }),
    });
    assert.equal(maduraiSosRes.status, 201);
    const maduraiSos = (await maduraiSosRes.json()).alert;
    assert.equal(maduraiSos.zoneId, "Madurai, Tamil Nadu");
    assert.equal(maduraiSos.assignedExit.includes("North Main Gate"), false);
    await fetch(`${baseUrl}/api/sos/${maduraiSos.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${u1Login.accessToken}` },
    });

    // Damage Report Delete Permissions: owner deletes own report, cross-user gets 403, admin deletes any report
    const u1DmgRes = await fetch(`${baseUrl}/api/damage-reports`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${u1Login.accessToken}` },
      body: JSON.stringify({
        zoneId: "inner-sanctum",
        category: "structural_crack",
        severity: "high",
        description: "Owner damage delete test photo",
        photoBase64: fakePhoto,
      }),
    });
    assert.equal(u1DmgRes.status, 201);
    const u1Dmg = (await u1DmgRes.json()).ticket;
    assert.equal(u1Dmg.userId, "user1");

    const u2ForbidDmgDel = await fetch(`${baseUrl}/api/damage-reports/${u1Dmg.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${u2Login.accessToken}` },
    });
    assert.equal(u2ForbidDmgDel.status, 403);

    const dmgDelWsPromise = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error("Damage delete WS timeout")), 3000);
      ws.on("message", (raw) => {
        const msg = JSON.parse(raw.toString());
        if (msg.event === "damage_deleted" && msg.payload?.reportId === u1Dmg.id) {
          clearTimeout(t);
          resolve(msg);
        }
      });
    });
    const u1OwnDmgDel = await fetch(`${baseUrl}/api/damage-reports/${u1Dmg.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${u1Login.accessToken}` },
    });
    assert.equal(u1OwnDmgDel.status, 200);
    await dmgDelWsPromise;

    const u2DmgRes = await fetch(`${baseUrl}/api/damage-reports`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${u2Login.accessToken}` },
      body: JSON.stringify({
        zoneId: "nandi-courtyard",
        category: "signage",
        severity: "medium",
        description: "Admin damage delete test photo",
        photoBase64: fakePhoto,
      }),
    });
    const u2Dmg = (await u2DmgRes.json()).ticket;
    const admDmgDel = await fetch(`${baseUrl}/api/damage-reports/${u2Dmg.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${admLogin.accessToken}` },
    });
    assert.equal(admDmgDel.status, 200);
    const stateAfterDmg = await (await fetch(`${baseUrl}/api/state`)).json();
    assert.equal(stateAfterDmg.damageReports.some((r) => r.id === u1Dmg.id || r.id === u2Dmg.id), false);

    ws.close();
  });
});
