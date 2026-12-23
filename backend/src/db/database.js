/**
 * HeritagePulse SQLite Persistence & Migration Layer (node:sqlite)
 * Keeps full compatibility with Store.state while backing users, RBAC tokens,
 * monuments, micro-zones, tickets, passport stamps, alerts, analytics & audit logs in SQLite.
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { hashPassword, signTicketQr } from "../auth/authService.js";
import { createSeedState, createSeedNodes } from "../store.js";
import { SEED_HERITAGE_QR_RECORDS, SEED_HERITAGE_TRANSLATIONS } from "../engines/heritageLocalization.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_FILE = path.join(__dirname, "schema.sql");
const DEFAULT_SQLITE_FILE = path.resolve(__dirname, "../../data/heritagepulse.sqlite");

export function isDemoModeEnabled() {
  if (process.env.ENABLE_DEMO_MODE === "false") return false;
  if (process.env.NODE_ENV === "production" && process.env.ENABLE_DEMO_MODE !== "true") {
    return false;
  }
  return true;
}

export function getProvisionedAccounts() {
  return [
    { id: "admin1", name: "Admin Officer 1", email: "admin1@heritagepulse.app", phone: "+919840000101", password: process.env.ADMIN1_PASSWORD || "Admin@101", role: "admin", preferredLanguage: "en" },
    { id: "admin2", name: "Admin Officer 2", email: "admin2@heritagepulse.app", phone: "+919840000102", password: process.env.ADMIN2_PASSWORD || "Admin@202", role: "admin", preferredLanguage: "en" },
    { id: "user1", name: "Dinesh", email: "user1@heritagepulse.app", phone: "+919840000201", password: process.env.USER1_PASSWORD || "User@101", role: "visitor", preferredLanguage: "en" },
    { id: "user2", name: "Kavya", email: "user2@heritagepulse.app", phone: "+919840000202", password: process.env.USER2_PASSWORD || "User@202", role: "visitor", preferredLanguage: "en" },
    { id: "user3", name: "Arun", email: "user3@heritagepulse.app", phone: "+919840000203", password: process.env.USER3_PASSWORD || "User@303", role: "visitor", preferredLanguage: "ta" },
    { id: "user4", name: "Priya", email: "user4@heritagepulse.app", phone: "+919840000204", password: process.env.USER4_PASSWORD || "User@404", role: "visitor", preferredLanguage: "en" },
    { id: "user5", name: "Vikram", email: "user5@heritagepulse.app", phone: "+919840000205", password: process.env.USER5_PASSWORD || "User@505", role: "visitor", preferredLanguage: "en" },
  ];
}

export function getDemoProfiles() {
  if (!isDemoModeEnabled()) return [];
  const demoPass = process.env.DEMO_ACCOUNT_PASSWORD || "HeritageDemo@2026";
  return [
    {
      id: "usr-demo-visitor",
      name: "Ananya Ramanathan (Demo Visitor)",
      email: "visitor@heritagepulse.demo",
      phone: "+919840011001",
      password: process.env.DEMO_VISITOR_PASSWORD || demoPass,
      role: "visitor",
      preferredLanguage: "en",
    },
    {
      id: "usr-demo-admin",
      name: "Dr. Karthik Sundaram (Demo Admin)",
      email: "admin@heritagepulse.demo",
      phone: "+919840011002",
      password: process.env.DEMO_ADMIN_PASSWORD || demoPass,
      role: "admin",
      preferredLanguage: "en",
    },
    {
      id: "usr-demo-security",
      name: "Inspector Meera Devi (Security)",
      email: "security@heritagepulse.demo",
      phone: "+919840011003",
      password: process.env.DEMO_SECURITY_PASSWORD || demoPass,
      role: "security_officer",
      preferredLanguage: "ta",
    },
    {
      id: "usr-demo-conservation",
      name: "Dr. Arjun Venkat (Conservation)",
      email: "conservation@heritagepulse.demo",
      phone: "+919840011004",
      password: process.env.DEMO_CONSERVATION_PASSWORD || demoPass,
      role: "conservation_officer",
      preferredLanguage: "en",
    },
    {
      id: "usr-demo-maintenance",
      name: "Suresh Babu (Maintenance)",
      email: "maintenance@heritagepulse.demo",
      phone: "+919840011005",
      password: process.env.DEMO_MAINTENANCE_PASSWORD || demoPass,
      role: "maintenance_officer",
      preferredLanguage: "ta",
    },
  ];
}

function buildSeedMonuments() {
  return [
    {
      id: "brihad-heritage-01",
      name: "Brihadisvara & Stepwell Complex",
      nameTa: "பிரகதீஸ்வரர் மற்றும் படிக்கிணறு வளாகம்",
      city: "Thanjavur",
      region: "Tamil Nadu",
      descriptionEn:
        "11th-century Chola granite temple complex integrated with passive thermal stepwells and acoustic corridors.",
      descriptionTa:
        "11-ஆம் நூற்றாண்டு சோழர் கால கருங்கல் கோயில் மற்றும் வெப்பக் கட்டுப்பாட்டுப் படிக்கிணறு வளாகம்.",
      historyEn:
        "Constructed under Rajaraja Chola I (c. 1010 CE), the main vimana rises over interlocking dry-stone granite courses engineered for axial solar alignment and seismic load dispersion.",
      historyTa:
        "முதலாம் இராஜராஜ சோழனால் கி.பி. 1010-இல் கட்டப்பட்ட இவ்வளாகம், சூரிய ஒளி அச்சு சீரமைப்பும் நிலநடுக்கத் தாங்கும் கற்கட்டுமானமும் கொண்டது.",
      architectureEn:
        "Corbelled Dravidian vimana, double-walled inner sanctum acoustic vault, natural mineral fresco corridor, and stepped rainwater cistern.",
      architectureTa:
        "இரட்டைச் சுவர் கருவறை ஒலி எதிரொலிப்பு, இயற்கை கனிம ஓவிய மண்டபம் மற்றும் மழைநீர் சேகரிப்புப் படிக்கிணறு.",
      accessibilityEn:
        "Step-free stone ramp at North Main Gate; wheelchair loan available; tactile Braille plaques along Nandi Courtyard.",
      weather: { tempC: 30.4, condition: "Clear", humidityPct: 58, windKmh: 11 },
      recommendedTimes: ["06:30 – 09:30 AM (Low Heat & Quiet)", "04:30 – 06:00 PM (Golden Solar Axis)"],
      festivals: [
        { name: "Chithirai Brahmotsavam", month: "April", expectedLoad: "High Surge" },
        { name: "Sathaya Vizha Heritage Week", month: "November", expectedLoad: "Festival Peak" },
      ],
      entryFeeInr: 40,
      lat: 10.7828,
      lng: 79.1318,
      imageKey: "brihadisvara",
      emergencyPhone: "+911800112202",
      offlinePackVersion: "2026.2-sql",
    },
    {
      id: "mahabalipuram-shore-02",
      name: "Shore Temple & Pallava Cutouts",
      nameTa: "மாமல்லபுரம் கடற்கரைக் கோயில்",
      city: "Mamallapuram",
      region: "Tamil Nadu",
      descriptionEn:
        "8th-century coastal granite shrines facing the Bay of Bengal, protected against salt-spray erosion and monsoon surges.",
      descriptionTa:
        "வங்காள விரிகுடாக் கடற்கரையை நோக்கி நிற்கும் 8-ஆம் நூற்றாண்டு பல்லவர் கருங்கல் கோயில்.",
      historyEn:
        "Commissioned by Narasimhavarman II (Rajasimha, c. 700–728 CE), it is one of South India's earliest structural stone temples, shielded by ancient rock breakwaters.",
      historyTa:
        "இராஜசிம்ம பல்லவனால் கி.பி. 700-728 வாக்கில் கட்டப்பட்ட பழமையான கட்டுமானக் கருங்கல் கோயில்.",
      architectureEn:
        "Twin pyramidal vimanas carved from coastal charnockite granite with lime-plaster protective coats and casuarina windbreaks.",
      architectureTa:
        "கடற்கரைக் கருங்கல் இரட்டை விமானங்கள் மற்றும் உப்புக்காற்று தடுப்பு அமைப்புகள்.",
      accessibilityEn:
        "Paved boardwalk from West Ticket Plaza to main viewing deck; shaded rest pavilions every 80m.",
      weather: { tempC: 31.0, condition: "Coastal Breeze", humidityPct: 71, windKmh: 18 },
      recommendedTimes: ["06:00 – 08:30 AM (Sunrise Axis)", "05:00 – 06:30 PM (Cool Breeze)"],
      festivals: [{ name: "Mamallapuram Dance Festival", month: "Jan–Feb", expectedLoad: "Moderate" }],
      entryFeeInr: 40,
      lat: 12.6165,
      lng: 80.1993,
      imageKey: "shore_temple",
      emergencyPhone: "+911800112202",
      offlinePackVersion: "2026.2-sql",
    },
    {
      id: "hampi-chariot-03",
      name: "Vittala Stone Chariot Precinct",
      nameTa: "ஹம்பி விட்டலர் கல் தேர் வளாகம்",
      city: "Hampi",
      region: "Karnataka",
      descriptionEn:
        "16th-century Vijayanagara granite courtyard renowned for acoustic musical colonnades and carved stone chariot.",
      descriptionTa:
        "இசைத்தூண்களும் கருங்கல் தேரும் கொண்ட 16-ஆம் நூற்றாண்டு விஜயநகரப் பேரரசு வளாகம்.",
      historyEn:
        "Expanded under Krishnadevaraya (c. 1513 CE), the Ranga Mandapa contains 56 sculpted granite columns engineered to resonate distinct harmonic pitches.",
      historyTa:
        "கிருஷ்ணதேவராயர் காலத்தில் கி.பி. 1513-இல் விரிவுபடுத்தப்பட்ட 56 இசைத் தூண்கள் கொண்ட மண்டபம்.",
      architectureEn:
        "Monolithic-base Garuda shrine chariot, cantilevered stone beams, and granite colonnades tuned by differential column thickness.",
      architectureTa:
        "ஒரே கருங்கல் சக்கரத் தேர் மற்றும் ஒலி அதிர்வு கொண்ட தூண் வரிசைகள்.",
      accessibilityEn:
        "Battery shuttle operates from Kamalapura gate; flat stone apron surrounds main chariot plaza.",
      weather: { tempC: 33.2, condition: "Sunny & Dry", humidityPct: 38, windKmh: 9 },
      recommendedTimes: ["07:00 – 10:00 AM", "04:00 – 06:00 PM"],
      festivals: [{ name: "Hampi Utsav", month: "November", expectedLoad: "High Surge" }],
      entryFeeInr: 40,
      lat: 15.3422,
      lng: 76.4748,
      imageKey: "hampi_chariot",
      emergencyPhone: "+911800112202",
      offlinePackVersion: "2026.2-sql",
    },
  ];
}

export class SqlStore {
  constructor(dbPath = DEFAULT_SQLITE_FILE, persist = true) {
    this.dbPath = persist ? dbPath : ":memory:";
    this.persist = persist;
    if (persist) {
      fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(this.dbPath);
    this.db.exec("PRAGMA foreign_keys = ON;");
    this._migrate();
    this._seedIfEmpty();
    this.state = this._loadLegacyStateSnapshot();
  }

  _migrate() {
    const schemaSql = fs.readFileSync(SCHEMA_FILE, "utf8");
    this.db.exec(schemaSql);
    const hasMig1 = this.db.prepare("SELECT version FROM schema_migrations WHERE version = 1").get();
    if (!hasMig1) {
      this.db
        .prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)")
        .run(1, new Date().toISOString());
    }
    const hasMig2 = this.db.prepare("SELECT version FROM schema_migrations WHERE version = 2").get();
    if (!hasMig2) {
      // Recreate otp_challenges safely to support 'admin_stepup' purpose
      this.db.exec(`
        DROP TABLE IF EXISTS otp_challenges;
        CREATE TABLE otp_challenges (
          id TEXT PRIMARY KEY,
          identifier TEXT NOT NULL,
          purpose TEXT NOT NULL CHECK (purpose IN ('verify', 'reset', 'admin_stepup')),
          code_hash TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          consumed INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        );
      `);
      this.db
        .prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)")
        .run(2, new Date().toISOString());
    }
    const hasMig3 = this.db.prepare("SELECT version FROM schema_migrations WHERE version = 3").get();
    if (!hasMig3) {
      const cols = this.db.prepare("PRAGMA table_info(users)").all().map((c) => c.name);
      if (!cols.includes("google_sub")) {
        this.db.exec("ALTER TABLE users ADD COLUMN google_sub TEXT");
      }
      if (!cols.includes("auth_provider")) {
        this.db.exec("ALTER TABLE users ADD COLUMN auth_provider TEXT NOT NULL DEFAULT 'password'");
      }
      if (!cols.includes("avatar_url")) {
        this.db.exec("ALTER TABLE users ADD COLUMN avatar_url TEXT");
      }
      this.db
        .prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)")
        .run(3, new Date().toISOString());
    }
    const hasMig4 = this.db.prepare("SELECT version FROM schema_migrations WHERE version = 4").get();
    if (!hasMig4) {
      const cols = this.db.prepare("PRAGMA table_info(users)").all().map((c) => c.name);
      if (!cols.includes("emergency_contact")) {
        this.db.exec("ALTER TABLE users ADD COLUMN emergency_contact TEXT");
      }
      if (!cols.includes("home_city")) {
        this.db.exec("ALTER TABLE users ADD COLUMN home_city TEXT");
      }
      if (!cols.includes("accessibility_needs")) {
        this.db.exec("ALTER TABLE users ADD COLUMN accessibility_needs TEXT NOT NULL DEFAULT 'none'");
      }
      this.db
        .prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)")
        .run(4, new Date().toISOString());
    }
    const hasMig5 = this.db.prepare("SELECT version FROM schema_migrations WHERE version = 5").get();
    if (!hasMig5) {
      const pureCaps = JSON.stringify([
        "wifi_router_relay",
        "qr_checkin",
        "ai_forecast",
        "weather_feed",
        "sos_relay",
      ]);
      this.db
        .prepare(
          "UPDATE hardware_nodes SET node_id = REPLACE(node_id, 'ESP32-NODE-', 'ROUTER-ZONE-'), protocol = 'hp-api/1.0', firmware_version = 'software-2.0', capabilities_json = ? WHERE node_id LIKE 'ESP32-NODE-%' OR protocol = 'hp-hw/1.0'"
        )
        .run(pureCaps);
      this.db.exec(
        "UPDATE zones SET node_id = REPLACE(node_id, 'ESP32-NODE-', 'ROUTER-ZONE-') WHERE node_id LIKE 'ESP32-NODE-%';"
      );
      this.db
        .prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)")
        .run(5, new Date().toISOString());
    }
    this._seedHeritageQrIfEmpty();
    this._ensureProvisionedAccounts();
  }

  _ensureProvisionedAccounts() {
    const cnt = this.db.prepare(
      "SELECT COUNT(*) AS cnt FROM users WHERE id IN ('admin1','admin2','user1','user2','user3','user4','user5')"
    ).get().cnt;
    if (cnt >= 7) return;
    const now = new Date().toISOString();
    const insertUser = this.db.prepare(
      "INSERT OR IGNORE INTO users (id, name, email, phone, password_hash, password_salt, role, preferred_language, otp_verified, privacy_public_passport, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?)"
    );
    for (const u of getProvisionedAccounts()) {
      const { salt, hash } = hashPassword(u.password);
      insertUser.run(u.id, u.name, u.email, u.phone, hash, salt, u.role, u.preferredLanguage, now);
    }
  }

  _seedHeritageQrIfEmpty() {
    const qrCnt = this.db.prepare("SELECT COUNT(*) AS cnt FROM heritage_qr_records").get().cnt;
    if (qrCnt > 0) return;
    const now = new Date().toISOString();
    const insRec = this.db.prepare(`
      INSERT OR IGNORE INTO heritage_qr_records (
        id, qr_code, site_id, category, city, region, era, lat, lng,
        image_urls_json, video_urls_json, audio_urls_json, related_ids_json,
        scan_count, active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of SEED_HERITAGE_QR_RECORDS) {
      insRec.run(
        r.id, r.qrCode, r.siteId, r.category, r.city, r.region, r.era, r.lat, r.lng,
        JSON.stringify(r.imageUrls || []), JSON.stringify(r.videoUrls || []),
        JSON.stringify(r.audioUrls || []), JSON.stringify(r.relatedIds || []),
        r.scanCount || 0, r.active ? 1 : 0, now, now
      );
    }
    const insTr = this.db.prepare(`
      INSERT OR IGNORE INTO heritage_translations (
        id, record_id, lang, title, subtitle, origin_history, timeline_json,
        architectural_significance, cultural_importance, interesting_facts_json,
        audio_script, preserved_terms_json, status, reviewer_id, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const t of SEED_HERITAGE_TRANSLATIONS) {
      insTr.run(
        t.id, t.recordId, t.lang, t.title, t.subtitle, t.originHistory,
        JSON.stringify(t.timeline || []), t.architecturalSignificance, t.culturalImportance,
        JSON.stringify(t.interestingFacts || []), t.audioScript,
        JSON.stringify(t.preservedTerms || []), t.status || "approved", "usr-demo-admin", now
      );
    }
  }

  _seedIfEmpty() {
    const monCount = this.db.prepare("SELECT COUNT(*) AS cnt FROM monuments").get().cnt;
    if (monCount > 0) return;

    const legacy = createSeedState();
    const nodes = createSeedNodes(legacy.zones);
    const now = new Date().toISOString();

    const insertMon = this.db.prepare(`
      INSERT INTO monuments (
        id, name, name_ta, city, region, description_en, description_ta,
        history_en, history_ta, architecture_en, architecture_ta, accessibility_en,
        weather_json, recommended_times_json, festivals_json, entry_fee_inr,
        lat, lng, image_key, emergency_phone, offline_pack_version
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const m of buildSeedMonuments()) {
      insertMon.run(
        m.id,
        m.name,
        m.nameTa,
        m.city,
        m.region,
        m.descriptionEn,
        m.descriptionTa,
        m.historyEn,
        m.historyTa,
        m.architectureEn,
        m.architectureTa,
        m.accessibilityEn,
        JSON.stringify(m.weather),
        JSON.stringify(m.recommendedTimes),
        JSON.stringify(m.festivals),
        m.entryFeeInr,
        m.lat,
        m.lng,
        m.imageKey,
        m.emergencyPhone,
        m.offlinePackVersion
      );
    }

    const insertZone = this.db.prepare(`
      INSERT INTO zones (
        id, monument_id, name, name_ta, node_id, capacity, occupancy, fragility_factor,
        sheltered, exit_gate_id, exit_gate_name, exit_width_m, temp_c, humidity_pct,
        co2_ppm, noise_db, vibration_g, stress_score, warning_threshold, critical_threshold,
        recovery_locked, lock_until, ble_minor, coords_json, neighbors_json,
        ancient_science_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const tamilZoneNames = {
      "main-gopuram": "பிரதான கோபுர வாயில்",
      "nandi-courtyard": "நந்தி திறந்த வெளி முற்றம்",
      "inner-sanctum": "கருவறை உள் மண்டபம்",
      "fresco-hall": "சுவரோவிய மண்டபம்",
      "stepwell-pavilion": "படிக்கிணறு குளிர்விப்பு மண்டபம்",
    };

    for (const z of legacy.zones) {
      insertZone.run(
        z.id,
        "brihad-heritage-01",
        z.name,
        tamilZoneNames[z.id] || z.name,
        z.nodeId,
        z.capacity,
        z.occupancy,
        z.fragilityFactor,
        z.sheltered ? 1 : 0,
        z.exitGate?.id || null,
        z.exitGate?.name || null,
        z.exitGate?.widthMeters || null,
        z.temperatureC,
        z.humidityPct,
        z.co2Ppm,
        z.noiseDb,
        z.vibrationG,
        z.stressScore,
        75,
        85,
        z.recoveryLocked ? 1 : 0,
        z.lockUntil || null,
        z.bleMinor,
        JSON.stringify(z.coords),
        JSON.stringify(z.neighbors),
        JSON.stringify(z.ancientScience),
        z.updatedAt || now
      );
    }

    const insertSpot = this.db.prepare(
      "INSERT INTO photo_spots (id, monument_id, name, zone_id, slot_seconds, queue_json, active_token_json) VALUES (?, ?, ?, ?, ?, ?, ?)"
    );
    for (const sp of legacy.photoSpots) {
      insertSpot.run(
        sp.id,
        "brihad-heritage-01",
        sp.name,
        sp.zoneId,
        sp.slotSeconds,
        JSON.stringify(sp.queue || []),
        sp.activeToken ? JSON.stringify(sp.activeToken) : null
      );
    }

    const insertSos = this.db.prepare(
      "INSERT INTO sos_alerts (id, zone_id, source, visitor_name, user_id, message, status, assigned_exit, assigned_officer_id, delivery_confirmed, coords_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    for (const a of legacy.sosAlerts) {
      insertSos.run(
        a.id,
        a.zoneId,
        a.source,
        a.visitorName,
        null,
        a.message,
        a.status,
        a.assignedExit,
        null,
        1,
        null,
        a.createdAt || now
      );
    }

    const insertDmg = this.db.prepare(
      "INSERT INTO damage_reports (id, zone_id, category, severity, description, reporter_name, user_id, has_photo, photo_data_url, coords_json, report_count, status, assigned_officer_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    for (const d of legacy.damageReports) {
      insertDmg.run(
        d.id,
        d.zoneId,
        d.category,
        d.severity,
        d.description,
        d.reporterName,
        null,
        d.hasPhoto ? 1 : 0,
        null,
        null,
        d.reportCount || 1,
        d.status,
        null,
        d.createdAt || now
      );
    }

    const artisanProducts = {
      "ART-01": [
        { name: "Chola Nataraja Miniature (18cm)", priceInr: 2400, material: "Panchaloha Bronze" },
        { name: "Traditional Brass Temple Lamp", priceInr: 1450, material: "Bell Metal" },
      ],
      "ART-02": [
        { name: "Carved Lotus Medallion Relief", priceInr: 950, material: "Pattadakal Soapstone" },
        { name: "Miniature Stepwell Pillar Model", priceInr: 1600, material: "Hand-Chiseled Stone" },
      ],
    };
    const insertArtisan = this.db.prepare(
      "INSERT INTO artisans (id, name, craft, village, fair_price_min_inr, fair_price_max_inr, verified_since, story, products_json, flagged) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)"
    );
    for (const a of legacy.artisans) {
      insertArtisan.run(
        a.id,
        a.name,
        a.craft,
        a.village,
        a.fairPriceMinInr,
        a.fairPriceMaxInr,
        a.verifiedSince,
        a.story,
        JSON.stringify(artisanProducts[a.id] || [])
      );
    }

    const tamilFacts = {
      "FACT-01": "நிலத்தடி அறைகள் தங்கப் புதையல் அல்ல; மழைநீர் வடிகால் மற்றும் ஒலி எதிரொலிப்புக் குழாய்கள் என தொல்லியல் ஆய்வில் உறுதி செய்யப்பட்டுள்ளது.",
      "FACT-02": "அனைத்து நுழைவுச் சீட்டுகளும் அதிகாரப்பூர்வ HeritagePulse செயலியில் மட்டுமே வெளியிடப்படுகின்றன. ரொக்க VIP கட்டணம் எதுவும் இல்லை.",
      "FACT-03": "கருங்கல் அடர்த்தி வேறுபாடு இயற்கையான ஒலி அதிர்வை ஏற்படுத்துகிறது; கற்களை தட்டுவது நுண் விரிசல்களை உருவாக்கும் என்பதால் தடைசெய்யப்பட்டுள்ளது.",
    };
    const insertFact = this.db.prepare(
      "INSERT INTO verified_facts (id, keywords_json, claim_pattern, verdict, official_fact, official_fact_ta, source) VALUES (?, ?, ?, ?, ?, ?, ?)"
    );
    for (const f of legacy.verifiedFacts) {
      insertFact.run(
        f.id,
        JSON.stringify(f.keywords),
        f.claimPattern,
        f.verdict,
        f.officialFact,
        tamilFacts[f.id] || f.officialFact,
        f.source
      );
    }

    const insertNode = this.db.prepare(
      "INSERT INTO hardware_nodes (node_id, zone_id, zone_name, ble_minor, protocol, firmware_version, status, last_seen_at, packet_count, last_seq, dropped_seq_count, ip_address, calibration_status, capabilities_json, health_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    for (const n of nodes) {
      insertNode.run(
        n.nodeId,
        n.zoneId,
        n.zoneName,
        n.bleMinor,
        n.protocol,
        n.firmwareVersion,
        n.status,
        n.lastSeenAt,
        n.packetCount,
        n.lastSeq,
        n.droppedSeqCount,
        n.ipAddress,
        "calibrated",
        JSON.stringify(n.capabilities),
        JSON.stringify(n.health || {})
      );
    }

    // Seed baseline hourly telemetry history for analytics charts (marked simulated=1)
    const insertHist = this.db.prepare(
      "INSERT INTO telemetry_history (zone_id, occupancy, stress_score, temp_c, humidity_pct, co2_ppm, noise_db, vibration_g, simulated, recorded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)"
    );
    const baseNow = Date.now();
    for (let h = 6; h >= 1; h--) {
      const ts = new Date(baseNow - h * 3600_000).toISOString();
      for (const z of legacy.zones) {
        const factor = 0.65 + (6 - h) * 0.06;
        insertHist.run(
          z.id,
          Math.max(4, Math.round(z.occupancy * factor)),
          Math.min(95, Math.round(z.stressScore * factor)),
          z.temperatureC,
          z.humidityPct,
          z.co2Ppm,
          z.noiseDb,
          z.vibrationG,
          ts
        );
      }
    }

    // Seed Demo Accounts only when Demo Mode is enabled
    const demoUsers = getDemoProfiles();
    const insertUser = this.db.prepare(
      "INSERT INTO users (id, name, email, phone, password_hash, password_salt, role, preferred_language, otp_verified, privacy_public_passport, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?)"
    );
    for (const u of demoUsers) {
      const { salt, hash } = hashPassword(u.password);
      insertUser.run(u.id, u.name, u.email, u.phone, hash, salt, u.role, u.preferredLanguage, now);
    }

    if (demoUsers.length > 0) {
      const tktId = "TKT-2026-001";
      const qr = signTicketQr(tktId, "usr-demo-visitor", "brihad-heritage-01");
      this.db
        .prepare(
          "INSERT INTO tickets (id, user_id, monument_id, visit_date, time_slot, visitor_count, status, qr_token, checked_in_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .run(tktId, "usr-demo-visitor", "brihad-heritage-01", now.slice(0, 10), "07:00 - 09:00", 2, "checked_in", qr, now, now);

      this.db
        .prepare(
          "INSERT INTO passport_stamps (id, user_id, monument_id, ticket_id, badge_title, earned_at) VALUES (?, ?, ?, ?, ?, ?)"
        )
        .run("PASS-001", "usr-demo-visitor", "brihad-heritage-01", tktId, "Chola Engineering Explorer", now);
    }
  }

  _loadLegacyStateSnapshot() {
    const primaryMon = this.db.prepare("SELECT * FROM monuments WHERE id = 'brihad-heritage-01'").get();
    const zonesRows = this.db.prepare("SELECT * FROM zones ORDER BY ble_minor ASC").all();
    const spotRows = this.db.prepare("SELECT * FROM photo_spots").all();
    const sosRows = this.db.prepare("SELECT * FROM sos_alerts ORDER BY created_at DESC").all();
    const dmgRows = this.db.prepare("SELECT * FROM damage_reports ORDER BY created_at DESC").all();
    const artRows = this.db.prepare("SELECT * FROM artisans").all();
    const factRows = this.db.prepare("SELECT * FROM verified_facts").all();
    const nodeRows = this.db.prepare("SELECT * FROM hardware_nodes ORDER BY ble_minor ASC").all();

    return {
      site: {
        id: primaryMon?.id || "brihad-heritage-01",
        name: primaryMon?.name || "Brihad Heritage & Stepwell Complex",
        city: primaryMon?.city || "Thanjavur",
        emergencyPhone: primaryMon?.emergency_phone || "+911800112202",
        offlinePackVersion: primaryMon?.offline_pack_version || "2026.2-sql",
      },
      zones: zonesRows.map((r) => ({
        id: r.id,
        monumentId: r.monument_id,
        name: r.name,
        nameTa: r.name_ta,
        nodeId: r.node_id,
        capacity: r.capacity,
        occupancy: r.occupancy,
        fragilityFactor: r.fragility_factor,
        sheltered: Boolean(r.sheltered),
        exitGate: r.exit_gate_id ? { id: r.exit_gate_id, name: r.exit_gate_name, widthMeters: r.exit_width_m } : null,
        temperatureC: r.temp_c,
        humidityPct: r.humidity_pct,
        co2Ppm: r.co2_ppm,
        noiseDb: r.noise_db,
        vibrationG: r.vibration_g,
        stressScore: r.stress_score,
        warningThreshold: r.warning_threshold,
        criticalThreshold: r.critical_threshold,
        recoveryLocked: Boolean(r.recovery_locked),
        lockUntil: r.lock_until,
        bleMinor: r.ble_minor,
        coords: JSON.parse(r.coords_json),
        neighbors: JSON.parse(r.neighbors_json),
        ancientScience: JSON.parse(r.ancient_science_json),
        updatedAt: r.updated_at,
      })),
      photoSpots: spotRows.map((r) => ({
        id: r.id,
        name: r.name,
        zoneId: r.zone_id,
        slotSeconds: r.slot_seconds,
        queue: JSON.parse(r.queue_json),
        activeToken: r.active_token_json ? JSON.parse(r.active_token_json) : null,
      })),
      sosAlerts: sosRows.map((r) => ({
        id: r.id,
        zoneId: r.zone_id,
        source: r.source,
        visitorName: r.visitor_name,
        userId: r.user_id,
        message: r.message,
        status: r.status,
        assignedExit: r.assigned_exit,
        assignedOfficerId: r.assigned_officer_id,
        deliveryConfirmed: Boolean(r.delivery_confirmed),
        coords: r.coords_json ? JSON.parse(r.coords_json) : null,
        createdAt: r.created_at,
        resolvedAt: r.resolved_at,
      })),
      damageReports: dmgRows.map((r) => ({
        id: r.id,
        zoneId: r.zone_id,
        category: r.category,
        severity: r.severity,
        description: r.description,
        reporterName: r.reporter_name,
        userId: r.user_id,
        hasPhoto: Boolean(r.has_photo),
        photoDataUrl: r.photo_data_url || undefined,
        coords: r.coords_json ? JSON.parse(r.coords_json) : undefined,
        reportCount: r.report_count,
        status: r.status,
        assignedOfficerId: r.assigned_officer_id,
        createdAt: r.created_at,
      })),
      artisans: artRows.map((r) => ({
        id: r.id,
        name: r.name,
        craft: r.craft,
        village: r.village,
        fairPriceMinInr: r.fair_price_min_inr,
        fairPriceMaxInr: r.fair_price_max_inr,
        verifiedSince: r.verified_since,
        story: r.story,
        products: JSON.parse(r.products_json || "[]"),
        flagged: Boolean(r.flagged),
        flaggedReason: r.flagged_reason || null,
      })),
      verifiedFacts: factRows.map((r) => ({
        id: r.id,
        keywords: JSON.parse(r.keywords_json),
        claimPattern: r.claim_pattern,
        verdict: r.verdict,
        officialFact: r.official_fact,
        officialFactTa: r.official_fact_ta,
        source: r.source,
      })),
      nodes: nodeRows.map((r) => ({
        nodeId: r.node_id,
        zoneId: r.zone_id,
        zoneName: r.zone_name,
        bleMinor: r.ble_minor,
        protocol: r.protocol,
        firmwareVersion: r.firmware_version,
        status: r.status,
        lastSeenAt: r.last_seen_at,
        packetCount: r.packet_count,
        lastSeq: r.last_seq,
        droppedSeqCount: r.dropped_seq_count,
        ipAddress: r.ip_address,
        calibrationStatus: r.calibration_status,
        capabilities: JSON.parse(r.capabilities_json),
        health: JSON.parse(r.health_json),
      })),
    };
  }

  save() {
    const s = this.state;
    const updZone = this.db.prepare(`
      UPDATE zones SET
        occupancy = ?, temp_c = ?, humidity_pct = ?, co2_ppm = ?, noise_db = ?, vibration_g = ?,
        stress_score = ?, warning_threshold = ?, critical_threshold = ?, recovery_locked = ?,
        lock_until = ?, updated_at = ?
      WHERE id = ?
    `);
    for (const z of s.zones) {
      updZone.run(
        z.occupancy,
        z.temperatureC,
        z.humidityPct,
        z.co2Ppm,
        z.noiseDb,
        z.vibrationG,
        z.stressScore,
        z.warningThreshold ?? 75,
        z.criticalThreshold ?? 85,
        z.recoveryLocked ? 1 : 0,
        z.lockUntil || null,
        z.updatedAt || new Date().toISOString(),
        z.id
      );
    }

    const updSpot = this.db.prepare("UPDATE photo_spots SET queue_json = ?, active_token_json = ? WHERE id = ?");
    for (const sp of s.photoSpots) {
      updSpot.run(
        JSON.stringify(sp.queue || []),
        sp.activeToken ? JSON.stringify(sp.activeToken) : null,
        sp.id
      );
    }

    const upsertSos = this.db.prepare(`
      INSERT INTO sos_alerts (id, zone_id, source, visitor_name, user_id, message, status, assigned_exit, assigned_officer_id, delivery_confirmed, coords_json, created_at, resolved_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        status = excluded.status,
        assigned_officer_id = excluded.assigned_officer_id,
        resolved_at = excluded.resolved_at
    `);
    for (const a of s.sosAlerts) {
      upsertSos.run(
        a.id,
        a.zoneId,
        a.source,
        a.visitorName,
        a.userId || null,
        a.message,
        a.status,
        a.assignedExit,
        a.assignedOfficerId || null,
        a.deliveryConfirmed === false ? 0 : 1,
        a.coords ? JSON.stringify(a.coords) : null,
        a.createdAt,
        a.resolvedAt || null
      );
    }

    const upsertDmg = this.db.prepare(`
      INSERT INTO damage_reports (id, zone_id, category, severity, description, reporter_name, user_id, has_photo, photo_data_url, coords_json, report_count, status, assigned_officer_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        severity = excluded.severity,
        report_count = excluded.report_count,
        status = excluded.status,
        assigned_officer_id = excluded.assigned_officer_id
    `);
    for (const d of s.damageReports) {
      upsertDmg.run(
        d.id,
        d.zoneId,
        d.category,
        d.severity,
        d.description,
        d.reporterName,
        d.userId || null,
        d.hasPhoto ? 1 : 0,
        d.photoDataUrl || null,
        d.coords ? JSON.stringify(d.coords) : null,
        d.reportCount || 1,
        d.status,
        d.assignedOfficerId || null,
        d.createdAt
      );
    }

    const upsertNode = this.db.prepare(`
      INSERT INTO hardware_nodes (node_id, zone_id, zone_name, ble_minor, protocol, firmware_version, status, last_seen_at, packet_count, last_seq, dropped_seq_count, ip_address, calibration_status, capabilities_json, health_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(node_id) DO UPDATE SET
        zone_id = excluded.zone_id,
        zone_name = excluded.zone_name,
        ble_minor = excluded.ble_minor,
        firmware_version = excluded.firmware_version,
        status = excluded.status,
        last_seen_at = excluded.last_seen_at,
        packet_count = excluded.packet_count,
        last_seq = excluded.last_seq,
        dropped_seq_count = excluded.dropped_seq_count,
        ip_address = excluded.ip_address,
        calibration_status = excluded.calibration_status,
        capabilities_json = excluded.capabilities_json,
        health_json = excluded.health_json
    `);
    for (const n of s.nodes || []) {
      upsertNode.run(
        n.nodeId,
        n.zoneId,
        n.zoneName,
        n.bleMinor ?? 1,
        n.protocol || "hp-hw/1.0",
        n.firmwareVersion || "1.2.0",
        n.status || "offline",
        n.lastSeenAt || null,
        n.packetCount || 0,
        n.lastSeq ?? null,
        n.droppedSeqCount || 0,
        n.ipAddress || null,
        n.calibrationStatus || "calibrated",
        JSON.stringify(n.capabilities || []),
        JSON.stringify(n.health || {})
      );
    }
  }

  recordTelemetryHistory(zone, simulated = false) {
    this.db
      .prepare(
        "INSERT INTO telemetry_history (zone_id, occupancy, stress_score, temp_c, humidity_pct, co2_ppm, noise_db, vibration_g, simulated, recorded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      )
      .run(
        zone.id,
        zone.occupancy,
        zone.stressScore,
        zone.temperatureC,
        zone.humidityPct,
        zone.co2Ppm,
        zone.noiseDb,
        zone.vibrationG,
        simulated ? 1 : 0,
        new Date().toISOString()
      );
  }

  writeAuditLog({ actorUserId = null, actorRole = "system", action, targetType = null, targetId = null, details = {} }) {
    this.db
      .prepare(
        "INSERT INTO audit_logs (id, actor_user_id, actor_role, action, target_type, target_id, details_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
      )
      .run(
        `AUD-${crypto.randomUUID().slice(0, 8)}`,
        actorUserId,
        actorRole,
        action,
        targetType,
        targetId,
        JSON.stringify(details),
        new Date().toISOString()
      );
  }

  reset() {
    this.db.exec("DELETE FROM zones; DELETE FROM monuments; DELETE FROM photo_spots; DELETE FROM sos_alerts; DELETE FROM damage_reports; DELETE FROM artisans; DELETE FROM verified_facts; DELETE FROM hardware_nodes; DELETE FROM telemetry_history; DELETE FROM tickets; DELETE FROM passport_stamps;");
    this._seedIfEmpty();
    this.state = this._loadLegacyStateSnapshot();
    return this.state;
  }
}
