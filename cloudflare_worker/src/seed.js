/**
 * HeritagePulse Edge Domain Engines & Seed Definitions
 * Zero Node-only dependencies: runs identically inside Cloudflare Workers V8 isolates.
 */

export const PROTOCOL_VERSIONS = Object.freeze({
  suite: "hp-proto/1.0",
  api: "hp-api/1.0",
  hardware: "hp-hw/1.0",
  websocket: "hp-ws/1.0",
  ble: "hp-ble/1.0",
  sms: "HP1",
  provenance: "hp-art/1.0",
});

export const BLE_CONSTANTS = Object.freeze({
  siteUuid: "7a91d4b0-2026-4e11-8b02-7376251ec177",
  siteMajor: 101,
});

export const SITE_INFO = {
  id: "brihad-heritage-01",
  name: "Brihadisvara & Stepwell Complex",
  location: "Thanjavur Heritage Cluster, Tamil Nadu",
  emergencyPhone: "+911800112202",
  bleUuid: BLE_CONSTANTS.siteUuid,
  offlinePackVersion: "2026.2-edge-d1",
};

export const PROVISIONED_ACCOUNTS = [
  { id: "admin1", name: "Admin Officer 1", email: "admin1@heritagepulse.app", phone: "+919840000101", password: "Admin@101", role: "admin", preferredLanguage: "en" },
  { id: "admin2", name: "Admin Officer 2", email: "admin2@heritagepulse.app", phone: "+919840000102", password: "Admin@202", role: "admin", preferredLanguage: "en" },
  { id: "user1", name: "Dinesh", email: "user1@heritagepulse.app", phone: "+919840000201", password: "User@101", role: "visitor", preferredLanguage: "en" },
  { id: "user2", name: "Kavya", email: "user2@heritagepulse.app", phone: "+919840000202", password: "User@202", role: "visitor", preferredLanguage: "en" },
  { id: "user3", name: "Arun", email: "user3@heritagepulse.app", phone: "+919840000203", password: "User@303", role: "visitor", preferredLanguage: "ta" },
  { id: "user4", name: "Priya", email: "user4@heritagepulse.app", phone: "+919840000204", password: "User@404", role: "visitor", preferredLanguage: "en" },
  { id: "user5", name: "Vikram", email: "user5@heritagepulse.app", phone: "+919840000205", password: "User@505", role: "visitor", preferredLanguage: "en" },
];

export function isDemoModeEnabled(env) {
  if (env.ENABLE_DEMO_MODE === "false") return false;
  if (env.ENVIRONMENT === "production" && env.ENABLE_DEMO_MODE !== "true") return false;
  return true;
}

export function getDemoProfiles(env) {
  if (!isDemoModeEnabled(env)) return [];
  const pass = env.DEMO_ACCOUNT_PASSWORD || "HeritageDemo@2026";
  return [
    { id: "usr-demo-visitor", name: "Ananya Ramanathan (Demo Visitor)", email: "visitor@heritagepulse.demo", phone: "+919840011001", password: pass, role: "visitor", preferredLanguage: "en" },
    { id: "usr-demo-admin", name: "Dr. Karthik Sundaram (Demo Admin)", email: "admin@heritagepulse.demo", phone: "+919840011002", password: pass, role: "admin", preferredLanguage: "en" },
    { id: "usr-demo-security", name: "Inspector Meera Devi (Security)", email: "security@heritagepulse.demo", phone: "+919840011003", password: pass, role: "security_officer", preferredLanguage: "ta" },
    { id: "usr-demo-conservation", name: "Dr. Arjun Venkat (Conservation)", email: "conservation@heritagepulse.demo", phone: "+919840011004", password: pass, role: "conservation_officer", preferredLanguage: "en" },
    { id: "usr-demo-maintenance", name: "Suresh Babu (Maintenance)", email: "maintenance@heritagepulse.demo", phone: "+919840011005", password: pass, role: "maintenance_officer", preferredLanguage: "ta" },
  ];
}

