# HeritagePulse — Pure-Software Smart Heritage Conservation & Crowd Intelligence Platform

**Domain:** Tourism & Heritage Economy (`THE_MP_02`) — *100% Pure-Software Digital Tourism, Offline Maps & Wi-Fi Router Emergency SOS System*

## Problem Statement
During festivals and peak holiday weekends, heritage monuments suffer dangerous bottlenecks inside narrow stone corridors, scenic photo staircases, and covered sanctums even when main-gate ticket counts are capped. Inside thick stone walls and rural heritage zones, mobile cellular internet frequently drops out—causing cloud-only maps, multilingual QR guides, and SOS alerts to fail when tourists need help most. Meanwhile, unverified touts spread historical folklore as fact and overcharge visitors away from authentic local artisans.

## Solution Overview (100% Pure Software — Zero Custom IoT Hardware Required)
**HeritagePulse** solves conservation monitoring, tourist navigation, and offline safety using **only standard software + existing everyday mobile phones, laptops, and an ordinary local Wi-Fi router**:

- **Offline SOS via Any Standard Wi-Fi Router (No Internet Required):**
  Even when internet is unavailable inside a heritage campus, the phone app connects directly to the site's **Local Wi-Fi Router HeritagePulse Gateway** (`http://<router-lan-ip>:4000`) over LAN Wi-Fi/WebSockets to reach the Admin Portal immediately—and falls back automatically to on-device SQLite queuing + SMS (`HP1|SOS|...`) + `112` emergency call if out of router range.
- **Software Micro-Zone Stress Budget & Recovery Locks:**
  Computes a `0–100%` zone stress budget from QR ticket check-ins, Wi-Fi router presence, time-of-day weather APIs, and occupancy models—automatically flagging `≥ 75%` warnings and `≥ 85%` cooling/recovery locks with quiet alternative paths.
- **Offline Downloadable Maps & Discovery:**
  Download chosen cities or monument regions (`SQLite v5` cached raster tiles `z12–z16` + nearby Visiting Places, Hotels, Shops, and Dining + travel times) for full pan/zoom map usage without internet.
- **Real-Location SOS & Full Delete Control (User & Admin):**
  Sends SOS with real live GPS coordinates and resolved area/city name, streaming live over WebSockets with owner & admin delete permissions (`DELETE /api/sos/:id`).
- **Geo-Camera Place Analyzer & Universal Heritage AI:**
  Question-focused AI travel assistant + camera scene analysis powered by Cloudflare Workers AI (`env.AI`) with multilingual support (`14+` Indian & international languages via QR scanner & Admin CMS).
- **Photo Damage Triage & Temporal Crowd-Eraser:**
  Visitor photo reports sync cleanly to the Admin Triage Console (with user/admin delete support), while OpenCV/Canvas temporal median filtering removes moving crowds from burst photos and NetworkX models festival surge bottlenecks.
- **HMAC-SHA256 Artisan Verification & Myth-vs-Fact Engine:**
  Verifies genuine local GI craft QR codes cryptographically and displays official price bands.

## Live Cloud & Local Endpoints
- **Cloudflare Workers Edge API + D1 + WebSockets:** `https://heritagepulse-api.heritagepulse-ad08.workers.dev`
- **Public PC Admin Control Centre:** `https://heritagepulse-admin.heritagepulse-ad08.workers.dev`
- **Local Wi-Fi Router / LAN Backend Gateway (`backend/`):** `http://localhost:4000` (binds `0.0.0.0:4000` so phones on the same Wi-Fi router reach `http://<pc-or-router-ip>:4000` offline without internet)

## Technologies Used
- **Mobile App (`mobile_flutter/`):** Flutter & Dart, Material 3 Minimal Classic Light UI, `flutter_map`, SQLite (`sqflite`) offline map tiles & outboxes, `mobile_scanner` QR, `geolocator`, `image_picker`, WebSockets, `http` LAN Wi-Fi Router Relay
- **Web Admin Control Centre (`admin_web/`):** React 19, TypeScript, Vite, Tailwind CSS, MapLibre GL (OpenStreetMap tiles), Recharts, TanStack Query, jsPDF
- **Cloud Edge & Local Server (`cloudflare_worker/`, `backend/`):** Cloudflare Workers, D1 Distributed SQLite, Durable Objects WebSockets (`LiveHub`), Workers AI (`env.AI`), Node.js + Express, built-in `node:sqlite`, `HMAC-SHA256`, `scrypt` + JWT RBAC
- **AI & Vision Service (`ai_service/`, `ai_models/`):** Python FastAPI, OpenCV (`opencv-python-headless`) temporal median filter, NetworkX crowd flow simulator, Scikit-Learn

## Team Members
| Name | Roll Number | Role |
| --- | --- | --- |
| HARSHITH M S | 7376251EC177 | System Architecture, Zone Stress Budget & Virtual Channel Design |
| ANNESHYA A | 7376251EC109 | Offline Wi-Fi Router Relay, SMS Gateway Protocol & Safety Operations |
| APOORVA N | 7376251EC110 | Telemetry Modeling, Acoustics/Climate Analytics & Verification QA |
| SIVA GANAPATHY G | 7376252AD337 | AI Heritage Stress Engine, NetworkX What-If Flow Simulator & Dispersal Routing |
| PUGAZHENTHI K | 7376252AD284 | OpenCV Temporal Crowd-Eraser, Photo Damage Triage & Myth-vs-Fact Verifier |
| DINESH A | 7376252AD159 | Flutter Android App, Admin Control Centre, Cloudflare Edge/D1 & Offline Maps |

## How to Run Locally (Zero Special Hardware Needed)
1. **Install dependencies:**
   ```bash
   npm run install:all
   ```
2. **Run automated backend & security test suite:**
   ```bash
   npm test
   ```
3. **Start the Local Wi-Fi Router / PC Server (`:4000`) and Web Admin Portal (`:5175`):**
   ```powershell
   # Terminal 1 — Local / Offline Wi-Fi Router Backend
   cd backend; npm start

   # Terminal 2 — PC Admin Control Centre Web UI
   cd admin_web; npm run dev
   ```
4. **Build Flutter Android APK (pointing to Cloud Edge or LAN Wi-Fi Router):**
   ```powershell
   cd mobile_flutter
   flutter build apk --debug --no-tree-shake-icons --dart-define=HP_API_URL=https://heritagepulse-api.heritagepulse-ad08.workers.dev
   ```
