# HeritagePulse — Smart Heritage Conservation, Crowd-Flow & Offline Operations

🏛️ **Domain:** Tourism & Heritage Economy (`THE_MP_02`) — *Offline-First Destination Operations, Micro-Zone Conservation & Multilingual Visitor Guide*

---

## Table of Contents
1. [Problem Statement](#problem-statement)
2. [Solution Overview](#solution-overview)
3. [Full System Architecture](#full-system-architecture)
4. [Key Capabilities & Recent Offline-First Upgrades](#key-capabilities--recent-offline-first-upgrades)
5. [Repository Structure](#repository-structure)
6. [Security & Role-Based Access Control (RBAC)](#security--role-based-access-control-rbac)
7. [API, Real-Time & Edge Documentation](#api-real-time--edge-documentation)
8. [How to Run Each Module](#how-to-run-each-module)
9. [Team Members](#team-members)

---

## Problem Statement
🚨 During festivals and peak holiday weekends, heritage monuments suffer severe bottlenecks inside narrow stone corridors, popular photo viewpoints, and covered sanctums—even when main-gate ticket counts are capped. Gate-only counters fail to measure cumulative physical stress on fragile stone structures (breath humidity, CO₂ buildup, acoustic resonance, and floor vibration) or predict sudden rain-shelter rushes when thousands of outdoor visitors crowd indoors simultaneously.

Inside thick stone forts, temples, caves, and stepwells, cellular connectivity frequently drops out, causing web-based QR guides, interactive maps, damage reporting, and internet-only SOS buttons to fail during emergencies. Meanwhile, unverified touts spread historical misinformation and overcharge visitors, diverting income away from genuine local heritage artisans.

---

## Solution Overview
🛡️ **HeritagePulse** unites **ESP32 micro-zone environmental & BLE sensors**, a **Node.js + Cloudflare Workers/D1 serverless edge backend**, a **Python FastAPI OpenCV/NetworkX AI service**, a **React + TypeScript Operations Control Centre (`admin_web/`)**, and an **Offline-First Flutter Android App (`mobile_flutter/`)**.

Instead of treating a monument as one single entry queue, HeritagePulse divides the campus into **micro-zones** and computes a live **Heritage Stress Budget (`0–100%`)** using Time-of-Flight doorway people counting, temperature/humidity, CO₂, sound decibels, and vibration telemetry. When a sensitive zone reaches `≥ 85%`, the platform recommends cooler, quieter paths, schedules virtual photo turns, balances evacuation exits, and switches cleanly to bundled **on-device offline storage** when mobile signal is lost.

---

## Full System Architecture

```text
+-------------------------------------------------------------------------+
|                       VISITOR & STAFF CLIENTS                           |
|  - Flutter Android App (mobile_flutter/) : Offline SQLite, Vector Map,  |
|    17 Languages, QR Scan & Report, BLE + SMS + 112 SOS, 3D Twin         |
|  - Tourist PWA & Capacitor Android (frontend/) : IndexedDB + Offline    |
|  - Operations Control Centre (admin_web/) : React 19 + MapLibre + PDF   |
+-----------------------------------+-------------------------------------+
                                    | HTTPS REST + WebSocket (/ws)
                                    v
+-------------------------------------------------------------------------+
|                    BACKEND & CLOUDFLARE EDGE API                        |
|  - Cloudflare Worker + D1 SQLite + Durable Object LiveHub               |
|    (cloudflare_worker/ -> heritagepulse-api.heritagepulse-ad08.workers) |
|  - Node.js + Express + node:sqlite Backend (backend/)                   |
|  - FastAPI + OpenCV + NetworkX AI Service (ai_service/ & ai_models/)    |
+-----------------------------------+-------------------------------------+
                                    | Wi-Fi / BLE / Serial Bridge
                                    v
+-------------------------------------------------------------------------+
|                     ESP32 MICRO-ZONE HARDWARE (ECE)                     |
|  - Zone Sensor Nodes: VL53L1X ToF + DHT22 + Acoustic + Piezo Vibration  |
|  - BLE Proximity Beacons & Physical SOS Pillars (HP1 SMS/BLE Protocol)  |
+-------------------------------------------------------------------------+
```

---

## Key Capabilities & Recent Offline-First Upgrades

### 📱 Flutter Android Application (`mobile_flutter/`)
Built with Flutter & Dart for both **Visitors** and **Staff / Administrators**:
- **Zero-Internet Offline Mode:** Bundled SQLite dataset (`OfflineSeed` + `OfflineDatabase` v4) powers offline maps, 6+ pre-cached monument QR stories, local Q&A chatbot (`askChatbotOfflineAware`), offline visit passes, offline damage reporting queue (`offline_damage_outbox`), offline Admin QR creation (`offline_qr_outbox`), and automatic background sync when online.
- **Simple Words & Full 17-Language Support:** Plain everyday wording across every screen with full multi-language switching (English, Tamil, Hindi, Telugu, Malayalam, Kannada, Bengali, Marathi, Gujarati, Punjabi, Odia, Assamese, Urdu with RTL layout, Sanskrit, French, Japanese, Spanish).
- **First-Time Interactive User Guide:** Persistent 4-step onboarding (`OnboardingScreen`) plus an in-app interactive 4-step tour dialog (`How to Use This App`) on first launch and replayable anytime via `?` in the top bar.
- **Offline Interactive Vector Map & Preferences:** Responsive `Places Around You` sheet (`isExpanded` dropdowns, adaptive layout without overflow) and `GoogleStyleMonumentMap` with built-in **Offline Vector Map** (`_GMapLayer.offlineVector` with real-coordinate distance rings and grid layers) + `DirectGeoFallback` offline nearby stop discovery.
- **Scan & Report Problem Workflow:** Toggle directly between **Open Story** and **Scan & Report Problem** inside `QrScannerScreen`, or tap **Report Problem Here** on any plaque inside `HeritageDetailScreen` to attach photos/severity and queue reports offline or online.
- **Offline Emergency SOS (`SMS` + `Call 112` + Nearest Exit):** Saves GPS coordinates locally, identifies the nearest shaded exit gate, writes `HP1|SOS|...` wire payloads to BLE beacons / SMS Composer, and launches emergency dialing (`tel:112`).
- **Admin QR Maker & Multilingual CMS:** Staff and Admins can generate new QR records online or offline, preview scannable QR cards full-screen, export **PNG** images and printable **PDF** signboards, and edit localized translations cleanly.
- **Deduplicated Error Handling & State Persistence:** Uses `IndexedStack` across Visitor & Admin shells plus cooldown-deduplicated notifications (`UiFeedback.showSnack`) to prevent repeated error popups.

### 🖥️ HeritagePulse Operations Control Centre (`admin_web/`)
- Built with **React 19, TypeScript, Vite, Tailwind CSS, TanStack Query, MapLibre GL, Recharts, QRCode, and jsPDF**.
- Multi-page operations workspace: Overview Dashboard, Live Site Map, Crowd Management, Booking Management, Weather Monitoring, Evacuation Management, SOS Emergency Centre, Damage Reports, Hardware & IoT Fleet, Tourists & QR CMS, Analytics Reports, Notifications/Audit Logs, and RBAC Settings.
- Static assets configuration in `admin_web/wrangler.jsonc` (`heritagepulse-admin`).

### 🌐 Backend, Edge Worker, AI Service & Hardware
- **Stress Budget Engine:** Computes weighted micro-zone fatigue (`0–100%`) and automatic conservation recovery locks (`≥ 85%`).
- **Festival What-If Simulator:** `NetworkX` (`ai_models/festival_flow_model.py`) and JS flow engine simulating rain rushes, gate closures, and crowd multipliers 10–60 minutes ahead.
- **Temporal Median Crowd-Eraser:** `OpenCV` alignment & median filtering (`ai_models/crowd_eraser.py`) and browser Canvas implementation removing transient foot traffic from burst frames.
- **Damage Triage & Provenance:** Severity classification, duplicate report aggregation, and `HMAC-SHA256` verification of genuine local craft tokens (`AT-01:...`).

---

## Repository Structure

```text
heritage-pulse/
├── mobile_flutter/           # Native Flutter Android app (Visitor & Admin portals, offline SQLite, 3D viewer, QR & SOS)
├── admin_web/                # React 19 + TypeScript + Vite Operations Control Centre (MapLibre, Recharts, jsPDF)
├── cloudflare_worker/        # Cloudflare Workers edge API, D1 schema & Durable Object LiveHub WebSocket server
├── backend/                  # Node.js + Express + WebSockets + node:sqlite backend API, auth, engines & tests
├── frontend/                 # Offline-first React Tourist PWA & Capacitor Android wrapper
├── ai_service/               # Python FastAPI microservice exposing OpenCV & NetworkX AI endpoints
├── ai_models/                # Python OpenCV temporal crowd eraser & NetworkX festival crowd flow models
├── hardware/                 # ESP32 zone node firmware, BLE iBeacon firmware, mock simulator & WIRING_AND_BOM.md
├── shared/                   # Shared wire constants and HP1 compact SOS protocol helpers
├── docs/                     # OpenAPI (`openapi.json`), AsyncAPI (`asyncapi.yaml`), architecture & protocol specs
├── scripts/                  # Dev runner, serial-to-HTTP bridge, Android icon generator & Flutter APK build script
├── .env.example              # Environment variable template
├── render.yaml               # Render container deployment blueprint for backend API
└── package.json              # Root workspace scripts
```

---

## Security & Role-Based Access Control (RBAC)
- **Strict Portal Separation:** Public Visitors cannot sign into Staff/Officer portals; officer roles (`admin`, `security_officer`, `conservation_officer`, `maintenance_officer`) are isolated by role checks.
- **Step-Up 2FA Clearance:** Critical administrative operations require secondary OTP/PIN verification (`X-HP-Admin-StepUp`).
- **Authentication & Cryptography:** `scrypt` password hashing, `HS256` JWT access tokens + rotating refresh tokens, Google OAuth verification, OTP verification, and `HMAC-SHA256` payload signatures for tickets and artisan provenance cards.
- **Secret Hygiene:** Production deployments read secrets (`JWT_SECRET`, `HMAC_SECRET`, `AUTHORITY_SECURITY_PIN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GEMINI_API_KEY`) strictly from environment variables / Cloudflare Secrets — never hardcoded in source.

---

## API, Real-Time & Edge Documentation
- REST API Specification: [docs/openapi.json](docs/openapi.json)
- WebSocket Event Streams: [docs/asyncapi.yaml](docs/asyncapi.yaml)
- System Architecture: [docs/architecture.md](docs/architecture.md)
- HP1 BLE / SMS / Serial Protocol: [docs/protocol.md](docs/protocol.md)

---

## How to Run Each Module

### 1. Backend & Tourist PWA (Local Stack)
```bash
git clone https://github.com/dinesh-021/heritage-pulse.git
cd heritage-pulse
npm run install:all
npm test
npm run dev
```
- Backend API runs on `http://localhost:4000`
- Tourist PWA runs on `http://localhost:5173`
- Optional simulated ESP32 hardware telemetry stream:
```bash
npm run sim:hardware
```

### 2. Operations Control Centre (`admin_web/`)
```bash
cd admin_web
npm install
npm run dev
```
Runs Vite dev server on port `5175` (`npm run build` outputs production bundle to `admin_web/dist`).

### 3. Cloudflare Workers + D1 Edge API (`cloudflare_worker/`)
Configured in `cloudflare_worker/wrangler.jsonc` (`heritagepulse-api`, D1 `heritagepulse-db`, Durable Object `LiveHub`):
```bash
cd cloudflare_worker
npx wrangler deploy
```

### 4. Python AI Service (`ai_service/`)
```bash
pip install -r ai_models/requirements.txt
uvicorn ai_service.main:app --host 0.0.0.0 --port 8000
```

### 5. Flutter Android App & APKs (`mobile_flutter/`)
```powershell
cd mobile_flutter
flutter pub get
flutter analyze --no-fatal-infos
flutter build apk --debug
flutter build apk --release --no-tree-shake-icons
```
Or run the automated helper script:
```powershell
.\scripts\build_flutter_apk.ps1
```

---

## Team Members
| Name | Roll Number | Role |
| --- | --- | --- |
| **HARSHITH M S** | `7376251EC177` | ECE Hardware Lead — ESP32 Zone Nodes, `VL53L1X` ToF & Environmental Sensors |
| **ANNESHYA A** | `7376251EC109` | ECE Hardware — Dead-Zone BLE Beacon Mesh & Physical SOS Pillar Circuit |
| **APOORVA N** | `7376251EC110` | ECE Hardware — Acoustic/Vibration Sensing, Power & Non-Invasive Mounting |
| **SIVA GANAPATHY G** | `7376252AD337` | AI&DS — Heritage Stress Budget Engine, What-If Flow Simulator & Dispersal Routing |
| **PUGAZHENTHI K** | `7376252AD284` | AI&DS — OpenCV Temporal Crowd-Eraser, Damage Triage & Myth-vs-Fact Verifier |
| **DINESH A** | `7376252AD159` | AI&DS — Offline-First Mobile App, Operations Control Centre & Full-Stack Edge Integration |
