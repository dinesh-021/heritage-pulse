# HeritagePulse - Micro-Zone Crowd-Flow and Heritage Conservation Operations

🏛️ **Domain:** Tourism & Heritage Economy (`THE_MP_02`) — *Digital Tourism Operations and Heritage Destination Management System*

## Problem Statement
🚨 During festivals and peak holiday weekends, heritage monuments suffer severe internal bottlenecks inside narrow stone corridors, popular photo viewpoints, and covered sanctums—even when main-gate ticket counts are capped. Gate-only counters fail to measure cumulative physical stress on fragile structures (humidity and CO₂ buildup from human breath, acoustic decibel resonance, and floor vibration) or predict sudden rain-shelter rushes when thousands of outdoor visitors crowd indoors simultaneously. Inside thick stone forts, caves, and stepwells, mobile signals drop out, causing web-based QR guides and internet-only SOS buttons to fail during emergencies. Meanwhile, unverified touts spread historical misinformation and overcharge visitors, diverting revenue away from genuine local heritage artisans.

## Description
🛡️ **HeritagePulse** is a hardware-software heritage operations platform uniting **ECE non-invasive ESP32 sensor nodes** with an **AI&DS real-time crowd-flow engine and offline-first Progressive Web App (PWA)**. Rather than treating a monument as one big ticket queue, HeritagePulse splits each complex into micro-zones and maintains a live **Heritage Stress Budget** using Time-of-Flight (ToF) doorway counts, micro-climate humidity/CO₂, acoustic decibels, and vibration telemetry. When a fragile chamber reaches conservation capacity (`≥ 85%`), the system triggers an automatic cooling/ventilation recovery lock, guides tourists toward low-stress quiet paths, and clears staircase photo jams using 90-second virtual photo tokens and temporal median crowd removal. Operations teams get a graph-based **What-If Surge Simulator**, multi-exit dispersal evacuation routing, and geo-pinned damage triage, while visitors inside zero-signal stone interiors remain protected via pre-cached `IndexedDB` packs, BLE indoor beacons, and `SMS` SOS fallbacks.

## Key Features
- 🌡️ **Micro-Zone Heritage Stress Budget & Recovery Locks:** Combines ESP32 (`VL53L1X` ToF, `DHT22`, acoustic & vibration) telemetry into a `0–100%` fatigue meter per zone, automatically locking overstressed chambers for cooling recovery and recommending low-stress alternative trails.
- 📸 **Virtual Photo-Chokepoint Queue & Temporal Crowd-Eraser:** Replaces congested photo ledges with 90-second virtual turn alerts and uses multi-frame pixel-wise temporal median filtering (`Canvas` + `OpenCV`) to remove moving passersby without distorting authentic stone architecture.
- 🌧️ **Festival "What-If" Flow & Rain-Rush Simulator:** Models courtyards, corridors, and covered shelters as a capacity graph (`NetworkX` / JS engine) so authorities can simulate VIP gate closures, processions, or sudden rain-induced indoor rushes 10–60 minutes ahead.
- 📡 **Dead-Zone Offline Site Pack, BLE Tether & Dispersal Exit Routing:** Pre-caches maps, solar/monsoon ancient-engineering overlays, and security post vectors in `IndexedDB` for zero-signal interiors, pairing ESP32 BLE corridor beacons with an `SMS` SOS fallback and multi-gate evacuation balancing.
- 🧱 **Geo-Pinned Citizen Damage Triage:** Links visitor photos of cracks, seepage, or vandalism directly to the zone plaque ID, auto-classifies severity, and deduplicates repeat reports into the operations maintenance queue.
- 🏺 **HMAC-Signed Artisan Provenance & Myth-vs-Fact Check:** Verifies local craft QR tags using cryptographic `HMAC-SHA256` signatures, checks tout claims against grounded site archives, and displays official fair-price bands.

## Technologies Used
- 🌐 **Frontend PWA:** React 19, Webpack, Tailwind CSS, Lucide Icons, Service Workers & `IndexedDB`
- ⚙️ **Backend & Real-Time Sync:** Node.js, Express, WebSockets (`ws`), Cryptographic `HMAC-SHA256`
- 🧠 **AI, Vision & Simulation:** Python (`OpenCV` temporal median filter, `NetworkX` crowd simulator, `Scikit-Learn`), Browser HTML5 Canvas median engine, optional Gemini Vision API
- 🔌 **Hardware & Edge IoT (ECE):** ESP32 DevKit v1, `VL53L1X` Time-of-Flight laser counter, `DHT22` temp/humidity, `INMP441`/analog acoustic sensor, piezo vibration module, ESP32 BLE iBeacon

## Tools Used
- 💻 Visual Studio Code
- 🌿 Git & GitHub
- 📬 Postman (REST & WebSocket API testing)
- 🎨 Figma (Micro-zone topology & UI prototyping)
- 🔧 Arduino IDE / PlatformIO (ESP32 firmware flashing & serial monitor)

## Team Members
| Name | Roll Number | Role |
| --- | --- | --- |
| HARSHITH M S | 7376251EC177 | 🔧 ECE Hardware Lead — ESP32 Zone Nodes, VL53L1X ToF & Environmental Sensors |
| ANNESHYA A | 7376251EC109 | 📡 ECE Hardware — Dead-Zone BLE Beacon Mesh & Physical SOS Pillar Circuit |
| APOORVA N | 7376251EC110 | 🔊 ECE Hardware — Acoustic/Vibration Sensing, Power & Non-Invasive Mounting |
| SIVA GANAPATHY G | 7376252AD337 | 📊 AI&DS — Heritage Stress Budget Engine, What-If Flow Simulator & Dispersal Routing |
| PUGAZHENTHI K | 7376252AD284 | 👁️ AI&DS — OpenCV Temporal Crowd-Eraser, Damage Triage & Myth-vs-Fact Verifier |
| DINESH A | 7376252AD159 | 🚀 AI&DS — Offline-First PWA, Real-Time Ops Command Center & Full-Stack API Integration |

## How to Run
1. 📥 **Clone the repository:**
   ```bash
   git clone https://github.com/dinesh-021/heritage-pulse.git
   cd heritage-pulse
   ```
2. 📦 **Install backend and frontend dependencies:**
   ```bash
   npm run install:all
   ```
3. 🧪 **Run the automated backend & algorithm test suite:**
   ```bash
   npm test
   ```
4. 🚀 **Start both backend API (`:4000`) and frontend PWA (`:5173`):**
   ```bash
   npm run dev
   ```
5. 📡 **(Optional) Stream simulated ECE ESP32 hardware telemetry:**
   ```bash
   npm run sim:hardware
   ```
6. 🌍 Open `http://localhost:5173` in your browser to switch between the **Tourist Offline PWA** and the **Operations Digital Twin**.
