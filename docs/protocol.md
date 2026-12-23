# HeritagePulse Unified Software & Offline Wi-Fi Router Protocol (`HP-PROTO v2.0`)

**Suite Version:** `hp-proto/2.0` (100% Pure Software — Zero Custom IoT Hardware)  
**Scope:** End-to-end communication across **Flutter Mobile App**, **Local Wi-Fi Router LAN Relay (No Internet Required)**, **Cloudflare Workers Edge + D1 + WebSockets (`hp-ws/1.0`)**, **Node.js LAN Server (`backend/`)**, and **Admin Control Centre (`admin_web/`)**.

---

## 1. Protocol Stack Overview

| Layer / Channel | Protocol ID | Transport | Primary Purpose |
| :--- | :--- | :--- | :--- |
| **Cloud / LAN REST API** | `hp-api/1.0` | HTTPS / HTTP JSON (`/api/*`) | Real-location SOS + delete, Photo damage + delete, Maps, QR, Crowd & Admin ops |
| **Offline Wi-Fi Router Relay** | `hp-lan/1.0` | Local Wi-Fi LAN HTTP (`http://<router-ip>:4000`) | Zero-internet emergency SOS & damage relay when mobile data is unavailable |
| **Real-Time Live Sync** | `hp-ws/1.0` | WebSocket JSON (`/ws`) | Instant SOS alerts, SOS/damage deletion sync, zone stress & telemetry updates |
| **Standalone SMS Fallback** | `HP1` (`sos:` v1) | GSM SMS (`sms:` URI + webhook) | Offline emergency text fallback (`<= 160` chars) & `112` dialer integration |
| **Zone Plaque & Provenance** | `hp-art/1.0` | QR URI + HMAC-SHA256 | Multilingual monument QR guides and anti-counterfeit local craft verification |

---

## 2. Offline Wi-Fi Router SOS & Telemetry Sequence

```mermaid
sequenceDiagram
    participant APP as Mobile App / PWA (Offline or Online)
    participant WIFI as Site Wi-Fi Router LAN Server (http://<router-ip>:4000)
    participant CLOUD as Cloudflare Edge API + LiveHub WS
    participant ADMIN as Admin Control Centre

    alt Internet Available
        APP->>CLOUD: POST /api/sos {locationName, coords}
        CLOUD-->>ADMIN: WS push {event: "sos", alert}
    else Dead-Zone / No Internet (Connected to Site Wi-Fi Router Only)
        APP->>WIFI: POST /api/sos {locationName, coords, source: "wifi_router_lan_offline"}
        WIFI-->>ADMIN: Local LAN WS push {event: "sos", alert}
        WIFI-->>APP: 201 OK {deliveryConfirmed: true}
    else Completely Offline (No Internet & No Wi-Fi Router)
        APP->>APP: Queue in SQLite (offline_sos_outbox) + SMS HP1|SOS|... / 112 Dialer
    end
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
  "ipAddress": "192.168.1.100",
  "capabilities": ["wifi_router_relay", "qr_checkin", "ai_forecast", "weather_feed", "sos_relay"]
}
```

### 3.3 Telemetry Stream (`POST /api/telemetry`)
Supports both structured `hp-api/1.0` software monitor payloads and legacy flat JSON payloads:

```json
{
  "protocol": "hp-api/1.0",
  "nodeId": "ROUTER-ZONE-03",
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
    "wifiRssiDbm": -42,
    "uptimeSec": 126,
    "firmwareVersion": "software-2.0"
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
  "protocol": "hp-api/1.0",
  "zone": { "id": "inner-sanctum", "stressScore": 76, "recoveryLocked": false },
  "node": { "nodeId": "ROUTER-ZONE-03", "status": "online", "lastSeq": 42, "packetCount": 42 },
  "directives": {
    "recoveryLocked": false,
    "lockUntil": null,
    "telemetryIntervalMs": 3000,
    "assignedExitId": "EXIT-SOUTH",
    "assignedExitName": "South Stepwell Gate",
    "ackSeq": 42,
    "serverTime": "2026-12-23T06:00:00.000Z"
  }
}
```

### 3.4 Zone Monitor Liveness & Software Simulation
- **Online:** `now - lastSeenAt <= 15,000 ms`
- **Stale:** `15,000 ms < now - lastSeenAt <= 45,000 ms`
- **Standby/Offline:** `now - lastSeenAt > 45,000 ms`
- No physical microcontroller or BLE chip is needed: zone crowd, queue, and weather metrics come from QR check-ins, ticket bookings, visitor reports, official weather feeds, and labeled software simulation.

---

## 4. Offline Wi-Fi Router LAN Relay (`Zero Internet, Zero Extra Hardware`)

