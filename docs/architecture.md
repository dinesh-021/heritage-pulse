# System Architecture - HeritagePulse

## 1. End-to-End Architecture

```
[ECE Hardware Layer]                 [AI&DS Backend + AI Layer]             [Client Applications]
────────────────────                 ──────────────────────────             ─────────────────────
ESP32 Zone Nodes                     Express + WebSocket Server             Tourist Offline PWA
 ├─ VL53L1X ToF Counter   ──HTTP──▶  ├─ Stress Budget Engine      ──WS──▶   ├─ IndexedDB Dead-Zone Pack
 ├─ DHT22 Temp/Humidity              ├─ What-If Flow Simulator              ├─ Temporal Crowd-Eraser Lab
 ├─ INMP441 Sound (dB)               ├─ Virtual Photo Queue                 ├─ Sun/Hydrology Simulator
 ├─ ADXL345 Vibration                ├─ Citizen Damage Triage               └─ SMS SOS & Dispersal Exit
 └─ SOS Button + LED                 └─ HMAC Provenance + RAG     ──WS──▶  Operations Command Center
                                                                            ├─ Live Micro-Zone Heat Map
ESP32 BLE Beacons        ──BLE───▶   Python AI Scripts (`ai_models/`)       ├─ Festival What-If Sandbox
 (Zero-GPS Indoor Pin)               ├─ OpenCV Temporal Median Filter       └─ SOS & Maintenance Queue
                                     └─ NetworkX Surge Simulator
```

## 2. Team Division (ECE Hardware + AI&DS Software)

- **ECE Hardware Team (`hardware/`):** Builds non-invasive battery/USB-powered ESP32 zone nodes (`zone_node_esp32.ino`), BLE stone-corridor localization beacons (`ble_beacon_esp32.ino`), wiring schematics (`WIRING_AND_BOM.md`), and live telemetry testing (`simulator/mock_esp32.js`).
- **AI&DS Software Team (`backend/`, `ai_models/`, `frontend/`):** Implements the Heritage Stress Budget formula, graph-based rain/gate-closure flow simulation, multi-exit dispersal routing, OpenCV/Canvas temporal crowd-eraser, damage triage, HMAC craft verification, and the offline-first PWA.
