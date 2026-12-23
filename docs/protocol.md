# HeritagePulse Unified Communication Protocol (`HP-PROTO v1.0`)

**Suite Version:** `hp-proto/1.0`  
**Scope:** End-to-end wire protocols across **ESP32 Zone Nodes**, **ESP32 BLE Beacons**, **Node.js/Express + WebSocket Backend**, **Offline-First Tourist PWA (Web Bluetooth / Web Serial / SMS / IndexedDB)**, and **Operations Command Center**.

---

## 1. Protocol Stack Overview

| Layer / Channel | Protocol ID | Transport | Primary Purpose |
| :--- | :--- | :--- | :--- |
| **REST Control & Telemetry** | `hp-api/1.0` | HTTP/1.1 JSON (`/api/*`) | Zone state, telemetry ingestion, node fleet, SMS webhook, triage, provenance |
| **ESP32 Sensor & Directive Link** | `hp-hw/1.0` | Wi-Fi HTTP JSON + USB Serial JSON | VL53L1X crowd counts, DHT22 climate, acoustic dB, vibration, LED/lock directives |
| **Real-Time Twin Sync** | `hp-ws/1.0` | WebSocket JSON (`/ws`) | Typed live state pushes, telemetry stream, `ping`/`pong`, WS-side telemetry & BLE sighting |
| **Dead-Zone BLE Beacon & GATT** | `hp-ble/1.0` | Bluetooth Low Energy (iBeacon + GATT) | Zero-GPS indoor zone pin, live offline stress read/notify, BLE pillar SOS trigger |
| **Dead-Zone SMS Fallback** | `HP1` (`sos:` v1) | GSM SMS (`sms:` URI + webhook) | Zero-internet emergency dispatch (`<= 160` chars) & exit routing ACK |
| **Zone Plaque & Provenance** | `hp-art/1.0` | QR / NFC NTAG215 URI + HMAC-SHA256 | Micro-zone deep-linking (`heritagepulse://zone/...`) and anti-counterfeit craft tags |

---

## 2. End-to-End Hardware-to-Client Dataflow

```mermaid
sequenceDiagram
    participant ESP as ESP32 Zone Node (hp-hw/1.0)
    participant BLE as ESP32 BLE Beacon (hp-ble/1.0)
    participant API as Express + WS Server (hp-api/1.0, hp-ws/1.0)
    participant PWA as Tourist PWA (Web BLE / Offline DB)
    participant OPS as Operations Console

    ESP->>API: POST /api/nodes/register
    API-->>ESP: 200 OK + directives (interval, lockLed, exit)

    loop Every 3000 ms
        ESP->>API: POST /api/telemetry {seq, sensors, health}
        API->>API: Stress Budget Engine (>=85% -> recoveryLocked=true)
        API-->>ESP: 200 OK {directives: {recoveryLocked, alertLed, ackSeq}}
        API-->>OPS: WS {type: "telemetry", seq, state}
    end

    Note over BLE,PWA: Inside stone dead-zone (zero cellular / Wi-Fi)
    BLE-->>PWA: iBeacon (UUID 7A91D4B0..., Major=101, Minor=3) + GATT Service 7A91D4B1...
    PWA->>BLE: Read ZoneMeta (7A91D4B2) & Telemetry (7A91D4B3)
    PWA->>BLE: Write SOS (7A91D4B4) -> HP1|SOS|... (if pillar in range)
    PWA-->>API: Fallback sms:+911800112202?body=HP1|SOS|... (via GSM Gateway POST /api/sms/inbound)
    API-->>OPS: WS {type: "sos", alert, evacuationRoute}
```

---

## 3. ESP32 Hardware Node Protocol (`hp-hw/1.0`)

### 3.1 Node Authentication (Optional Shared Secret)
When `NODE_SHARED_SECRET` is configured on the backend, hardware requests MUST include:
- `X-HP-Node-Key: <shared-secret>` **or**
- `X-HP-Signature: <hex(HMAC-SHA256(secret, "<timestampMs>:<nodeId>:<zoneId>"))>` with `X-HP-Timestamp: <timestampMs>`

In local development (when `NODE_SHARED_SECRET` is empty), open ingestion is allowed, and any provided signature is still verified if headers are present.

### 3.2 Node Registration (`POST /api/nodes/register`)
```json
{
  "protocol": "hp-hw/1.0",
  "nodeId": "ESP32-NODE-03",
  "zoneId": "inner-sanctum",
  "firmwareVersion": "1.2.0",
  "bleMinor": 3,
  "ipAddress": "192.168.1.43",
  "capabilities": ["vl53l1x", "dht22", "mic_adc", "piezo_adc", "sos_btn", "ble_ibeacon", "ble_gatt"]
}
```

