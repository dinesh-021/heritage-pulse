/**
 * HeritagePulse Real-World On-the-Spot Decision Maker
 * Produces deterministic, sensor-backed operational actions for Authority officers
 * and privacy-safe route/timing advisories for Public Visitors.
 */

import { recommendQuietPaths } from "./stressEngine.js";
import { computeDispersalRoutes } from "./flowSimulator.js";

export function evaluateAdminDecisions(state) {
  const zones = Array.isArray(state.zones) ? state.zones : [];
  const sosAlerts = Array.isArray(state.sosAlerts) ? state.sosAlerts : [];
  const damageReports = Array.isArray(state.damageReports) ? state.damageReports : [];
  const photoSpots = Array.isArray(state.photoSpots) ? state.photoSpots : [];
  const nodes = Array.isArray(state.nodes) ? state.nodes : [];

  const decisions = [];
  const onlineNodes = nodes.filter((n) => n.status === "online").length;
  const confidencePct = nodes.length > 0 ? Math.round((onlineNodes / nodes.length) * 100) : 70;
  const quietest = [...zones]
    .filter((z) => !z.recoveryLocked)
    .sort((a, b) => a.stressScore - b.stressScore)[0] || zones[0];

  // 1. Active Emergency SOS Alerts -> Immediate Security Dispatch
  const openSos = sosAlerts.filter((a) => a.status !== "resolved");
  for (const alert of openSos) {
    const zone = zones.find((z) => z.id === alert.zoneId);
    const routes = computeDispersalRoutes(zones);
    const bestRoute = routes.find((r) => r.fromZoneId === alert.zoneId);
    decisions.push({
      id: `DEC-SOS-${alert.id}`,
      urgency: "critical",
      category: "safety",
      title: `Dispatch Security Team to ${zone?.name || alert.zoneId}`,
      titleTa: `${zone?.nameTa || alert.zoneId} பகுதிக்கு பாதுகாப்பு குழுவை அனுப்பவும்`,
      summary: `Active ${(alert.channel || alert.source || "sos").toUpperCase()} SOS (${alert.status}) from ${alert.visitorName || "Visitor"}. Fastest corridor: ${bestRoute?.assignedExitName || "Nearest Gate"} (${bestRoute?.estimatedMinutes || 3} min).`,
      metricsSnapshot: {
        alertId: alert.id,
        zoneId: alert.zoneId,
        zoneStress: zone?.stressScore ?? null,
        channel: alert.channel || alert.source || "sos",
      },
      actionType: "dispatch_security_sos",
      actionLabel: "Dispatch Security & Open Corridor",
      targetId: alert.id,
      requiresStepUp: false,
      actionPayload: { alertId: alert.id, status: "dispatched" },
    });
  }

  // 2. Fragile / Overstressed Zones -> Recovery Lock + Diversion
  for (const zone of zones) {
    const crit = zone.criticalThreshold || 85;
    const warn = zone.warningThreshold || 75;
    const occPct = Math.round(((zone.occupancy || 0) / Math.max(1, zone.capacity || 1)) * 100);

    if (zone.stressScore >= crit && !zone.recoveryLocked) {
      decisions.push({
        id: `DEC-LOCK-${zone.id}`,
        urgency: "critical",
        category: "conservation",
        title: `Engage 30-min Conservation Recovery Lock: ${zone.name}`,
        titleTa: `பாதுகாப்பு மூடல் அவசியம்: ${zone.nameTa}`,
        summary: `Stress ${zone.stressScore}% >= ${crit}% (${zone.occupancy}/${zone.capacity} visitors, ${zone.humidityPct}% RH, ${zone.co2Ppm} ppm CO2). Divert queue to ${quietest?.name || "Outer Courtyard"}.`,
        metricsSnapshot: {
          zoneId: zone.id,
          stressScore: zone.stressScore,
          occupancyPct: occPct,
          humidityPct: zone.humidityPct,
          co2Ppm: zone.co2Ppm,
        },
        actionType: "engage_recovery_lock",
        actionLabel: "Lock Zone & Divert Visitors",
        targetId: zone.id,
        requiresStepUp: true,
        actionPayload: { zoneId: zone.id, locked: true, divertToZoneId: quietest?.id || null },
      });
    } else if (zone.recoveryLocked && zone.stressScore > 60) {
      decisions.push({
        id: `DEC-COOLDOWN-${zone.id}`,
        urgency: "critical",
        category: "crowd_flow",
        title: `Cooldown Lock Active on ${zone.name} — Divert Inflow`,
        titleTa: `பாதுகாப்பு மூடல் செயல்பாட்டில்: ${zone.nameTa} — கூட்டத்தை மாற்றவும்`,
        summary: `Stress at ${zone.stressScore}% (${zone.occupancy} visitors inside). Keep entry closed until <= 60% and redirect queue to ${quietest?.name || "Outer Courtyard"}.`,
        metricsSnapshot: {
          zoneId: zone.id,
          stressScore: zone.stressScore,
          occupancyPct: occPct,
          recommendedTarget: quietest?.id || null,
        },
        actionType: "activate_dispersal_diversion",
        actionLabel: "Divert Crowd & Dispatch Steward",
        targetId: zone.id,
        requiresStepUp: true,
        actionPayload: { fromZoneId: zone.id, toZoneId: quietest?.id || null },
      });
    } else if (zone.recoveryLocked && zone.stressScore <= 60) {
      decisions.push({
        id: `DEC-UNLOCK-${zone.id}`,
        urgency: "moderate",
        category: "conservation",
        title: `Zone Recovered — Authorize Reopening of ${zone.name}`,
        titleTa: `பகுதி சீரடைந்தது — மீண்டும் திறக்கலாம்: ${zone.nameTa}`,
        summary: `Stress subsided to ${zone.stressScore}% (${zone.humidityPct}% RH, ${zone.co2Ppm} ppm CO2). Safe to reopen at 50% paced entry.`,
        metricsSnapshot: {
          zoneId: zone.id,
          stressScore: zone.stressScore,
          humidityPct: zone.humidityPct,
        },
        actionType: "release_recovery_lock",
        actionLabel: "Release Recovery Lock",
        targetId: zone.id,
        requiresStepUp: true,
        actionPayload: { zoneId: zone.id, locked: false },
      });
    } else if (zone.stressScore >= warn && !zone.recoveryLocked) {
      decisions.push({
        id: `DEC-DIVERT-${zone.id}`,
        urgency: "high",
        category: "crowd_flow",
        title: `Pre-Emptive Gate Diversion from ${zone.name}`,
        titleTa: `கூட்டப் பகிர்வு பரிந்துரை: ${zone.nameTa}`,
        summary: `Approaching warning ceiling (${zone.stressScore}% / ${crit}%). Redirect new arrivals to ${quietest?.name || "Stepwell Pavilion"} (stress ${quietest?.stressScore ?? 20}%) to prevent lock.`,
        metricsSnapshot: {
          zoneId: zone.id,
          stressScore: zone.stressScore,
          occupancyPct: occPct,
          recommendedTarget: quietest?.id || null,
        },
        actionType: "activate_dispersal_diversion",
        actionLabel: "Publish Gate Diversion Notice",
        targetId: zone.id,
        requiresStepUp: true,
        actionPayload: { fromZoneId: zone.id, toZoneId: quietest?.id || null },
      });
    }
  }

  // 3. Congested 90-second Photo Chokepoints -> Advance Queue
  for (const spot of photoSpots) {
    if (Array.isArray(spot.queue) && spot.queue.length >= 2) {
      decisions.push({
        id: `DEC-PHOTO-${spot.id}`,
        urgency: "moderate",
        category: "photo_queue",
        title: `Flush Photo Chokepoint: ${spot.name}`,
        titleTa: `புகைப்பட வரிசை நகர்த்தல்: ${spot.name}`,
        summary: `${spot.queue.length} groups waiting (~${spot.queue.length * 90}s backlog). Advance 90s virtual token and clear walkway.`,
        metricsSnapshot: { spotId: spot.id, waitingCount: spot.queue.length },
        actionType: "advance_photo_queue",
        actionLabel: "Advance Photo Queue",
        targetId: spot.id,
        requiresStepUp: false,
        actionPayload: { spotId: spot.id },
      });
    }
  }

  // 4. Open High-Severity Structural Damage Reports -> Assign Crew
  const highReports = damageReports.filter((r) => r.status === "open" && r.severity === "high");
  for (const report of highReports) {
    decisions.push({
      id: `DEC-DMG-${report.id}`,
      urgency: "high",
      category: "maintenance",
      title: `Assign Structural Triage Crew (${report.zoneId})`,
      titleTa: `பாதுகாப்பு மற்றும் பராமரிப்பு குழு நியமனம் (${report.zoneId})`,
      summary: `High-severity ${report.category} reported (${report.reportCount}x): "${report.description.slice(0, 72)}"`,
      metricsSnapshot: { reportId: report.id, zoneId: report.zoneId, reportCount: report.reportCount },
      actionType: "assign_maintenance_triage",
      actionLabel: "Assign Conservation Crew",
      targetId: report.id,
      requiresStepUp: false,
      actionPayload: { reportId: report.id, assignedTo: "Conservation Structural Unit" },
    });
  }

  // 5. Healthy Baseline Fallback
  if (decisions.length === 0) {
    decisions.push({
      id: "DEC-OPTIMAL-01",
      urgency: "normal",
      category: "crowd_flow",
      title: "Monument Operating Within Heritage Stress Budget",
      titleTa: "நினைவுச்சின்னம் பாதுகாப்பான வரம்பிற்குள் செயல்படுகிறது",
      summary: `All ${zones.length} micro-zones below warning thresholds. Recommended focus: maintain passive ventilation and rotate audio guides.`,
      metricsSnapshot: { onlineNodes, totalNodes: nodes.length, quietestZone: quietest?.id },
      actionType: "log_status_check",
      actionLabel: "Log Inspection Verified",
      targetId: state.site?.id || "brihad-heritage-01",
      requiresStepUp: false,
      actionPayload: { verified: true },
    });
  }

  const hasCritical = decisions.some((d) => d.urgency === "critical");
  const hasHigh = decisions.some((d) => d.urgency === "high");

  return {
    generatedAt: new Date().toISOString(),
    overallStatus: hasCritical ? "critical" : hasHigh ? "elevated" : "optimal",
    confidencePct,
    activeAlertsCount: openSos.length,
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
  if (distanceKm <= 0.12) {
    return { distanceKm: Number(distanceKm.toFixed(2)), mode: "on_site", label: "Walk", minutes: 2, distanceLabel: distRounded };
  }
  if (distanceKm <= 1.8) {
    return {
      distanceKm: Number(distanceKm.toFixed(2)),
      mode: "walk",
      label: "Walk",
      minutes: Math.max(2, Math.round((distanceKm / 4.8) * 60)),
      distanceLabel: distRounded,
    };
  }
  if (distanceKm <= 35) {
    return {
      distanceKm: Number(distanceKm.toFixed(2)),
      mode: "transit",
      label: "Auto / Transit",
      minutes: Math.max(6, Math.round((distanceKm / 28) * 60) + 4),
      distanceLabel: distRounded,
    };
  }
  return {
    distanceKm: Number(distanceKm.toFixed(1)),
    mode: "highway",
    label: "Drive / Rail",
    minutes: Math.max(45, Math.round((distanceKm / 55) * 60) + 15),
    distanceLabel: distRounded,
  };
}

function formatClock(totalMinutes) {
  const m = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(m / 60)).padStart(2, "0");
  const mm = String(m % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

function analyzeTimeWindow(hour, minute) {
  const h = Number(hour) + Number(minute) / 60;
  if (h < 6 || h >= 20.5) {
    return {
      phase: "night_closed",
      label: "Sanctum After Hours (Opens 06:00)",
      labelTa: "நடை சாத்திய நேரம் (காலை 06:00-க்கு திறக்கும்)",
      isOpen: false,
      solarAdvisory: "Interior chambers closed for night conservation; schedule dining, hotel check-in, or plan 06:30 morning entry.",
    };
  }
  if (h < 9.5) {
    return {
      phase: "early_morning",
      label: "Cool Morning Sunrise Window",
      labelTa: "காலை குளிர் & அமைதியான நேரம்",
      isOpen: true,
      solarAdvisory: "Cool granite surfaces & lower heat; Inner Sanctum is clearest before 09:00 AM.",
    };
  }
  if (h < 11.5) {
    return {
      phase: "mid_morning",
      label: "Peak Morning Tourism Window",
      labelTa: "காலை சுற்றுலா உச்ச நேரம்",
      isOpen: true,
      solarAdvisory: "Sanctum footfall climbs rapidly; shaded corridors and north ramp offer smoother flow.",
    };
  }
  if (h < 15.5) {
    return {
      phase: "midday_heat",
      label: "Midday Courtyard Heat Window",
      labelTa: "மதிய வெயில் நேரம் — நிழல் பகுதி சிறந்தது",
      isOpen: true,
      solarAdvisory: "Direct granite glare outdoors — prioritize sheltered Stepwell/Fresco halls and midday lunch or rest.",
    };
  }
  if (h < 18.5) {
    return {
      phase: "golden_hour",
      label: "Golden Hour Breezy Window",
      labelTa: "மாலை இளவெயில் & தென்றல் நேரம்",
      isOpen: true,
      solarAdvisory: "Lower heat & long western shadows — ideal for Nandi Courtyard, Gopuram photos, and Artisan walk.",
    };
  }
  return {
    phase: "evening_closing",
    label: "Evening Closing Window",
    labelTa: "மாலை நிறைவு நேரம்",
    isOpen: true,
    solarAdvisory: "Closing gates approach after 20:00 — prioritize quick outer stops or evening dining/artisan bazaar.",
  };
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
  const rawActivities = Array.isArray(ctx.activities) ? ctx.activities : [];
  const activities = rawActivities.filter((a) => a && a.status !== "completed" && a.status !== "cancelled");

  const timeCtx = analyzeTimeWindow(localHour, localMinute);
  const lockedZones = zones.filter((z) => z.recoveryLocked);
  const maxTemp = Math.max(28, ...zones.map((z) => z.temperatureC || 29));

  const rankedZones = zones.map((z) => {
    const distKm = userLat != null && z.coords ? haversineKm(userLat, userLng, z.coords.lat, z.coords.lng) : null;
    const travel = estimateTravel(distKm);
    let score = z.stressScore + (z.recoveryLocked ? 200 : 0);
    if (timeCtx.phase === "midday_heat") {
      score += z.sheltered ? -14 : 18;
    } else if (timeCtx.phase === "early_morning" && z.id === "inner-sanctum" && z.stressScore < 85) {
      score -= 12;
    } else if (timeCtx.phase === "golden_hour" && !z.sheltered) {
      score -= 8;
    } else if (timeCtx.phase === "evening_closing" && (z.id === "main-gopuram" || z.id === "nandi-courtyard")) {
      score -= 10;
    }
    if ((accessNeeds === "wheelchair" || accessNeeds === "senior") && (z.exitGate?.id === "EXIT-NORTH" || z.sheltered)) {
      score -= 10;
    }
    if (travel.distanceKm != null) {
      score += Math.min(25, travel.minutes * 0.6);
    }
    return { z, score, travel };
  }).sort((a, b) => a.score - b.score);

  const bestEntry = rankedZones.find((r) => !r.z.recoveryLocked) || rankedZones[0] || null;
  const bestZone = bestEntry?.z || zones[0] || null;
  const secondZone = rankedZones.find((r) => !r.z.recoveryLocked && r.z.id !== bestZone?.id)?.z || null;
  const busiest = [...zones].sort((a, b) => b.stressScore - a.stressScore)[0];
  const quietPaths = bestZone ? recommendQuietPaths(zones, busiest?.id || bestZone.id) : [];

  const monumentChoices = monuments.map((m) => {
    const dKm = userLat != null ? haversineKm(userLat, userLng, m.lat, m.lng) : null;
    const tr = estimateTravel(dKm);
    return {
      id: m.id,
      name: m.name,
      city: m.city,
      lat: m.lat,
      lng: m.lng,
      entryFeeInr: m.entryFeeInr,
      ...tr,
    };
  }).sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));

  // Build real-life time-slotted itinerary uniting transit, heritage zone & assigned activities
  const schedule = [];
  let cursor = startClockMin;
  const travelMins = bestEntry?.travel?.minutes || 0;
  if (userLat != null && travelMins > 2 && bestZone) {
    schedule.push({
      id: "STEP-TRANSIT",
      kind: "transit",
      title: `Travel from ${locationLabel} -> ${bestZone.exitGate?.name || bestZone.name}`,
      subtitle: `${bestEntry.travel.distanceLabel} via ${bestEntry.travel.label}`,
      startTime: formatClock(cursor),
      endTime: formatClock(cursor + travelMins),
      durationMin: travelMins,
      zoneId: bestZone.id,
    });
    cursor += travelMins;
  }

  const beforeActs = activities.filter((a) => a.preferredPeriod === "before_visit");
  const midActs = activities.filter((a) => a.preferredPeriod === "mid_break" || a.preferredPeriod === "flexible" || !a.preferredPeriod);
  const afterActs = activities.filter((a) => a.preferredPeriod === "after_visit");

  for (const act of beforeActs) {
    const dur = Math.max(10, Math.min(180, Number(act.durationMin || 25)));
    schedule.push({
      id: act.id,
      kind: "activity",
      category: act.category || "custom",
      title: act.title,
      subtitle: act.locationName || act.notes || "Pre-visit assigned activity",
      startTime: formatClock(cursor),
      endTime: formatClock(cursor + dur),
      durationMin: dur,
      zoneId: act.zoneId || null,
    });
    cursor += dur;
  }

  const totalActMins = activities.reduce((sum, a) => sum + Math.max(10, Math.min(180, Number(a.durationMin || 25))), 0);
  const remainingForHeritage = Math.max(0, availableMinutes - travelMins - totalActMins);

  if (bestZone && timeCtx.isOpen && remainingForHeritage >= 10) {
    const firstSlot = Math.min(35, Math.max(15, secondZone && remainingForHeritage >= 45 ? Math.round(remainingForHeritage * 0.55) : remainingForHeritage));
    schedule.push({
      id: `STEP-ZONE-${bestZone.id}`,
      kind: "heritage_zone",
      title: `Visit ${bestZone.name} (${bestZone.stressScore}% stress)`,
      subtitle: `Enter via ${bestZone.exitGate?.name || "Main Gate"} · ${bestZone.sheltered ? "Shaded relief" : "Open air"}`,
      startTime: formatClock(cursor),
      endTime: formatClock(cursor + firstSlot),
      durationMin: firstSlot,
      zoneId: bestZone.id,
    });
    cursor += firstSlot;

    for (const act of midActs) {
      const dur = Math.max(10, Math.min(180, Number(act.durationMin || 25)));
      schedule.push({
        id: act.id,
        kind: "activity",
        category: act.category || "custom",
        title: act.title,
        subtitle: act.locationName || act.notes || "Assigned itinerary activity",
        startTime: formatClock(cursor),
        endTime: formatClock(cursor + dur),
        durationMin: dur,
        zoneId: act.zoneId || null,
      });
      cursor += dur;
    }

    const leftForSecond = startClockMin + availableMinutes - cursor;
    if (secondZone && leftForSecond >= 15) {
      const secSlot = Math.min(30, leftForSecond);
      schedule.push({
        id: `STEP-ZONE-${secondZone.id}`,
        kind: "heritage_zone",
        title: `Continue to ${secondZone.name} (${secondZone.stressScore}% stress)`,
        subtitle: `Low-crowd follow-up stop · ~${Math.max(1, Math.round(secondZone.stressScore / 15))} min wait`,
        startTime: formatClock(cursor),
        endTime: formatClock(cursor + secSlot),
        durationMin: secSlot,
        zoneId: secondZone.id,
      });
      cursor += secSlot;
    }
  } else {
    for (const act of midActs) {
      const dur = Math.max(10, Math.min(180, Number(act.durationMin || 25)));
      schedule.push({
        id: act.id,
        kind: "activity",
        category: act.category || "custom",
        title: act.title,
        subtitle: act.locationName || act.notes || "Assigned off-peak activity",
        startTime: formatClock(cursor),
        endTime: formatClock(cursor + dur),
        durationMin: dur,
        zoneId: act.zoneId || null,
      });
      cursor += dur;
    }
  }

  for (const act of afterActs) {
    const dur = Math.max(10, Math.min(180, Number(act.durationMin || 25)));
    schedule.push({
      id: act.id,
      kind: "activity",
      category: act.category || "custom",
      title: act.title,
      subtitle: act.locationName || act.notes || "Post-visit assigned activity",
      startTime: formatClock(cursor),
      endTime: formatClock(cursor + dur),
      durationMin: dur,
      zoneId: act.zoneId || null,
    });
    cursor += dur;
  }

  const advisories = [];

  if (bestZone) {
    const distBit = bestEntry?.travel?.distanceKm != null
      ? `${bestEntry.travel.distanceLabel} (~${bestEntry.travel.minutes} min ${bestEntry.travel.label}) from your chosen point. `
      : "";
    advisories.push({
      id: "VIS-BEST-ZONE",
      type: "recommended_route",
      priority: timeCtx.isOpen ? "positive" : "warning",
      title: timeCtx.isOpen
        ? `Best Spot Right Now (${formatClock(startClockMin)}): ${bestZone.name}`
        : `Sanctum Closed (${formatClock(startClockMin)}) — Plan ${bestZone.name} at 06:00`,
      titleTa: `தற்போதைய சிறந்த இடம்: ${bestZone.nameTa}`,
      detail: `${distBit}${bestZone.occupancy}/${bestZone.capacity} visitors (${bestZone.stressScore}% stress). ${timeCtx.solarAdvisory}`,
      detailTa: `${bestZone.occupancy}/${bestZone.capacity} பார்வையாளர்கள். ${timeCtx.labelTa}.`,
      targetZoneId: bestZone.id,
      coords: bestZone.coords || null,
    });
  }

  if (remainingForHeritage < 15 && userLat != null) {
    advisories.push({
      id: "VIS-TIME-TIGHT",
      type: "time_budget",
      priority: "warning",
      title: `Tight Time Window (${availableMinutes} min total)`,
      titleTa: "குறைந்த நேர வரம்பு",
      detail: `Transit (${travelMins} min) + assigned activities (${totalActMins} min) leaves ${remainingForHeritage} min inside the monument. Consider extending window or trimming stops.`,
      targetZoneId: bestZone?.id || null,
      coords: bestZone?.coords || null,
    });
  }

  if (lockedZones.length > 0) {
    const names = lockedZones.map((z) => z.name).join(", ");
    advisories.push({
      id: "VIS-COOLDOWN",
      type: "preservation_pause",
      priority: "warning",
      title: `Preservation Cooldown Active: ${names}`,
      titleTa: `பாதுகாப்பு ஓய்வு நேரம்: ${lockedZones.map((z) => z.nameTa).join(", ")}`,
      detail: `Temporarily paused to let granite walls and indoor air recover. Follow map markers to quiet zones instead.`,
      detailTa: `கல் சுவர்களின் வெப்பம் மற்றும் ஈரப்பதம் குறைய தற்காலிக ஓய்வு. அமைதியான மண்டலங்களுக்குச் செல்லவும்.`,
      targetZoneId: bestZone?.id || lockedZones[0].id,
      coords: bestZone?.coords || null,
    });
  }

  if (maxTemp >= 33 || timeCtx.phase === "midday_heat") {
    advisories.push({
      id: "VIS-HEAT",
      type: "climate_comfort",
      priority: "info",
      title: `${timeCtx.label} (${maxTemp.toFixed(1)}°C) — Shaded Path Advised`,
      titleTa: `வெயில் எச்சரிக்கை (${maxTemp.toFixed(1)}°C) — நிழல் வழி சிறந்தது`,
      detail: "Prefer covered Mandapam corridors & Stepwell Pavilion micro-climate (-3°C cooler).",
      detailTa: "மண்டப நிழல் பாதைகள் மற்றும் படிக்கிணறு குளிர் பகுதியைப் பயன்படுத்தவும்.",
      targetZoneId: "stepwell-pavilion",
      coords: zones.find((z) => z.id === "stepwell-pavilion")?.coords || bestZone?.coords || null,
    });
  }

  return {
    generatedAt: new Date().toISOString(),
    analysisContext: {
      localTime: formatClock(startClockMin),
      timePhase: timeCtx.phase,
      timeLabel: timeCtx.label,
      timeLabelTa: timeCtx.labelTa,
      isOpen: timeCtx.isOpen,
      availableMinutes,
      locationLabel,
      phoneLocation: userLat != null ? { lat: userLat, lng: userLng } : null,
      travelMode: bestEntry?.travel?.mode || "on_site",
      travelLabel: bestEntry?.travel?.label || "Walk",
      travelMinutes: travelMins,
      distanceKm: bestEntry?.travel?.distanceKm ?? null,
      distanceLabel: bestEntry?.travel?.distanceLabel || "On campus",
      assignedActivitiesMinutes: totalActMins,
      heritageExplorationMinutes: remainingForHeritage,
      feasible: remainingForHeritage >= 15 || activities.length > 0,
      accessibilityApplied: accessNeeds !== "none" ? accessNeeds : null,
    },
    bestZoneNow: bestZone
      ? {
          id: bestZone.id,
          name: bestZone.name,
          nameTa: bestZone.nameTa,
          stressScore: bestZone.stressScore,
          estimatedWaitMinutes: Math.max(0, Math.round(bestZone.stressScore / 15)),
          distanceKm: bestEntry?.travel?.distanceKm ?? null,
          travelMinutes: travelMins,
          exitGate: bestZone.exitGate,
          coords: bestZone.coords,
        }
      : null,
    monumentChoices,
    recommendedSchedule: schedule,
    avoidZones: [...lockedZones, ...(busiest && busiest.stressScore >= 75 ? [busiest] : [])]
      .filter((v, i, arr) => arr.findIndex((x) => x.id === v.id) === i)
      .map((z) => ({
        id: z.id,
        name: z.name,
        stressScore: z.stressScore,
        recoveryLocked: Boolean(z.recoveryLocked),
      })),
    recommendedExitGate: quietPaths[0]?.exitGate || bestZone?.exitGate || null,
    advisories,
  };
}