export const SEED_MONUMENTS = [
  {
    id: "brihad-heritage-01",
    name: "Brihadisvara & Stepwell Complex",
    nameTa: "பிரகதீஸ்வரர் மற்றும் படிக்கிணறு வளாகம்",
    city: "Thanjavur",
    region: "Tamil Nadu",
    descriptionEn: "11th-century Chola granite temple complex integrated with passive thermal stepwells and acoustic corridors.",
    descriptionTa: "11-ஆம் நூற்றாண்டு சோழர் கால கருங்கல் கோயில் மற்றும் வெப்பக் கட்டுப்பாட்டுப் படிக்கிணறு வளாகம்.",
    historyEn: "Constructed under Rajaraja Chola I (c. 1010 CE), the main vimana rises over interlocking dry-stone granite courses engineered for axial solar alignment and seismic load dispersion.",
    historyTa: "முதலாம் இராஜராஜ சோழனால் கி.பி. 1010-இல் கட்டப்பட்ட இவ்வளாகம், சூரிய ஒளி அச்சு சீரமைப்பும் நிலநடுக்கத் தாங்கும் கற்கட்டுமானமும் கொண்டது.",
    architectureEn: "Corbelled Dravidian vimana, double-walled inner sanctum acoustic vault, natural mineral fresco corridor, and stepped rainwater cistern.",
    architectureTa: "இரட்டைச் சுவர் கருவறை ஒலி எதிரொலிப்பு, இயற்கை கனிம ஓவிய மண்டபம் மற்றும் மழைநீர் சேகரிப்புப் படிக்கிணறு.",
    accessibilityEn: "Step-free stone ramp at North Main Gate; wheelchair loan available; tactile Braille plaques along Nandi Courtyard.",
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
    offlinePackVersion: "2026.2-edge-d1",
  },
  {
    id: "mahabalipuram-shore-02",
    name: "Shore Temple & Pallava Cutouts",
    nameTa: "மாமல்லபுரம் கடற்கரைக் கோயில்",
    city: "Mamallapuram",
    region: "Tamil Nadu",
    descriptionEn: "8th-century coastal granite shrines facing the Bay of Bengal, protected against salt-spray erosion and monsoon surges.",
    descriptionTa: "வங்காள விரிகுடாக் கடற்கரையை நோக்கி நிற்கும் 8-ஆம் நூற்றாண்டு பல்லவர் கருங்கல் கோயில்.",
    historyEn: "Commissioned by Narasimhavarman II (Rajasimha, c. 700–728 CE), it is one of South India's earliest structural stone temples, shielded by ancient rock breakwaters.",
    historyTa: "இராஜசிம்ம பல்லவனால் கி.பி. 700-728 வாக்கில் கட்டப்பட்ட பழமையான கட்டுமானக் கருங்கல் கோயில்.",
    architectureEn: "Twin pyramidal vimanas carved from coastal charnockite granite with lime-plaster protective coats and casuarina windbreaks.",
    architectureTa: "கடற்கரைக் கருங்கல் இரட்டை விமானங்கள் மற்றும் உப்புக்காற்று தடுப்பு அமைப்புகள்.",
    accessibilityEn: "Paved boardwalk from West Ticket Plaza to main viewing deck; shaded rest pavilions every 80m.",
    weather: { tempC: 31.0, condition: "Coastal Breeze", humidityPct: 71, windKmh: 18 },
    recommendedTimes: ["06:00 – 08:30 AM (Sunrise Axis)", "05:00 – 06:30 PM (Cool Breeze)"],
    festivals: [{ name: "Mamallapuram Dance Festival", month: "Jan–Feb", expectedLoad: "Moderate" }],
    entryFeeInr: 40,
    lat: 12.6165,
    lng: 80.1993,
    imageKey: "shore_temple",
    emergencyPhone: "+911800112202",
    offlinePackVersion: "2026.2-edge-d1",
  },
  {
    id: "hampi-chariot-03",
    name: "Vittala Stone Chariot Precinct",
    nameTa: "ஹம்பி விட்டலர் கல் தேர் வளாகம்",
    city: "Hampi",
    region: "Karnataka",
    descriptionEn: "16th-century Vijayanagara granite courtyard renowned for acoustic musical colonnades and carved stone chariot.",
    descriptionTa: "இசைத்தூண்களும் கருங்கல் தேரும் கொண்ட 16-ஆம் நூற்றாண்டு விஜயநகரப் பேரரசு வளாகம்.",
    historyEn: "Expanded under Krishnadevaraya (c. 1513 CE), the Ranga Mandapa contains 56 sculpted granite columns engineered to resonate distinct harmonic pitches.",
    historyTa: "கிருஷ்ணதேவராயர் காலத்தில் கி.பி. 1513-இல் விரிவுபடுத்தப்பட்ட 56 இசைத் தூண்கள் கொண்ட மண்டபம்.",
    architectureEn: "Monolithic-base Garuda shrine chariot, cantilevered stone beams, and granite colonnades tuned by differential column thickness.",
    architectureTa: "ஒரே கருங்கல் சக்கரத் தேர் மற்றும் ஒலி அதிர்வு கொண்ட தூண் வரிசைகள்.",
    accessibilityEn: "Battery shuttle operates from Kamalapura gate; flat stone apron surrounds main chariot plaza.",
    weather: { tempC: 33.2, condition: "Sunny & Dry", humidityPct: 38, windKmh: 9 },
    recommendedTimes: ["07:00 – 10:00 AM", "04:00 – 06:00 PM"],
    festivals: [{ name: "Hampi Utsav", month: "November", expectedLoad: "High Surge" }],
    entryFeeInr: 40,
    lat: 15.3422,
    lng: 76.4748,
    imageKey: "hampi_chariot",
    emergencyPhone: "+911800112202",
    offlinePackVersion: "2026.2-edge-d1",
  },
];