### 3.3 Telemetry Packet (`POST /api/telemetry`)
Supports both structured `hp-hw/1.0` payloads and legacy flat JSON payloads:

```json
{
  "protocol": "hp-hw/1.0",
  "nodeId": "ESP32-NODE-03",
  "zoneId": "inner-sanctum",
  "seq": 42,
  "timestampMs": 126000,
  "sensors": {
    "occupancy": 28,
    "deltaIn": 2,
    "deltaOut": 1,
    "temperatureC": 29.1,
    "humidityPct": 74.0,
    "co2Ppm": 940,
    "noiseDb": 59.2,
    "vibrationG": 0.032
  },
  "health": {
    "wifiRssiDbm": -58,
    "freeHeapBytes": 184320,
    "uptimeSec": 126,
    "batteryPct": 96,
    "vl53Ok": true,
    "dhtOk": true,
    "firmwareVersion": "1.2.0"
  }
}
```

**Validation Bounds:**
- `occupancy`: `0 .. 10000`
- `temperatureC`: `-20 .. 80`
- `humidityPct`: `0 .. 100`
- `co2Ppm`: `250 .. 10000`
- `noiseDb`: `0 .. 140`
- `vibrationG`: `0 .. 16`

**Server Response + Downlink Directives (`200 OK`):**
```json
{
  "ok": true,
  "protocol": "hp-hw/1.0",
  "zone": { "id": "inner-sanctum", "stressScore": 76, "recoveryLocked": false },
  "node": { "nodeId": "ESP32-NODE-03", "status": "online", "lastSeq": 42, "packetCount": 42 },
  "directives": {
    "recoveryLocked": false,
    "lockUntil": null,
    "alertLed": false,
    "lockLed": false,
    "telemetryIntervalMs": 3000,
    "assignedExitId": "EXIT-SOUTH",
    "assignedExitName": "South Stepwell Gate",
    "ackSeq": 42,
    "serverTime": "2026-12-20T15:55:00.000Z"
  }
}
```

### 3.4 Node Liveness & Offline Ring Buffer
- **Online:** `now - lastSeenAt <= 15,000 ms`
- **Stale:** `15,000 ms < now - lastSeenAt <= 45,000 ms`
- **Offline:** `now - lastSeenAt > 45,000 ms`
- When Wi-Fi drops, `zone_node_esp32.ino` buffers up to `16` telemetry frames and pending SOS triggers in RAM and flushes them in chronological order once Wi-Fi reconnects (or emits JSON lines on USB Serial `115200 baud` for Web Serial / local bridge capture).

---

## 4. BLE Indoor Beacon & GATT Protocol (`hp-ble/1.0`)

### 4.1 iBeacon Advertising Frame (Zero-GPS Pin)
- **Manufacturer ID:** `0x4C00` (Apple iBeacon format)
- **Site Proximity UUID:** `7A91D4B0-2026-4E11-8B02-7376251EC177`
- **Major:** `101` (Brihad Heritage & Stepwell Complex)
- **Calibrated Tx Power @ 1m:** `-59 dBm`
- **Path-Loss Formula:** `d = 10 ^ ((txPower - rssi) / (10 * 2.4))`
- **Zone Minor Allocation:**

| Minor | Zone ID | Zone Name | Hardware Node |
| :---: | :--- | :--- | :--- |
| `1` | `main-gopuram` | Main Gopuram Gate | `ESP32-NODE-01` |
| `2` | `nandi-courtyard` | Nandi Open Courtyard | `ESP32-NODE-02` |
| `3` | `inner-sanctum` | Inner Sanctum Chamber | `ESP32-NODE-03` |
| `4` | `fresco-hall` | Painted Fresco Hall | `ESP32-NODE-04` |
| `5` | `stepwell-pavilion` | Stepwell Pavilion | `ESP32-NODE-05` |

### 4.2 Web-Bluetooth Compatible GATT Service (`7A91D4B1-2026-4E11-8B02-7376251EC177`)
Because standard browser Web Bluetooth relies on GATT services for reliable peripheral interaction, every HeritagePulse beacon/node exposes:

