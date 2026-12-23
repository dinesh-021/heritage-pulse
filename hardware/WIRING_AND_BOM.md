# ECE Hardware Wiring & Bill of Materials (Non-Invasive Pilot)

> **Conservation Rule:** All modules mount onto **freestanding metal stanchions, wooden frames, or weighted removable bases** using clamps/zip-ties—zero drilling into ancient stone surfaces.

## 1. ESP32 Micro-Zone Node Pinout (`zone_node_esp32.ino`)

| Component | ESP32 Pin | Protocol / Signal | Role |
| :--- | :--- | :--- | :--- |
| **VL53L1X ToF Sensor** | `GPIO 21 (SDA)`, `GPIO 22 (SCL)`, `3.3V`, `GND` | I2C (`0x29`) | Privacy-safe doorway crowd entry/exit counter |
| **DHT22 / SCD41** | `GPIO 4 (DATA)` (or I2C for SCD41), `3.3V`, `GND` | Digital / I2C | Micro-climate temperature, humidity & $\text{CO}_2$ |
| **INMP441 / Analog Mic** | `GPIO 34 (ADC1_CH6)` | Analog / I2S | Acoustic dB load near fragile frescoes/chambers |
| **Piezo / Vibration Sensor** | `GPIO 35 (ADC1_CH7)` | Analog | Structural floor vibration during festival surges |
| **Physical SOS Button** | `GPIO 13` → `GND` (`INPUT_PULLUP`) | Digital Active-LOW | One-press emergency pillar trigger |
| **Alert & Recovery LEDs** | `GPIO 2` (SOS), `GPIO 15` (Recovery Lock) | Digital Output | Local visual indicator when chamber is cooling |

## 2. Student Prototype Bill of Materials (BOM)

| Item | Qty | Est. Cost (INR) | Notes |
| :--- | :---: | :---: | :--- |
| ESP32 DevKit v1 (Wi-Fi + BLE) | 2 | ₹700 | 1 Zone Sensor Node + 1 Dead-Zone BLE Beacon |
| VL53L1X Time-of-Flight Laser Sensor | 1 | ₹350 | Counts doorway crossings without capturing faces |
| DHT22 Temp & Humidity Module | 1 | ₹180 | Feeds Heritage Stress Budget humidity multiplier |
| Analog Sound Sensor (KY-037 / MAX4466) | 1 | ₹120 | Measures ambient crowd/loudspeaker dB stress |
| Piezo Vibration Sensor Module | 1 | ₹90 | Detects heavy footfall/DJ structural vibration |
| Push Button + 5mm LEDs + Resistors | 1 set | ₹60 | Simulates SOS pillar & Conservation Lock indicator |
| NFC NTAG215 Stickers + Laminated QR Cards | 5 | ₹200 | Placed on monument zone cards for mobile scanning |
| Breadboard + Jumper Wires + Power Bank | 1 set | ₹600 | Portable USB battery operation (no wall wiring) |
| **Total Prototype Kit** | | **~₹2,300** | Works seamlessly with `backend/` via Wi-Fi |

## 3. Running Without Physical Hardware (Simulator Mode)

When testing software locally without ESP32 boards connected, run:

```bash
npm run sim:hardware
```

This registers all 5 ESP32 nodes and streams live `hp-hw/1.0` packets to `POST /api/telemetry` (supports `--once` and `--spike`).

## 4. Direct USB Serial & BLE GATT Integration

- **USB Serial Bridge (`hp-hw/1.0`):** Flash `zone_node_esp32.ino` and connect via Chrome/Edge **Web Serial** inside the Operations Console, or run:
  ```powershell
  powershell -ExecutionPolicy Bypass -File scripts/serial_bridge.ps1 -Port COM3
  ```
- **BLE iBeacon + GATT (`hp-ble/1.0`):** Flash `ble_beacon_esp32.ino`. It broadcasts iBeacon UUID `7A91D4B0-2026-4E11-8B02-7376251EC177` (Major `101`, Minor `1..5`) and exposes GATT Service `7A91D4B1-2026-4E11-8B02-7376251EC177` (`7A91D4B2` zone meta, `7A91D4B3` live telemetry, `7A91D4B4` offline BLE SOS write) for browser **Web Bluetooth** scanning.
