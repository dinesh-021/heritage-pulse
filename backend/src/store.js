import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, "../data");
const DEFAULT_DB_FILE = path.join(DATA_DIR, "runtime-db.json");

export function createSeedNodes(zones = []) {
  return zones.map((z) => ({
    nodeId: z.nodeId,
    zoneId: z.id,
    zoneName: z.name,
    bleMinor: z.bleMinor,
    protocol: "hp-api/1.0",
    firmwareVersion: "software-2.0",
    status: "offline",
    lastSeenAt: null,
    packetCount: 0,
    lastSeq: null,
    droppedSeqCount: 0,
    ipAddress: null,
    capabilities: [
      "wifi_router_relay",
      "qr_checkin",
      "ai_forecast",
      "weather_feed",
      "sos_relay",
    ],
    health: { mode: "pure_software" },
  }));
}

export function createSeedState() {
  const now = new Date().toISOString();
  const state = {
    site: {
      id: "brihad-heritage-01",
      name: "Brihad Heritage & Stepwell Complex",
      city: "Thanjavur-Hampi Pilot Model",
      emergencyPhone: "+911800112202",
      offlinePackVersion: "2026.1-b1",
    },
    zones: [
      {
        id: "main-gopuram",
        name: "Main Gopuram Gate",
        nodeId: "ROUTER-ZONE-01",
        capacity: 90,
        occupancy: 44,
        fragilityFactor: 1.0,
        sheltered: false,
        exitGate: { id: "EXIT-NORTH", name: "North Main Gate", widthMeters: 6.5 },
        temperatureC: 31.2,
        humidityPct: 52,
        co2Ppm: 580,
        noiseDb: 68,
        vibrationG: 0.04,
        stressScore: 46,
        recoveryLocked: false,
        lockUntil: null,
        coords: { x: 18, y: 50, lat: 10.7828, lng: 79.1318 },
        bleMinor: 1,
        neighbors: ["nandi-courtyard"],
        ancientScience: {
          title: "Acoustic Gateway Resonance & Axial Alignment",
          solarAngleDeg: 23.4,
          solarNote: "At 09:30–10:30 AM, sunlight aligns along the east-west axis onto the threshold lintel.",
          hydrologyNote: "Outer stone plinth channels monsoon runoff away from the foundation trench into recharge pits.",
          historySummary: "11th-century granite gateway tower engineered with interlocking corbelled masonry.",
        },
        updatedAt: now,
      },
      {
        id: "nandi-courtyard",
        name: "Nandi Open Courtyard",
        nodeId: "ROUTER-ZONE-02",
        capacity: 140,
        occupancy: 76,
        fragilityFactor: 0.9,
        sheltered: false,
        exitGate: null,
        temperatureC: 32.0,
        humidityPct: 54,
        co2Ppm: 610,
        noiseDb: 72,
        vibrationG: 0.05,
        stressScore: 52,
        recoveryLocked: false,
        lockUntil: null,
        coords: { x: 46, y: 50, lat: 10.7829, lng: 79.1322 },
        bleMinor: 2,
        neighbors: ["main-gopuram", "inner-sanctum", "fresco-hall", "stepwell-pavilion"],
        ancientScience: {
          title: "Solar Sundial Flagstones & Thermal Convection",
          solarAngleDeg: 41.0,
          solarNote: "Monolith shadow tracks solar noon across carved courtyard pavement markers.",
          hydrologyNote: "1.5-degree courtyard slope guides rainwater smoothly toward the Stepwell Pavilion.",
          historySummary: "Open assembly courtyard paved with heat-reflective granite slabs.",
        },
        updatedAt: now,
      },
      {
        id: "inner-sanctum",
        name: "Inner Sanctum Chamber",
        nodeId: "ROUTER-ZONE-03",
        capacity: 40,
        occupancy: 28,
        fragilityFactor: 1.6,
        sheltered: true,
        exitGate: null,
        temperatureC: 29.1,
        humidityPct: 74,
        co2Ppm: 940,
        noiseDb: 59,
        vibrationG: 0.03,
        stressScore: 76,
        recoveryLocked: false,
        lockUntil: null,
        coords: { x: 76, y: 34, lat: 10.7831, lng: 79.1326 },
        bleMinor: 3,
        neighbors: ["nandi-courtyard"],
        ancientScience: {
          title: "Passive Stack Ventilation & Whispering Vault",
          solarAngleDeg: 18.2,
          solarNote: "Reflected light bounces off polished courtyard stone into the dark chamber without direct UV damage.",
          hydrologyNote: "Lime-plaster breathable walls regulate moisture; excess human breath raises salt crystallization risk.",
          historySummary: "Double-walled stone sanctum designed for acoustic chanting amplification and thermal stability.",
        },
        updatedAt: now,
      },
      {
        id: "fresco-hall",
        name: "Painted Fresco Hall",
        nodeId: "ROUTER-ZONE-04",
        capacity: 45,
        occupancy: 19,
        fragilityFactor: 1.7,
        sheltered: true,
        exitGate: { id: "EXIT-EAST", name: "East Garden Exit", widthMeters: 3.0 },
        temperatureC: 27.8,
        humidityPct: 68,
        co2Ppm: 720,
        noiseDb: 51,
        vibrationG: 0.02,
        stressScore: 54,
        recoveryLocked: false,
        lockUntil: null,
        coords: { x: 74, y: 74, lat: 10.7826, lng: 79.1325 },
        bleMinor: 4,
        neighbors: ["nandi-courtyard", "stepwell-pavilion"],
        ancientScience: {
          title: "Natural Mineral Pigment Humidity Sensitivity",
          solarAngleDeg: 12.0,
          solarNote: "Deep stone overhangs block direct glare to protect vegetable-mineral wall murals.",
          hydrologyNote: "Elevated plinth prevents capillary groundwater rise into fresco plaster.",
          historySummary: "16th-century mineral-pigment mural corridor depicting trade and festival processions.",
        },
        updatedAt: now,
      },
      {
        id: "stepwell-pavilion",
        name: "Stepwell Pavilion",
        nodeId: "ROUTER-ZONE-05",
        capacity: 75,
        occupancy: 16,
        fragilityFactor: 1.1,
        sheltered: true,
        exitGate: { id: "EXIT-SOUTH", name: "South Stepwell Gate", widthMeters: 4.5 },
        temperatureC: 26.2,
        humidityPct: 60,
        co2Ppm: 510,
        noiseDb: 47,
        vibrationG: 0.02,
        stressScore: 28,
        recoveryLocked: false,
        lockUntil: null,
        coords: { x: 46, y: 82, lat: 10.7824, lng: 79.1321 },
        bleMinor: 5,
        neighbors: ["nandi-courtyard", "fresco-hall"],
        ancientScience: {
          title: "Evaporative Micro-Climate Cooling & Cistern Storage",
          solarAngleDeg: 32.5,
          solarNote: "Stepped geometry shades water surfaces during peak afternoon heat to cut evaporation.",
          hydrologyNote: "Harvests up to 1.8M liters from courtyard runoff through silt-trapping stone channels.",
          historySummary: "Multi-tiered subterranean cooling pavilion and ancient rainwater reservoir.",
        },
        updatedAt: now,
      },
    ],
    photoSpots: [
      {
        id: "gopuram-arch",
        name: "Main Gopuram Arch Frame",
        zoneId: "main-gopuram",
        slotSeconds: 90,
        queue: [
          { ticketId: "PH-101", visitorName: "Ananya R.", joinedAt: now },
          { ticketId: "PH-102", visitorName: "Karthik V.", joinedAt: now },
        ],
        activeToken: { ticketId: "PH-100", visitorName: "Meera S.", expiresInSec: 75 },
      },
      {
        id: "stepwell-reflection",
        name: "Stepwell Symmetry Ledge",
        zoneId: "stepwell-pavilion",
        slotSeconds: 90,
        queue: [],
        activeToken: null,
      },
    ],
    sosAlerts: [
      {
        id: "SOS-901",
        zoneId: "nandi-courtyard",
        source: "ble_tether",
        visitorName: "Group #14 (Senior Drift)",
        message: "Member stepped outside 40m group safe-radius near East steps",
        status: "dispatched",
        assignedExit: "North Main Gate",
        createdAt: now,
      },
    ],
    damageReports: [
      {
        id: "DMG-401",
        zoneId: "fresco-hall",
        category: "water_seepage",
        severity: "medium",
        description: "Damp patch noticed below east cornice mural pillar",
        reporterName: "Visitor QR-Checkin",
        reportCount: 2,
        status: "triaged",
        createdAt: now,
      },
    ],
    artisans: [
      {
        id: "ART-01",
        name: "Swamimalai Bronze Guild",
        craft: "Lost-Wax Heritage Bronze Idol",
        village: "Kumbakonam Cluster",
        fairPriceMinInr: 1200,
        fairPriceMaxInr: 3500,
        verifiedSince: "2021",
        story: "Fifth-generation traditional Chola-style sthapathi workshop using beeswax and alluvial clay.",
      },
      {
        id: "ART-02",
        name: "Kalaignar Stone Carvers Co-op",
        craft: "Hand-Chiseled Soapstone Relief",
        village: "Pattadakal Heritage Belt",
        fairPriceMinInr: 650,
        fairPriceMaxInr: 1800,
        verifiedSince: "2023",
        story: "Certified GI-belt stone artisans creating miniature temple motifs with zero power tools.",
      },
    ],
    verifiedFacts: [
      {
        id: "FACT-01",
        keywords: ["gold", "treasure", "secret", "tunnel", "hidden"],
        claimPattern: "Hidden gold chamber or secret treasure tunnel beneath the pillar",
        verdict: "MYTH",
        officialFact: "Archaeological ground-penetrating radar surveys confirmed the sub-floor cavities are stone rainwater drainage and acoustic resonance ducts—not treasure vaults.",
        source: "ASI Structural Conservation Archive (Vol. IV)",
      },
      {
        id: "FACT-02",
        keywords: ["vip", "closing", "10 minutes", "extra fee", "cash", "special pass"],
        claimPattern: "Monument closing early or private cash-only VIP pass required",
        verdict: "SCAM ALERT",
        officialFact: "All official entry slots and recovery re-openings are published strictly inside HeritagePulse at ₹40 (Indian) / ₹600 (Foreign). No gate attendant may collect cash VIP fees.",
        source: "Site Operations Rulebook §4.2",
      },
      {
        id: "FACT-03",
        keywords: ["whisper", "echo", "sound", "pillar", "musical", "chant"],
        claimPattern: "Hollow granite pillars produce acoustic resonance when tapped lightly",
        verdict: "VERIFIED FACT",
        officialFact: "Differential granite density and stepped inner wall geometry naturally amplify low-frequency chanting and acoustic harmonics, though tapping with hard objects is prohibited to avoid micro-fractures.",
        source: "Heritage Acoustics Field Report",
      },
    ],
  };
  state.nodes = createSeedNodes(state.zones);
  return state;
}

export class Store {
  constructor(dbPath = DEFAULT_DB_FILE, persist = true) {
    this.dbPath = dbPath;
    this.persist = persist;
    this.state = this._load();
  }

  _load() {
    if (this.persist && fs.existsSync(this.dbPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(this.dbPath, "utf8"));
        if (!Array.isArray(parsed.nodes)) {
          parsed.nodes = createSeedNodes(parsed.zones || []);
        }
        return parsed;
      } catch {
        // Fall through to seed
      }
    }
    const seed = createSeedState();
    this._save(seed);
    return seed;
  }

  _save(state = this.state) {
    if (!this.persist) return;
    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    fs.writeFileSync(this.dbPath, JSON.stringify(state, null, 2));
  }

  save() {
    this._save(this.state);
  }

  reset() {
    this.state = createSeedState();
    this.save();
    return this.state;
  }
}