| Characteristic | UUID | Properties | Wire Format |
| :--- | :--- | :--- | :--- |
| **Zone Metadata** | `7a91d4b2-2026-4e11-8b02-7376251ec177` | `READ` | `site=brihad-heritage-01;zone=inner-sanctum;minor=3;exit=EXIT-SOUTH;name=Inner Sanctum Chamber` |
| **Live Telemetry** | `7a91d4b3-2026-4e11-8b02-7376251ec177` | `READ \| NOTIFY` | `occ=28;stress=76;lock=0;temp=29.1;hum=74.0;co2=940;db=59.0` |
| **Offline BLE SOS** | `7a91d4b4-2026-4e11-8b02-7376251ec177` | `WRITE \| WRITE_NR` | `HP1\|SOS\|<siteId>\|<zoneId>\|M<minor>\|ble_gatt\|\|<visitor>` |

---

## 5. WebSocket Protocol (`hp-ws/1.0` on `/ws`)

### 5.1 Server -> Client Frame Envelope
```json
{
  "protocol": "hp-ws/1.0",
  "type": "telemetry",
  "event": "telemetry",
  "seq": 14,
  "timestamp": "2026-12-20T15:56:00.000Z",
  "payload": { "zoneId": "inner-sanctum", "nodeId": "ESP32-NODE-03" },
  "state": { "...": "full site state snapshot" }
}
```
Supported `type` values: `init`, `state_snapshot`, `telemetry`, `zone_lock`, `sos`, `damage_report`, `photo_queue`, `node_status`, `ble_localized`, `reset`, `pong`, `ack`, `error`.

### 5.2 Client -> Server Commands
- **Heartbeat:** `{ "type": "ping", "clientTime": 1734710000000 }` -> `{ "type": "pong", "clientTime": 1734710000000, "serverTime": "..." }`
- **Channel Filter:** `{ "type": "subscribe", "channels": ["telemetry", "sos", "nodes"] }` -> `{ "type": "ack", "payload": { "channels": [...] } }`
- **WS Telemetry Ingest:** `{ "type": "hardware_telemetry", "payload": { ... } }` -> updates state, broadcasts `telemetry`, replies `ack`
- **WS BLE Localization:** `{ "type": "ble_sighting", "payload": { "readings": [{ "minor": 3, "rssi": -61 }] } }` -> replies `ble_localized`

---

## 6. Dead-Zone SMS SOS Protocol (`HP1` & `sos:` Legacy)

### 6.1 Outbound Visitor SMS Grammar (`<= 160` ASCII chars)
- **V2 (`HP1`):**
  `HP1|SOS|<siteId>|<zoneId>|M<bleMinor>|<source>|<lat>,<lng>|<visitor>`
  Example: `HP1|SOS|brihad-heritage-01|inner-sanctum|M3|ble_tether|10.7831,79.1326|Dinesh A.`
- **V1 (Legacy):**
  `sos:<siteId>:<zoneId>:<lat>,<lng>`
  Example: `sos:brihad-heritage-01:inner-sanctum:10.7831,79.1326`

### 6.2 Inbound Gateway Endpoint (`POST /api/sms/inbound` or `POST /api/sos { rawSms }`)
Accepts `{ rawSms }`, `{ from, body }`, or Twilio-compatible `{ From, Body }`. Resolves `zoneId` (or maps `M<bleMinor>` fallback when `zoneId` is missing), computes balanced dispersal exit, records alert, broadcasts WS `sos`, and returns an SMS ACK string:
```text
HP1|ACK|SOS-912|inner-sanctum|EXIT-SOUTH|South Stepwell Gate
```

---

## 7. QR / NFC Plaque & Cryptographic Provenance (`hp-art/1.0`)

- **Zone NFC/QR URI:** `heritagepulse://zone/<siteId>/<zoneId>?minor=<bleMinor>`
- **Artisan Craft QR Token:** `<artisanId>:<batchCode>:<hmac16>` where `hmac16 = HMAC-SHA256(HMAC_SECRET, "<artisanId>:<batchCode>").hex().slice(0, 16)`
- **Artisan URI Wrapper:** `heritagepulse://artisan/<artisanId>:<batchCode>:<hmac16>`

---

## 8. Standard Error Envelope & Codes

All non-2xx API responses return:
```json
{
  "ok": false,
  "protocol": "hp-api/1.0",
  "error": {
    "code": "HP_ERR_VALIDATION",
    "message": "Invalid telemetry sensor reading",
    "details": ["humidityPct must be between 0 and 100"]
  }
}
```
Codes: `HP_ERR_VALIDATION`, `HP_ERR_UNKNOWN_ZONE`, `HP_ERR_UNKNOWN_NODE`, `HP_ERR_NOT_FOUND`, `HP_ERR_NODE_AUTH`, `HP_ERR_MALFORMED_SMS`, `HP_ERR_MALFORMED_FRAME`.
