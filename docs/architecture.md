# System Architecture — HeritagePulse (100% Pure Software + Offline Wi-Fi Router)

HeritagePulse runs completely on standard smartphones, laptops/servers, Cloudflare Edge infrastructure, and any ordinary local **Wi-Fi router** (for zero-internet offline LAN relay)—requiring **zero custom ESP32 boards, zero Bluetooth beacons, and zero physical wiring**.

## End-to-End Software Architecture

1. **Client Layer**
   - **Flutter Android App (`mobile_flutter/`):** Visitor Dashboard, Live + Offline SQLite Google/OSM Maps, Geo-Camera Place AI, Multilingual QR Scanner (`14+` languages), Real-Location Emergency SOS, Photo Damage Reporting, and embedded Authority Ops screens.
   - **Web Admin Control Centre (`admin_web/`):** React 19 + Tailwind + MapLibre GL console (`https://heritagepulse-admin.heritagepulse-ad08.workers.dev`) supporting live SOS resolution & deletion, Damage photo triage & deletion, Evacuation routing, QR CMS, and Analytics CSV/PDF export.
   - **Tourist Web PWA (`frontend/`):** Browser offline PWA with IndexedDB caching and Crowd-Eraser tools.

2. **3-Tier Offline Resilience & Wi-Fi Router SOS Delivery**
   - **Tier 1 (Internet Available):** Mobile app talks to Cloudflare Workers Edge API (`https://heritagepulse-api.heritagepulse-ad08.workers.dev`) + WebSocket `LiveHub`.
   - **Tier 2 (Offline — Connected to Local Wi-Fi Router Only):** When internet fails inside a monument or low-network site, the app automatically relays SOS & photo reports over **local Wi-Fi LAN** (`http://<router-gateway>:4000`) directly to the local PC/site Node.js Express server (`0.0.0.0:4000`) on the same Wi-Fi router.
   - **Tier 3 (Completely Standalone / No Router):** Saves pending SOS, damage reports, tickets, and offline map tiles in **on-device SQLite (`OfflineDatabase` v5)**, launches **SMS (`HP1|SOS|...`) / `112` dialer**, and auto-syncs once Wi-Fi router LAN or internet returns.

3. **Intelligence, AI & Storage Layer**
   - **Cloudflare Workers AI (`env.AI`):** Context-aware storytelling, Geo-Camera identification, real-location itinerary planning, and multilingual Guide AI.
   - **Python FastAPI AI Service (`ai_service/`, `ai_models/`):** OpenCV temporal median crowd removal and NetworkX What-If surge simulation.
   - **Databases:** Cloudflare D1 (`heritagepulse-db`) in cloud and built-in Node SQLite (`backend/data/`) on local Wi-Fi router LAN hosts.
