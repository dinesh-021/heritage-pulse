import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/server.js";
import { signArtisanPayload } from "../src/engines/provenance.js";

describe("HeritagePulse Backend API & Engines", () => {
  let server;
  let baseUrl;

  beforeEach(async () => {
    const instance = createApp({ persist: false });
    server = instance.server;
    await new Promise((resolve) => server.listen(0, resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterEach(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it("auto-locks fragile zone when Stress Budget reaches >= 85% from telemetry", async () => {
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
    assert.ok(data.zone.stressScore >= 85);
    assert.equal(data.zone.recoveryLocked, true);
  });

  it("simulates sudden rain-shelter rush bottlenecks & balanced dispersal evacuation", async () => {
    const simRes = await fetch(`${baseUrl}/api/simulate/flow`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        crowdMultiplier: 1.5,
        rainRush: true,
        closeEastGate: true,
      }),
    });
    assert.equal(simRes.status, 200);
    const simData = await simRes.json();
    assert.equal(simData.timeline.length, 6);
    assert.ok(simData.bottleneckZones.length > 0);
    assert.ok(simData.recommendations.length >= 2);

    const evacRes = await fetch(`${baseUrl}/api/evacuation/dispersal`);
    const evacData = await evacRes.json();
    assert.equal(evacData.routes.length, 5);
    const uniqueExits = new Set(evacData.routes.map((r) => r.assignedExitId));
    assert.ok(uniqueExits.size >= 2);
  });

  it("deduplicates Citizen Conservationist damage reports at same zone + category", async () => {
    const first = await fetch(`${baseUrl}/api/damage-reports`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        zoneId: "inner-sanctum",
        description: "Fresh hairline crack on west stone lintel",
      }),
    });
    const d1 = await first.json();
    assert.equal(first.status, 201);
    assert.equal(d1.deduplicated, false);
    assert.equal(d1.ticket.category, "structural_crack");
    assert.equal(d1.ticket.severity, "critical");

    const second = await fetch(`${baseUrl}/api/damage-reports`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        zoneId: "inner-sanctum",
        description: "Crack near pillar in inner sanctum",
      }),
    });
    const d2 = await second.json();
    assert.equal(d2.deduplicated, true);
    assert.equal(d2.ticket.reportCount, 2);
  });

  it("verifies HMAC-signed artisan tags, detects tampered tags, and checks myth-vs-fact", async () => {
    const validToken = signArtisanPayload("ART-01", "GI-2026");
    const okRes = await fetch(`${baseUrl}/api/artisans/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: validToken }),
    });
    const okData = await okRes.json();
    assert.equal(okData.valid, true);
    assert.equal(okData.artisan.name, "Swamimalai Bronze Guild");

    const badRes = await fetch(`${baseUrl}/api/artisans/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: "ART-01:GI-2026:deadbeef00000000" }),
    });
    const badData = await badRes.json();
    assert.equal(badData.valid, false);

    const factRes = await fetch(`${baseUrl}/api/fact-check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ claim: "Guide says secret gold tunnel under pillar" }),
    });
    const factData = await factRes.json();
    assert.equal(factData.verdict, "MYTH");
  });

  it("parses offline dead-zone SMS SOS payloads and assigns dispersal exit", async () => {
    const res = await fetch(`${baseUrl}/api/sos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rawSms: "sos:brihad-heritage-01:inner-sanctum:10.7831,79.1326",
      }),
    });
    assert.equal(res.status, 201);
    const data = await res.json();
    assert.equal(data.alert.zoneId, "inner-sanctum");
    assert.equal(data.alert.source, "offline_sms_fallback");
    assert.ok(data.evacuationRoute.assignedExitName);
  });
});
