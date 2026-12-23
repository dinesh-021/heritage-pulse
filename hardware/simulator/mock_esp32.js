/**
 * HeritagePulse - Real-Time ESP32 Hardware Telemetry Simulator (hp-hw/1.0)
 * Registers virtual ESP32 nodes, streams sequenced sensor + health packets,
 * verifies downlink directives, and supports --once and --spike flags.
 */

const SERVER_URL = process.env.SERVER_URL || "http://localhost:4000";
const NODE_SHARED_SECRET = process.env.NODE_SHARED_SECRET || "";
const RUN_ONCE = process.argv.includes("--once");
const SPIKE_SANCTUM = process.argv.includes("--spike");

const ZONES = [
  { zoneId: "main-gopuram", nodeId: "ESP32-NODE-01", bleMinor: 1, baseOcc: 38, baseHum: 54, baseDb: 66 },
  { zoneId: "nandi-courtyard", nodeId: "ESP32-NODE-02", bleMinor: 2, baseOcc: 64, baseHum: 56, baseDb: 71 },
  { zoneId: "inner-sanctum", nodeId: "ESP32-NODE-03", bleMinor: 3, baseOcc: 29, baseHum: 74, baseDb: 58 },
  { zoneId: "fresco-hall", nodeId: "ESP32-NODE-04", bleMinor: 4, baseOcc: 18, baseHum: 68, baseDb: 52 },
  { zoneId: "stepwell-pavilion", nodeId: "ESP32-NODE-05", bleMinor: 5, baseOcc: 14, baseHum: 61, baseDb: 49 },
];

let tick = 0;

function authHeaders() {
  const headers = { "Content-Type": "application/json" };
  if (NODE_SHARED_SECRET) {
    headers["X-HP-Node-Key"] = NODE_SHARED_SECRET;
  }
  return headers;
}

async function registerNodes() {
  for (const z of ZONES) {
    try {
      const res = await fetch(`${SERVER_URL}/api/nodes/register`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          protocol: "hp-hw/1.0",
          nodeId: z.nodeId,
          zoneId: z.zoneId,
          bleMinor: z.bleMinor,
          firmwareVersion: "1.2.0",
          ipAddress: `192.168.1.${100 + z.bleMinor}`,
          capabilities: ["vl53l1x", "dht22", "mic_adc", "piezo_adc", "sos_btn", "ble_ibeacon", "ble_gatt"],
        }),
      });
      if (res.ok) {
        console.log(`[REG] ${z.nodeId} (${z.zoneId}, BLE Minor #${z.bleMinor}) online`);
      }
    } catch (err) {
      console.error(`[REG] Backend unreachable at ${SERVER_URL}: ${err.message}`);
      return false;
    }
  }
  return true;
}

async function sendTelemetryTick() {
  tick += 1;
  for (const z of ZONES) {
    const spikeMode = SPIKE_SANCTUM && z.zoneId === "inner-sanctum";
    const wave = Math.round(Math.sin((tick + z.baseOcc) * 0.45) * 6);
    const occupancy = spikeMode ? 48 : Math.max(4, z.baseOcc + wave);
    const humidityPct = spikeMode ? 87.5 : Number((z.baseHum + Math.sin(tick * 0.25) * 4.5).toFixed(1));
    const temperatureC = Number((28.5 + Math.cos(tick * 0.2) * 1.8).toFixed(1));
    const noiseDb = spikeMode ? 84.5 : Number((z.baseDb + Math.abs(Math.sin(tick * 0.6)) * 12).toFixed(1));
    const vibrationG = spikeMode ? 0.14 : Number((0.02 + Math.abs(Math.cos(tick * 0.7)) * 0.08).toFixed(3));
    const co2Ppm = spikeMode ? 1520 : 420 + occupancy * 13;

    const payload = {
      protocol: "hp-hw/1.0",
      nodeId: z.nodeId,
      zoneId: z.zoneId,
      seq: tick,
      timestampMs: Date.now(),
      sensors: {
        occupancy,
        temperatureC,
        humidityPct,
        co2Ppm,
        noiseDb,
        vibrationG,
      },
      health: {
        wifiRssiDbm: -54 - (z.bleMinor * 2),
        freeHeapBytes: 184320,
        uptimeSec: tick * 3,
        batteryPct: 98 - z.bleMinor,
        vl53Ok: true,
        dhtOk: true,
        firmwareVersion: "1.2.0",
      },
    };

    try {
      const res = await fetch(`${SERVER_URL}/api/telemetry`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        console.error(`[SIM] Failed for ${z.zoneId}: HTTP ${res.status}`);
      } else {
        const data = await res.json();
        console.log(
          `[SIM] seq=${tick} ${z.nodeId} -> stress=${data.zone.stressScore}% lockLed=${data.directives?.lockLed} exit=${data.directives?.assignedExitId}`
        );
      }
    } catch (err) {
      console.error(`[SIM] Backend unreachable at ${SERVER_URL}: ${err.message}`);
      break;
    }
  }
}

async function main() {
  console.log(`Starting ESP32 hp-hw/1.0 Simulator -> ${SERVER_URL}`);
  await registerNodes();
  await sendTelemetryTick();
  if (RUN_ONCE) return;
  setInterval(sendTelemetryTick, 3000);
}

main();