Any standard Wi-Fi router creating a local WLAN lets visitors and heritage site officers stay connected without internet:

1. Connect the PC/Laptop running **HeritagePulse Backend (`:4000`)** and **Admin Control Centre** to the site **Wi-Fi Router**.
2. Connect visitor Android phones to the same **Wi-Fi Router SSID** (even with zero mobile data / zero ISP fiber).
3. If Cloud HTTPS (`heritagepulse-api...workers.dev`) is unreachable, the app automatically fails over through:
   - **Tier 2 (`WifiRouterService` / `hardwareBridge`):** Probes `http://<router-lan-ip>:4000` (e.g. `192.168.1.100:4000`) and delivers live SOS + photo reports over LAN straight to the PC Admin Portal.
   - **Tier 3 (Standalone Offline):** Saves to on-device SQLite / IndexedDB (`offline_sos_outbox` / `offline_damage_outbox`) and opens SMS (`HP1|SOS|...`) or `112`.

### 4.1 Zone Channel Allocation

| Channel | Zone ID | Zone Name | Software Monitor ID |
| :---: | :--- | :--- | :--- |
| `1` | `main-gopuram` | Main Tower Gate | `ROUTER-ZONE-01` |
| `2` | `nandi-courtyard` | Nandi Courtyard | `ROUTER-ZONE-02` |
| `3` | `inner-sanctum` | Inner Hall | `ROUTER-ZONE-03` |
| `4` | `fresco-hall` | Painting Wall Hall | `ROUTER-ZONE-04` |
| `5` | `stepwell-pavilion` | Cool Stepwell Hall | `ROUTER-ZONE-05` |

---

## 5. WebSocket Protocol (`hp-ws/1.0` on `/ws`)

### 5.1 Server -> Client Frame Envelope
```json
{
  "protocol": "hp-ws/1.0",
  "type": "telemetry",
  "event": "telemetry",
  "seq": 14,
  "timestamp": "2026-12-23T06:00:00.000Z",
  "payload": { "zoneId": "inner-sanctum", "nodeId": "ROUTER-ZONE-03" },
  "state": { "...": "full site state snapshot" }
}
```
Supported `type` values: `init`, `state_snapshot`, `telemetry`, `zone_lock`, `sos`, `damage_report`, `photo_queue`, `node_status`, `reset`, `pong`, `ack`, `error`.

### 5.2 Client -> Server Commands
- **Heartbeat:** `{ "type": "ping", "clientTime": 1734710000000 }` -> `{ "type": "pong", "clientTime": 1734710000000, "serverTime": "..." }`
- **Channel Filter:** `{ "type": "subscribe", "channels": ["telemetry", "sos", "nodes"] }` -> `{ "type": "ack", "payload": { "channels": [...] } }`
- **WS Telemetry Ingest:** `{ "type": "telemetry", "payload": { ... } }` -> updates state, broadcasts `telemetry`, replies `ack`

---

## 6. Dead-Zone SMS SOS Protocol (`HP1` & `sos:` Legacy)

### 6.1 Outbound Visitor SMS Grammar (`<= 160` ASCII chars)
- **V2 (`HP1`):**
  `HP1|SOS|<siteId>|<zoneId>|Z<channel>|<source>|<lat>,<lng>|<visitor>`
  Example: `HP1|SOS|brihad-heritage-01|inner-sanctum|Z3|wifi_router_lan_offline|10.7831,79.1326|Dinesh A.`
- **V1 (Legacy):**
  `sos:<siteId>:<zoneId>:<lat>,<lng>`
  Example: `sos:brihad-heritage-01:inner-sanctum:10.7831,79.1326`

### 6.2 Inbound Gateway Endpoint (`POST /api/sms/inbound` or `POST /api/sos { rawSms }`)
Accepts `{ rawSms }`, `{ from, body }`, or Twilio-compatible `{ From, Body }`. Resolves `zoneId`, computes balanced dispersal exit, records alert, broadcasts WS `sos`, and returns an SMS ACK string:
```text
HP1|ACK|SOS-912|inner-sanctum|EXIT-SOUTH|South Stepwell Gate
```

---

## 7. QR Plaque & Cryptographic Provenance (`hp-art/1.0`)

- **Zone QR URI:** `heritagepulse://zone/<siteId>/<zoneId>?ch=<channel>`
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
    "message": "Invalid telemetry reading",
    "details": ["humidityPct must be between 0 and 100"]
  }
}
```
Codes: `HP_ERR_VALIDATION`, `HP_ERR_UNKNOWN_ZONE`, `HP_ERR_UNKNOWN_NODE`, `HP_ERR_NOT_FOUND`, `HP_ERR_NODE_AUTH`, `HP_ERR_MALFORMED_SMS`, `HP_ERR_MALFORMED_FRAME`.
