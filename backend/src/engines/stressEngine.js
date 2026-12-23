/**
 * Micro-Zone Heritage Stress Budget Engine
 * Computes conservation fatigue (0-100) from occupancy, micro-climate
 * humidity/CO2, acoustic dB, and structural vibration, triggering
 * automated cooling/ventilation recovery locks above 85%.
 */

export const STRESS_LOCK_THRESHOLD = 85;
export const RECOVERY_MINUTES = 30;

export function calculateStressScore(zone) {
  const occupancyRatio = Math.min(1.5, (zone.occupancy || 0) / Math.max(1, zone.capacity));
  const occupancyLoad = occupancyRatio * 48 * (zone.fragilityFactor || 1);

  const humidityExcess = Math.max(0, (zone.humidityPct || 50) - 60);
  const co2Excess = Math.max(0, (zone.co2Ppm || 420) - 650) / 35;
  const climateLoad = humidityExcess * 0.85 + co2Excess;

  const acousticExcess = Math.max(0, (zone.noiseDb || 50) - 65) * 0.8;
  const vibrationLoad = Math.max(0, (zone.vibrationG || 0) - 0.04) * 180;

  const rawScore = occupancyLoad + climateLoad + acousticExcess + vibrationLoad;
  return Math.max(0, Math.min(100, Math.round(rawScore)));
}

export function applyTelemetryReading(zones, payload) {
  const zone = zones.find((z) => z.id === payload.zoneId);
  if (!zone) return null;

  if (typeof payload.occupancy === "number") {
    zone.occupancy = Math.max(0, Math.round(payload.occupancy));
  } else if (typeof payload.deltaIn === "number" || typeof payload.deltaOut === "number") {
    const deltaIn = typeof payload.deltaIn === "number" ? Math.max(0, Math.round(payload.deltaIn)) : 0;
    const deltaOut = typeof payload.deltaOut === "number" ? Math.max(0, Math.round(payload.deltaOut)) : 0;
    zone.occupancy = Math.max(0, (zone.occupancy || 0) + deltaIn - deltaOut);
  }
  if (typeof payload.temperatureC === "number") zone.temperatureC = Number(payload.temperatureC.toFixed(1));
  if (typeof payload.humidityPct === "number") zone.humidityPct = Number(payload.humidityPct.toFixed(1));
  if (typeof payload.co2Ppm === "number") zone.co2Ppm = Math.round(payload.co2Ppm);
  if (typeof payload.noiseDb === "number") zone.noiseDb = Number(payload.noiseDb.toFixed(1));
  if (typeof payload.vibrationG === "number") zone.vibrationG = Number(payload.vibrationG.toFixed(3));

  zone.stressScore = calculateStressScore(zone);
  zone.updatedAt = new Date().toISOString();

  const criticalThreshold = Number(zone.criticalThreshold || STRESS_LOCK_THRESHOLD);
  if (zone.stressScore >= criticalThreshold && !zone.recoveryLocked) {
    zone.recoveryLocked = true;
    zone.lockUntil = new Date(Date.now() + RECOVERY_MINUTES * 60_000).toISOString();
  }

  return zone;
}

export function recommendQuietPaths(zones, currentZoneId) {
  const current = zones.find((z) => z.id === currentZoneId);
  const candidates = zones
    .filter((z) => z.id !== currentZoneId && !z.recoveryLocked)
    .map((z) => {
      const isDirectNeighbor = current?.neighbors?.includes(z.id) ?? false;
      const walkMinutes = isDirectNeighbor ? 2 : 5;
      return {
        zoneId: z.id,
        name: z.name,
        stressScore: z.stressScore,
        occupancy: z.occupancy,
        capacity: z.capacity,
        walkMinutes,
        reason:
          z.stressScore < 45
            ? "Low conservation stress & breezy open sightlines"
            : "Moderate load; open alternative route",
      };
    })
    .sort((a, b) => a.stressScore - b.stressScore || a.walkMinutes - b.walkMinutes);

  return candidates.slice(0, 3);
}