export const SEED_ZONES = [
  {
    id: "main-gopuram", monumentId: "brihad-heritage-01", name: "Main Gopuram Gate", nameTa: "பிரதான கோபுர வாயில்",
    nodeId: "ROUTER-ZONE-01", capacity: 90, occupancy: 44, fragilityFactor: 1.0, sheltered: true,
    exitGate: { id: "EXIT-NORTH", name: "North Main Gate", widthMeters: 6 },
    temperatureC: 31.2, humidityPct: 52, co2Ppm: 580, noiseDb: 68, vibrationG: 0.04, stressScore: 46,
    warningThreshold: 75, criticalThreshold: 85, recoveryLocked: false, lockUntil: null, bleMinor: 1,
    coords: { x: 18, y: 50, lat: 10.7828, lng: 79.1318 },
    neighbors: ["nandi-courtyard"],
    ancientScience: {
      title: "Chola Granite Acoustic Gateway",
      summary: " Stepped granite towers channel wind across carved vaults, creating natural pressure cooling.",
      solarNote: "Equinox sunrise aligns along East-West gateway axis at 06:18 AM.",
      hydrologyNote: "Perimeter plinth drains monsoon runoff into eastern catch basins.",
    },
  },
  {
    id: "nandi-courtyard", monumentId: "brihad-heritage-01", name: "Nandi Open Courtyard", nameTa: "நந்தி திறந்த வெளி முற்றம்",
    nodeId: "ROUTER-ZONE-02", capacity: 140, occupancy: 78, fragilityFactor: 0.85, sheltered: false,
    exitGate: { id: "EXIT-NORTH", name: "North Main Gate", widthMeters: 6 },
    temperatureC: 32.0, humidityPct: 55, co2Ppm: 620, noiseDb: 72, vibrationG: 0.05, stressScore: 52,
    warningThreshold: 75, criticalThreshold: 85, recoveryLocked: false, lockUntil: null, bleMinor: 2,
    coords: { x: 46, y: 50, lat: 10.7829, lng: 79.1322 },
    neighbors: ["main-gopuram", "inner-sanctum", "fresco-hall", "stepwell-pavilion"],
    ancientScience: {
      title: "Solar Noon Courtyard & Rainwater Harvest",
      summary: "Open courtyard granite pavement acts as a sundial clock while channeling rain via 1.5° sloped stone conduits.",
      solarNote: "Zero-shadow alignment visible across Nandi Mandapam around solar noon.",
      hydrologyNote: "Stone channel slopes harvest rain directly into subterranean Sivaganga storage.",
    },
  },
  {
    id: "inner-sanctum", monumentId: "brihad-heritage-01", name: "Inner Sanctum Chamber", nameTa: "கருவறை உள் மண்டபம்",
    nodeId: "ROUTER-ZONE-03", capacity: 45, occupancy: 34, fragilityFactor: 1.35, sheltered: true,
    exitGate: { id: "EXIT-SOUTH", name: "South Stepwell Gate", widthMeters: 4.5 },
    temperatureC: 29.5, humidityPct: 74, co2Ppm: 1090, noiseDb: 62, vibrationG: 0.04, stressScore: 78,
    warningThreshold: 75, criticalThreshold: 85, recoveryLocked: false, lockUntil: null, bleMinor: 3,
    coords: { x: 76, y: 34, lat: 10.7831, lng: 79.1326 },
    neighbors: ["nandi-courtyard", "fresco-hall"],
    ancientScience: {
      title: "Double-Walled Thermal & Seismic Lock",
      summary: "Two nested hollow granite walls insulate inner humidity while dry interlocking wedges dampen seismic stress.",
      solarNote: "Protected from direct UV to preserve oil-and-lamp patina on lintels.",
      hydrologyNote: "Breathable lime mortar joints regulate salt crystallization.",
    },
  },
  {
    id: "fresco-hall", monumentId: "brihad-heritage-01", name: "Painted Fresco Hall", nameTa: "சுவரோவிய மண்டபம்",
    nodeId: "ROUTER-ZONE-04", capacity: 45, occupancy: 19, fragilityFactor: 1.25, sheltered: true,
    exitGate: { id: "EXIT-EAST", name: "East Garden Exit", widthMeters: 4 },
    temperatureC: 27.8, humidityPct: 68, co2Ppm: 720, noiseDb: 51, vibrationG: 0.02, stressScore: 54,
    warningThreshold: 75, criticalThreshold: 85, recoveryLocked: false, lockUntil: null, bleMinor: 4,
    coords: { x: 74, y: 74, lat: 10.7826, lng: 79.1325 },
    neighbors: ["nandi-courtyard", "inner-sanctum"],
    ancientScience: {
      title: "Organic Mineral Fresco Micro-Climate",
      summary: "Mineral earth pigments over lime stucco require stable moisture (< 72% RH) to prevent flaking.",
      solarNote: "Deep Chola cornices eliminate direct sunlight on Chola & Nayaka murals.",
      hydrologyNote: "Raised podium prevents groundwater capillary rise.",
    },
  },
  {
    id: "stepwell-pavilion", monumentId: "brihad-heritage-01", name: "Stepwell Pavilion", nameTa: "படிக்கிணறு குளிர்விப்பு மண்டபம்",
    nodeId: "ROUTER-ZONE-05", capacity: 75, occupancy: 16, fragilityFactor: 0.9, sheltered: true,
    exitGate: { id: "EXIT-SOUTH", name: "South Stepwell Gate", widthMeters: 4.5 },
    temperatureC: 26.2, humidityPct: 60, co2Ppm: 510, noiseDb: 47, vibrationG: 0.02, stressScore: 28,
    warningThreshold: 75, criticalThreshold: 85, recoveryLocked: false, lockUntil: null, bleMinor: 5,
    coords: { x: 46, y: 82, lat: 10.7824, lng: 79.1321 },
    neighbors: ["nandi-courtyard"],
    ancientScience: {
      title: "Evaporative Stepwell Thermal Sink",
      summary: "Tiered stone steps create a natural downdraft cooler by 3–5°C than outer courtyard.",
      solarNote: "West steps stay shaded after 14:30 PM.",
      hydrologyNote: "1.8M-liter stepwell tank recharges palace aquifer.",
    },
  },
];

