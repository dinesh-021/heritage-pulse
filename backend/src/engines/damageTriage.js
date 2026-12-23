/**
 * Citizen Conservationist Damage Triage Engine
 * Classifies visitor-submitted zone damage reports and deduplicates
 * multiple reports for the same zone and defect category.
 */

const CATEGORY_RULES = [
  {
    category: "structural_crack",
    severity: "critical",
    keywords: ["crack", "fracture", "loose stone", "falling", "tilt", "split", "pillar break"],
  },
  {
    category: "water_seepage",
    severity: "high",
    keywords: ["leak", "seepage", "damp", "wet", "mold", "algae", "water", "drain"],
  },
  {
    category: "vandalism_graffiti",
    severity: "high",
    keywords: ["graffiti", "scratch", "carved", "paint", "marker", "vandal", "spit"],
  },
  {
    category: "safety_hazard",
    severity: "critical",
    keywords: ["railing", "slippery", "broken step", "dark", "electric", "sharp", "collapse"],
  },
];

export function classifyDamageText(description = "", explicitCategory = "") {
  const text = description.toLowerCase();
  if (explicitCategory) {
    const matchedRule = CATEGORY_RULES.find((r) => r.category === explicitCategory);
    return {
      category: explicitCategory,
      severity: matchedRule ? matchedRule.severity : "medium",
    };
  }

  for (const rule of CATEGORY_RULES) {
    if (rule.keywords.some((kw) => text.includes(kw))) {
      return { category: rule.category, severity: rule.severity };
    }
  }
  return { category: "litter_maintenance", severity: "low" };
}

export async function triageDamageReport(damageReports, payload) {
  const { zoneId, description, reporterName, category: explicitCategory, severity: explicitSeverity, hasPhoto, photoDataUrl, photoBase64, coords } = payload;
  let { category, severity } = classifyDamageText(description, explicitCategory);
  if (["low", "medium", "high", "critical"].includes(explicitSeverity)) {
    severity = explicitSeverity;
  }

  const rawPhotoInput = typeof photoDataUrl === "string" && photoDataUrl.trim()
    ? photoDataUrl.trim()
    : (typeof photoBase64 === "string" && photoBase64.trim() ? photoBase64.trim() : "");
  const normalizedPhoto = rawPhotoInput
    ? (rawPhotoInput.startsWith("data:image/") ? rawPhotoInput : `data:image/jpeg;base64,${rawPhotoInput}`).slice(0, 350000)
    : undefined;

  // Optional Gemini enhancement when user supplies GEMINI_API_KEY
  if (process.env.GEMINI_API_KEY && description) {
    try {
      const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${process.env.GEMINI_API_KEY}`;
      const res = await fetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Classify this monument conservation issue into JSON {"category":"structural_crack|water_seepage|vandalism_graffiti|safety_hazard|litter_maintenance","severity":"low|medium|high|critical"}: "${description}"`,
                },
              ],
            },
          ],
        }),
      });
      if (res.ok) {
        const json = await res.json();
        const raw = json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
        const match = raw.match(/\{[\s\S]*\}/);
        if (match) {
          const parsed = JSON.parse(match[0]);
          if (parsed.category) category = parsed.category;
          if (parsed.severity) severity = parsed.severity;
        }
      }
    } catch {
      // Deterministic local rule output remains active offline/on API error
    }
  }

  // Geo-deduplicate ONLY text-only reports; reports with attached visitor photos always keep distinct visible tickets
  if (!normalizedPhoto) {
    const existing = damageReports.find(
      (r) => r.zoneId === zoneId && r.category === category && r.status !== "resolved"
    );
    if (existing) {
      existing.reportCount += 1;
      if (severity === "critical") existing.severity = "critical";
      return { ticket: existing, deduplicated: true };
    }
  }

  const ticket = {
    id: `DMG-${Math.floor(410 + Math.random() * 580)}`,
    zoneId,
    category,
    severity,
    description: description?.trim() || "Conservation issue flagged via zone QR",
    reporterName: reporterName?.trim() || "Citizen Visitor",
    hasPhoto: Boolean(hasPhoto || normalizedPhoto),
    photoDataUrl: normalizedPhoto,
    coords: coords && typeof coords.lat === "number" && typeof coords.lng === "number" ? coords : undefined,
    reportCount: 1,
    status: "triaged",
    createdAt: new Date().toISOString(),
  };

  damageReports.unshift(ticket);
  return { ticket, deduplicated: false };
}
