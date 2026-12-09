/**
 * HeritagePulse - Real-Time ESP32 Hardware Telemetry Simulator
 * Simulates physical ECE zone nodes posting JSON payloads every 3 seconds.
 */

const SERVER_URL = process.env.SERVER_URL || "http://localhost:4000";

const ZONES = [
  { zoneId: "main-gopuram", nodeId: "ESP32-NODE-01", baseOcc: 38, baseHum: 54, baseDb: 66 },
  { zoneId: "nandi-courtyard", nodeId: "ESP32-NODE-02", baseOcc: 64, baseHum: 56, baseDb: 71 },
  { zoneId: "inner-sanctum", nodeId: "ESP32-NODE-03", baseOcc: 29, baseHum: 74, baseDb: 58 },
  { zoneId: "fresco-hall", nodeId: "ESP32-NODE-04", baseOcc: 18, baseHum: 68, baseDb: 52 },
  { zoneId: "stepwell-pavilion", nodeId: "ESP32-NODE-05", baseOcc: 14, baseHum: 61, baseDb: 49 },
];

let tick = 0;

async function sendTelemetryTick() {
  tick += 1;
  for (const z of ZONES) {
    const wave = Math.round(Math.sin((tick + z.baseOcc) * 0.45) * 6);
    const occupancy = Math.max(4, z.baseOcc + wave);
    const humidityPct = Number((z.baseHum + Math.sin(tick * 0.25) * 4.5).toFixed(1));
    const temperatureC = Number((28.5 + Math.cos(tick * 0.2) * 1.8).toFixed(1));
    const noiseDb = Number((z.baseDb + Math.abs(Math.sin(tick * 0.6)) * 12).toFixed(1));
    const vibrationG = Number((0.02 + Math.abs(Math.cos(tick * 0.7)) * 0.08).toFixed(3));
    const co2Ppm = 420 + occupancy * 13;

    try {
      const res = await fetch(`${SERVER_URL}/api/telemetry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nodeId: z.nodeId,
          zoneId: z.zoneId,
          occupancy,
          temperatureC,
          humidityPct,
          co2Ppm,
          noiseDb,
          vibrationG,
        }),
      });
      if (!res.ok) {
        console.error(`[SIM] Failed for ${z.zoneId}: HTTP ${res.status}`);
      } else {
        const data = await res.json();
        console.log(
          `[SIM] ${z.nodeId} (${z.zoneId}) -> occ=${occupancy}, stress=${data.zone.stressScore}%, lock=${data.zone.recoveryLocked}`
        );
      }
    } catch (err) {
      console.error(`[SIM] Backend unreachable at ${SERVER_URL}: ${err.message}`);
      break;
    }
  }
}

console.log(`Starting ESP32 Telemetry Simulator -> ${SERVER_URL}/api/telemetry`);
sendTelemetryTick();
setInterval(sendTelemetryTick, 3000);