export const SEED_ARTISANS = [
  { id: "ART-01", name: "R. Selvaraj Swamimalai Guild", craft: "Lost-Wax Chola Bronze Icons", stall: "South Gate Craft Pavilion #02", giTag: "GI-TN-SWM-2008", priceBandInr: "Rs 3,800 – Rs 14,500", flagged: false, flaggedReason: null },
  { id: "ART-02", name: "M. Kamakshi Tanjore Gold Studio", craft: "22k Gold-Leaf Tanjore Relief Painting", stall: "East Heritage Courtyard #05", giTag: "GI-TN-TJP-2007", priceBandInr: "Rs 4,500 – Rs 18,000", flagged: false, flaggedReason: null },
  { id: "ART-03", name: "S. Annamalai Silk Looms", craft: "Handloom Temple Korvai Zari Silk", stall: "North Main Gate Craft Market #11", giTag: "GI-TN-KNC-2005", priceBandInr: "Rs 7,200 – Rs 28,000", flagged: false, flaggedReason: null },
];

export const SEED_FACTS = [
  { id: "FACT-01", claim: "secret gold vault chamber beneath Nandi", verdict: "MYTH", officialFact: "ASI acoustic surveys confirm solid granite foundation blocks beneath the central plinth; there are no public treasure vaults." },
  { id: "FACT-02", claim: "paid VIP skip line pass sold outside gate", verdict: "SCAM ALERT", officialFact: "Official entry passes cost Rs 40 and are verified solely via HeritagePulse HMAC QR codes at gate scanners." },
];

export const SEED_PHOTO_SPOTS = [
  { id: "spot-nandi-shadow", zoneId: "nandi-courtyard", name: "Nandi Monolith & Vimana Frame", slotSeconds: 90, active: null, queue: ["Group-A12"] },
  { id: "spot-stepwell-arch", zoneId: "stepwell-pavilion", name: "Stepwell Lotus Colonnade", slotSeconds: 90, active: null, queue: [] },
];

export function calculateStressScore(zone) {
  const occupancyRatio = Math.min(1.5, (zone.occupancy || 0) / Math.max(1, zone.capacity));
  const occupancyLoad = occupancyRatio * 48 * (zone.fragilityFactor || 1);
  const humidityExcess = Math.max(0, (zone.humidityPct || 50) - 60);
  const co2Excess = Math.max(0, (zone.co2Ppm || 420) - 650) / 35;
  const climateLoad = humidityExcess * 0.85 + co2Excess;
  const acousticExcess = Math.max(0, (zone.noiseDb || 50) - 65) * 0.8;
  const vibrationLoad = Math.max(0, (zone.vibrationG || 0) - 0.04) * 180;
  return Math.max(0, Math.min(100, Math.round(occupancyLoad + climateLoad + acousticExcess + vibrationLoad)));
}

export function recommendQuietPaths(zones, currentZoneId) {
  const current = zones.find((z) => z.id === currentZoneId);
  return zones
    .filter((z) => z.id !== currentZoneId && !z.recoveryLocked)
    .map((z) => ({
      zoneId: z.id,
      name: z.name,
      stressScore: z.stressScore,
      occupancy: z.occupancy,
      capacity: z.capacity,
      walkMinutes: current?.neighbors?.includes(z.id) ? 2 : 5,
      exitGate: z.exitGate,
      ancientScienceTitle: z.ancientScience?.title || "Granite Pavilion",
    }))
    .sort((a, b) => a.stressScore - b.stressScore)
    .slice(0, 3);
}

export function computeDispersalRoutes(zones, closedExitIds = []) {
  const exits = [
    { id: "EXIT-NORTH", name: "North Main Gate", widthMeters: 6 },
    { id: "EXIT-EAST", name: "East Garden Exit", widthMeters: 4 },
    { id: "EXIT-SOUTH", name: "South Stepwell Gate", widthMeters: 4.5 },
  ].filter((e) => !closedExitIds.includes(e.id));

  return zones.map((z) => {
    const preferred = exits.find((e) => e.id === z.exitGate?.id) || exits[0] || { id: "EXIT-NORTH", name: "North Main Gate", widthMeters: 6 };
    const estMins = Math.max(1, Math.round((z.occupancy || 15) / (preferred.widthMeters * 6)));
    return {
      fromZoneId: z.id,
      fromZoneName: z.name,
      assignedExitId: preferred.id,
      assignedExitName: preferred.name,
      estimatedMinutes: estMins,
    };
  });
}

export function simulateFestivalFlow(zones, params = {}) {
  const mult = Number(params.crowdMultiplier || 1.4);
  const rainRush = Boolean(params.rainRush);
  const closeEast = Boolean(params.closeEastGate);
  const vip = Boolean(params.vipMovement);

  const timeline = [10, 20, 30, 40, 50, 60].map((min, idx) => {
    const wave = idx <= 2 ? 1 + idx * 0.14 : 1.28 - (idx - 2) * 0.08;
    const zSteps = zones.map((z) => {
      let load = (z.occupancy || 20) * mult * wave;
      if (rainRush && z.sheltered) load *= 1.32;
      if (rainRush && !z.sheltered) load *= 0.65;
      if (closeEast && z.exitGate?.id === "EXIT-EAST") load *= 1.25;
      if (vip && z.id === "nandi-courtyard") load *= 1.15;
      const util = Math.round((load / Math.max(1, z.capacity)) * 100);
      return { zoneId: z.id, name: z.name, projectedOccupancy: Math.round(load), utilizationPct: util };
    });
    return { minute: min, zones: zSteps };
  });

  const bottlenecks = timeline
    .flatMap((t) => t.zones.filter((z) => z.utilizationPct >= 85).map((z) => ({ minute: t.minute, ...z })))
    .slice(0, 6);

  return { timeline, bottleneckZones: bottlenecks, recommendation: bottlenecks.length ? "Enable pre-emptive staggered entry on Main Gopuram and open South Stepwell Exit." : "Flow balanced across exits." };
}

export function triageDamageReport({ zoneId, description, photoHint }) {
  const d = String(description || "").toLowerCase();
  let category = "surface_wear";
  let severity = "medium";
  if (d.includes("crack") || d.includes("lintel") || d.includes("fracture")) {
    category = "structural_crack";
    severity = "high";
  } else if (d.includes("damp") || d.includes("water") || d.includes("leak") || d.includes("seepage")) {
    category = "water_seepage";
    severity = d.includes("mural") || zoneId === "fresco-hall" ? "high" : "medium";
  } else if (d.includes("board") || d.includes("sign") || d.includes("light")) {
    category = "signage_maintenance";
    severity = "low";
  }
  return { category, severity, triageNote: `AI-assisted classification (${category}, ${severity}) pending Conservation verification.${photoHint ? ` Image logged: ${photoHint}` : ""}` };
}

export function evaluateAdminDecisions(state) {
  const zones = state.zones || [];
  const sosAlerts = state.sosAlerts || [];
  const damageReports = state.damageReports || [];
  const photoSpots = state.photoSpots || [];
  const nodes = state.nodes || [];
  const decisions = [];
  const onlineNodes = nodes.filter((n) => n.status === "online").length;
  const confidencePct = nodes.length > 0 ? Math.max(70, Math.round((onlineNodes / nodes.length) * 100)) : 70;
  const quietest = [...zones].filter((z) => !z.recoveryLocked).sort((a, b) => a.stressScore - b.stressScore)[0] || zones[0];

  for (const alert of sosAlerts.filter((a) => a.status !== "resolved")) {
    const zone = zones.find((z) => z.id === alert.zoneId);
    const bestRoute = computeDispersalRoutes(zones).find((r) => r.fromZoneId === alert.zoneId);
    decisions.push({
      id: `DEC-SOS-${alert.id}`,
      urgency: "critical",
      category: "safety",
      title: `Dispatch Security Team to ${zone?.name || alert.zoneId}`,
      titleTa: `${zone?.nameTa || alert.zoneId} பகுதிக்கு பாதுகாப்பு குழுவை அனுப்பவும்`,
      summary: `Active ${(alert.source || "sos").toUpperCase()} SOS from ${alert.visitorName}. Corridor: ${bestRoute?.assignedExitName || "Nearest Gate"}.`,
      actionType: "dispatch_security_sos",
      actionLabel: "Dispatch Security & Open Corridor",
      targetId: alert.id,
      requiresStepUp: false,
      actionPayload: { alertId: alert.id, status: "dispatched" },
    });
  }

  for (const z of zones) {
    const crit = z.criticalThreshold || 85;
    const warn = z.warningThreshold || 75;
    if (z.stressScore >= crit && !z.recoveryLocked) {
      decisions.push({
        id: `DEC-LOCK-${z.id}`, urgency: "critical", category: "conservation",
        title: `Engage 30-min Recovery Lock: ${z.name}`,
        summary: `Stress ${z.stressScore}% >= ${crit}% (${z.occupancy}/${z.capacity}, ${z.humidityPct}% RH). Divert to ${quietest?.name || "Outer Courtyard"}.`,
        actionType: "engage_recovery_lock", actionLabel: "Lock Zone & Divert Visitors",
        targetId: z.id, requiresStepUp: true, actionPayload: { zoneId: z.id, locked: true, divertToZoneId: quietest?.id || null },
      });
    } else if (z.recoveryLocked && z.stressScore > 60) {
      decisions.push({
        id: `DEC-COOLDOWN-${z.id}`, urgency: "critical", category: "crowd_flow",
        title: `Cooldown Lock Active on ${z.name} — Divert Inflow`,
        summary: `Stress ${z.stressScore}%. Keep closed until <= 60% and redirect crowd to ${quietest?.name || "Stepwell Pavilion"}.`,
        actionType: "activate_dispersal_diversion", actionLabel: "Divert Crowd & Dispatch Steward",
        targetId: z.id, requiresStepUp: true, actionPayload: { fromZoneId: z.id, toZoneId: quietest?.id || null },
      });
    } else if (z.recoveryLocked && z.stressScore <= 60) {
      decisions.push({
        id: `DEC-UNLOCK-${z.id}`, urgency: "moderate", category: "conservation",
        title: `Zone Recovered — Reopen ${z.name}`,
        summary: `Stress subsided to ${z.stressScore}%. Safe to reopen with 50% paced entry.`,
        actionType: "release_recovery_lock", actionLabel: "Release Recovery Lock",
        targetId: z.id, requiresStepUp: true, actionPayload: { zoneId: z.id, locked: false },
      });
    } else if (z.stressScore >= warn && !z.recoveryLocked) {
      decisions.push({
        id: `DEC-DIVERT-${z.id}`, urgency: "high", category: "crowd_flow",
        title: `Pre-Emptive Gate Diversion from ${z.name}`,
        summary: `Approaching warning ceiling (${z.stressScore}%/${crit}%). Redirect arrivals to ${quietest?.name || "Stepwell Pavilion"}.`,
        actionType: "activate_dispersal_diversion", actionLabel: "Publish Gate Diversion",
        targetId: z.id, requiresStepUp: true, actionPayload: { fromZoneId: z.id, toZoneId: quietest?.id || null },
      });
    }
  }

  for (const sp of photoSpots) {
    if ((sp.queue || []).length >= 2) {
      decisions.push({
        id: `DEC-PHOTO-${sp.id}`, urgency: "moderate", category: "photo_queue",
        title: `Flush Photo Chokepoint: ${sp.name}`,
        summary: `${sp.queue.length} groups waiting. Advance 90s virtual queue token.`,
        actionType: "advance_photo_queue", actionLabel: "Advance Photo Queue",
        targetId: sp.id, requiresStepUp: false, actionPayload: { spotId: sp.id },
      });
    }
  }

  for (const r of damageReports.filter((x) => x.status === "open" && x.severity === "high")) {
    decisions.push({
      id: `DEC-DMG-${r.id}`, urgency: "high", category: "maintenance",
      title: `Assign Structural Triage Crew (${r.zoneId})`,
      summary: `High-severity ${r.category} (${r.reportCount}x): "${r.description.slice(0, 72)}"`,
      actionType: "assign_maintenance_triage", actionLabel: "Assign Conservation Crew",
      targetId: r.id, requiresStepUp: false, actionPayload: { reportId: r.id, assignedTo: "Conservation Structural Unit" },
    });
  }

  if (decisions.length === 0) {
    decisions.push({
      id: "DEC-OPTIMAL-01", urgency: "normal", category: "crowd_flow",
      title: "Monument Operating Within Heritage Stress Budget",
      summary: `All ${zones.length} zones below warning thresholds.`,
      actionType: "log_status_check", actionLabel: "Log Inspection Verified",
      targetId: SITE_INFO.id, requiresStepUp: false, actionPayload: { verified: true },
    });
  }

  return {
    generatedAt: new Date().toISOString(),
    overallStatus: decisions.some((d) => d.urgency === "critical") ? "critical" : decisions.some((d) => d.urgency === "high") ? "elevated" : "optimal",
    confidencePct,
    decisions,
  };
}

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  if (![lat1, lng1, lat2, lng2].every((n) => Number.isFinite(Number(n)))) return null;
  const R = 6371;
  const dLat = toRad(Number(lat2) - Number(lat1));
  const dLng = toRad(Number(lng2) - Number(lng1));
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(Number(lat1))) * Math.cos(toRad(Number(lat2))) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function estimateTravel(distanceKm) {
  if (distanceKm == null) return { distanceKm: null, mode: "on_site", label: "Campus Walk", minutes: 3, distanceLabel: "On campus" };
  const distRounded = distanceKm < 1 ? `${Math.round(distanceKm * 1000)} m` : `${distanceKm.toFixed(1)} km`;
  if (distanceKm <= 0.12) return { distanceKm: Number(distanceKm.toFixed(2)), mode: "on_site", label: "Walk", minutes: 2, distanceLabel: distRounded };
  if (distanceKm <= 1.8) return { distanceKm: Number(distanceKm.toFixed(2)), mode: "walk", label: "Walk", minutes: Math.max(2, Math.round((distanceKm / 4.8) * 60)), distanceLabel: distRounded };
  if (distanceKm <= 35) return { distanceKm: Number(distanceKm.toFixed(2)), mode: "transit", label: "Auto / Transit", minutes: Math.max(6, Math.round((distanceKm / 28) * 60) + 4), distanceLabel: distRounded };
  return { distanceKm: Number(distanceKm.toFixed(1)), mode: "highway", label: "Drive / Rail", minutes: Math.max(45, Math.round((distanceKm / 55) * 60) + 15), distanceLabel: distRounded };
}

function formatClock(totalMinutes) {
  const m = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

function analyzeTimeWindow(hour, minute) {
  const h = Number(hour) + Number(minute) / 60;
  if (h < 6 || h >= 20.5) {
    return { phase: "night_closed", label: "Sanctum After Hours (Opens 06:00)", labelTa: "நடை சாத்திய நேரம் (காலை 06:00-க்கு திறக்கும்)", isOpen: false, solarAdvisory: "Interior chambers closed for night conservation; schedule dining, hotel check-in, or plan 06:30 morning entry." };
  }
  if (h < 9.5) return { phase: "early_morning", label: "Cool Morning Sunrise Window", labelTa: "காலை குளிர் & அமைதியான நேரம்", isOpen: true, solarAdvisory: "Cool granite surfaces & lower heat; Inner Sanctum is clearest before 09:00 AM." };
  if (h < 11.5) return { phase: "mid_morning", label: "Peak Morning Tourism Window", labelTa: "காலை சுற்றுலா உச்ச நேரம்", isOpen: true, solarAdvisory: "Sanctum footfall climbs rapidly; shaded corridors and north ramp offer smoother flow." };
  if (h < 15.5) return { phase: "midday_heat", label: "Midday Courtyard Heat Window", labelTa: "மதிய வெயில் நேரம் — நிழல் பகுதி சிறந்தது", isOpen: true, solarAdvisory: "Direct granite glare outdoors — prioritize sheltered Stepwell/Fresco halls and midday lunch or rest." };
  if (h < 18.5) return { phase: "golden_hour", label: "Golden Hour Breezy Window", labelTa: "மாலை இளவெயில் & தென்றல் நேரம்", isOpen: true, solarAdvisory: "Lower heat & long western shadows — ideal for Nandi Courtyard, Gopuram photos, and Artisan walk." };
  return { phase: "evening_closing", label: "Evening Closing Window", labelTa: "மாலை நிறைவு நேரம்", isOpen: true, solarAdvisory: "Closing gates approach after 20:00 — prioritize quick outer stops or evening dining/artisan bazaar." };
}

export function evaluateVisitorLiveDecisions(state, ctx = {}) {
  const zones = Array.isArray(state.zones) ? state.zones : [];
  const monuments = Array.isArray(ctx.monuments) ? ctx.monuments : [];
  const istNow = new Date(Date.now() + 330 * 60_000);
  const localHour = Number.isFinite(Number(ctx.localHour)) ? Math.max(0, Math.min(23, Number(ctx.localHour))) : istNow.getUTCHours();
  const localMinute = Number.isFinite(Number(ctx.localMinute)) ? Math.max(0, Math.min(59, Number(ctx.localMinute))) : istNow.getUTCMinutes();
  const availableMinutes = Math.max(20, Math.min(720, Number(ctx.availableMinutes || 120)));
  const startClockMin = localHour * 60 + localMinute;
  const userLat = ctx.lat != null && Number.isFinite(Number(ctx.lat)) ? Number(ctx.lat) : null;
  const userLng = ctx.lng != null && Number.isFinite(Number(ctx.lng)) ? Number(ctx.lng) : null;
  const locationLabel = ctx.locationLabel || (userLat != null ? `${userLat.toFixed(4)}, ${userLng.toFixed(4)}` : "Campus Proximity");
  const accessNeeds = String(ctx.accessibilityNeeds || "none").toLowerCase();
  const activities = (Array.isArray(ctx.activities) ? ctx.activities : []).filter((a) => a && a.status !== "completed" && a.status !== "cancelled");

  const timeCtx = analyzeTimeWindow(localHour, localMinute);
  const locked = zones.filter((z) => z.recoveryLocked);
  const maxTemp = Math.max(28, ...zones.map((z) => z.temperatureC || 29));

  const ranked = zones.map((z) => {
    const distKm = userLat != null && z.coords ? haversineKm(userLat, userLng, z.coords.lat, z.coords.lng) : null;
    const travel = estimateTravel(distKm);
    let score = z.stressScore + (z.recoveryLocked ? 200 : 0);
    if (timeCtx.phase === "midday_heat") score += z.sheltered ? -14 : 18;
    else if (timeCtx.phase === "early_morning" && z.id === "inner-sanctum" && z.stressScore < 85) score -= 12;
    else if (timeCtx.phase === "golden_hour" && !z.sheltered) score -= 8;
    else if (timeCtx.phase === "evening_closing" && (z.id === "main-gopuram" || z.id === "nandi-courtyard")) score -= 10;
    if ((accessNeeds === "wheelchair" || accessNeeds === "senior") && (z.exitGate?.id === "EXIT-NORTH" || z.sheltered)) score -= 10;
    if (travel.distanceKm != null) score += Math.min(25, travel.minutes * 0.6);
    return { z, score, travel };
  }).sort((a, b) => a.score - b.score);

  const bestEntry = ranked.find((r) => !r.z.recoveryLocked) || ranked[0] || null;
  const best = bestEntry?.z || zones[0] || null;
  const secondZone = ranked.find((r) => !r.z.recoveryLocked && r.z.id !== best?.id)?.z || null;
  const busiest = [...zones].sort((a, b) => b.stressScore - a.stressScore)[0];

  const monumentChoices = monuments.map((m) => {
    const dKm = userLat != null ? haversineKm(userLat, userLng, m.lat, m.lng) : null;
    return { id: m.id, name: m.name, city: m.city, lat: m.lat, lng: m.lng, entryFeeInr: m.entryFeeInr, ...estimateTravel(dKm) };
  }).sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));

  const schedule = [];
  let cursor = startClockMin;
  const travelMins = bestEntry?.travel?.minutes || 0;
  if (userLat != null && travelMins > 2 && best) {
    schedule.push({ id: "STEP-TRANSIT", kind: "transit", title: `Travel from ${locationLabel} -> ${best.exitGate?.name || best.name}`, subtitle: `${bestEntry.travel.distanceLabel} via ${bestEntry.travel.label}`, startTime: formatClock(cursor), endTime: formatClock(cursor + travelMins), durationMin: travelMins, zoneId: best.id });
    cursor += travelMins;
  }

  const beforeActs = activities.filter((a) => a.preferredPeriod === "before_visit");
  const midActs = activities.filter((a) => a.preferredPeriod === "mid_break" || a.preferredPeriod === "flexible" || !a.preferredPeriod);
  const afterActs = activities.filter((a) => a.preferredPeriod === "after_visit");

  const pushAct = (act, fallbackSub) => {
    const dur = Math.max(10, Math.min(180, Number(act.durationMin || 25)));
    schedule.push({ id: act.id, kind: "activity", category: act.category || "custom", title: act.title, subtitle: act.locationName || act.notes || fallbackSub, startTime: formatClock(cursor), endTime: formatClock(cursor + dur), durationMin: dur, zoneId: act.zoneId || null });
    cursor += dur;
  };

  for (const act of beforeActs) pushAct(act, "Pre-visit assigned activity");
  const totalActMins = activities.reduce((s, a) => s + Math.max(10, Math.min(180, Number(a.durationMin || 25))), 0);
  const remainingForHeritage = Math.max(0, availableMinutes - travelMins - totalActMins);

  if (best && timeCtx.isOpen && remainingForHeritage >= 10) {
    const firstSlot = Math.min(35, Math.max(15, secondZone && remainingForHeritage >= 45 ? Math.round(remainingForHeritage * 0.55) : remainingForHeritage));
    schedule.push({ id: `STEP-ZONE-${best.id}`, kind: "heritage_zone", title: `Visit ${best.name} (${best.stressScore}% stress)`, subtitle: `Enter via ${best.exitGate?.name || "Main Gate"} · ${best.sheltered ? "Shaded relief" : "Open air"}`, startTime: formatClock(cursor), endTime: formatClock(cursor + firstSlot), durationMin: firstSlot, zoneId: best.id });
    cursor += firstSlot;
    for (const act of midActs) pushAct(act, "Assigned itinerary activity");
    const leftForSecond = startClockMin + availableMinutes - cursor;
    if (secondZone && leftForSecond >= 15) {
      const secSlot = Math.min(30, leftForSecond);
      schedule.push({ id: `STEP-ZONE-${secondZone.id}`, kind: "heritage_zone", title: `Continue to ${secondZone.name} (${secondZone.stressScore}% stress)`, subtitle: `Low-crowd follow-up stop · ~${Math.max(1, Math.round(secondZone.stressScore / 15))} min wait`, startTime: formatClock(cursor), endTime: formatClock(cursor + secSlot), durationMin: secSlot, zoneId: secondZone.id });
      cursor += secSlot;
    }
  } else {
    for (const act of midActs) pushAct(act, "Assigned off-peak activity");
  }
  for (const act of afterActs) pushAct(act, "Post-visit assigned activity");

  const advisories = [];
  if (best) {
    const distBit = bestEntry?.travel?.distanceKm != null ? `${bestEntry.travel.distanceLabel} (~${bestEntry.travel.minutes} min ${bestEntry.travel.label}) from your chosen point. ` : "";
    advisories.push({
      id: "VIS-BEST-ZONE",
      type: "recommended_route",
      priority: timeCtx.isOpen ? "positive" : "warning",
      title: timeCtx.isOpen ? `Best Spot Right Now (${formatClock(startClockMin)}): ${best.name}` : `Sanctum Closed (${formatClock(startClockMin)}) — Plan ${best.name} at 06:00`,
      titleTa: `தற்போதைய சிறந்த இடம்: ${best.nameTa}`,
      detail: `${distBit}${best.occupancy}/${best.capacity} visitors (${best.stressScore}% stress). ${timeCtx.solarAdvisory}`,
      targetZoneId: best.id,
      coords: best.coords,
    });
  }
  if (remainingForHeritage < 15 && userLat != null) {
    advisories.push({ id: "VIS-TIME-TIGHT", type: "time_budget", priority: "warning", title: `Tight Time Window (${availableMinutes} min total)`, detail: `Transit (${travelMins} min) + assigned activities (${totalActMins} min) leaves ${remainingForHeritage} min inside the monument.`, targetZoneId: best?.id || null });
  }
  if (locked.length > 0) {
    advisories.push({ id: "VIS-COOLDOWN", type: "preservation_pause", priority: "warning", title: `Preservation Cooldown Active: ${locked.map((z) => z.name).join(", ")}`, detail: "Temporarily paused to allow granite surface & humidity recovery.", targetZoneId: best?.id || locked[0].id });
  }
  if (maxTemp >= 33 || timeCtx.phase === "midday_heat") {
    advisories.push({ id: "VIS-HEAT", type: "climate_comfort", priority: "info", title: `${timeCtx.label} (${maxTemp.toFixed(1)}°C) — Shaded Route Advised`, detail: "Use sheltered corridors and the Stepwell Pavilion evaporative sink.", targetZoneId: "stepwell-pavilion" });
  }

  return {
    generatedAt: new Date().toISOString(),
    analysisContext: {
      localTime: formatClock(startClockMin), timePhase: timeCtx.phase, timeLabel: timeCtx.label, timeLabelTa: timeCtx.labelTa, isOpen: timeCtx.isOpen, availableMinutes, locationLabel,
      phoneLocation: userLat != null ? { lat: userLat, lng: userLng } : null,
      travelMode: bestEntry?.travel?.mode || "on_site", travelLabel: bestEntry?.travel?.label || "Walk", travelMinutes: travelMins, distanceKm: bestEntry?.travel?.distanceKm ?? null, distanceLabel: bestEntry?.travel?.distanceLabel || "On campus",
      assignedActivitiesMinutes: totalActMins, heritageExplorationMinutes: remainingForHeritage, feasible: remainingForHeritage >= 15 || activities.length > 0, accessibilityApplied: accessNeeds !== "none" ? accessNeeds : null,
    },
    bestZoneNow: best ? { id: best.id, name: best.name, nameTa: best.nameTa, stressScore: best.stressScore, estimatedWaitMinutes: Math.max(0, Math.round(best.stressScore / 15)), distanceKm: bestEntry?.travel?.distanceKm ?? null, travelMinutes: travelMins, exitGate: best.exitGate, coords: best.coords } : null,
    monumentChoices,
    recommendedSchedule: schedule,
    avoidZones: [...locked, ...(busiest && busiest.stressScore >= 75 ? [busiest] : [])].filter((v, i, a) => a.findIndex((x) => x.id === v.id) === i).map((z) => ({ id: z.id, name: z.name, stressScore: z.stressScore, recoveryLocked: Boolean(z.recoveryLocked) })),
    recommendedExitGate: best?.exitGate || null,
    advisories,
  };
}
