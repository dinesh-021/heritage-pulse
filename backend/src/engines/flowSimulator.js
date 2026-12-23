/**
 * Festival "What-If" Flow Simulator & Dispersal-Balanced Exit Router
 * Predicts corridor bottlenecks from rain-shelter surges, gate closures,
 * and processions, and balances emergency evacuation across multiple exits.
 */

export function simulateFestivalFlow(zones, options = {}) {
  const {
    crowdMultiplier = 1.0,
    rainRush = false,
    closeEastGate = false,
    festivalProcession = false,
    vipMovement = false,
    capacityOverrides = {},
    steps = 6,
  } = options;

  const working = zones.map((z) => ({
    id: z.id,
    name: z.name,
    capacity: Math.max(5, Number(capacityOverrides[z.id] ?? z.capacity)),
    sheltered: z.sheltered,
    occupancy: Math.round(z.occupancy * crowdMultiplier),
  }));

  const byId = Object.fromEntries(working.map((z) => [z.id, z]));
  const timeline = [];
  const peakRisks = new Set();

  for (let step = 1; step <= steps; step++) {
    // 1. Outdoor -> sheltered rush when heavy rain hits suddenly
    if (rainRush) {
      const outdoor = working.filter((z) => !z.sheltered);
      const shelters = working.filter((z) => z.sheltered && !(closeEastGate && z.id === "fresco-hall"));
      for (const src of outdoor) {
        const movers = Math.round(src.occupancy * 0.24);
        src.occupancy = Math.max(0, src.occupancy - movers);
        const share = Math.round(movers / Math.max(1, shelters.length));
        for (const dst of shelters) {
          dst.occupancy += share;
        }
      }
    }

    // 2. East exit closure diverts Fresco Hall overflow into Inner Sanctum & Stepwell
    if (closeEastGate && byId["fresco-hall"]) {
      const diverted = Math.round(byId["fresco-hall"].occupancy * 0.2);
      byId["fresco-hall"].occupancy = Math.max(0, byId["fresco-hall"].occupancy - diverted);
      if (byId["stepwell-pavilion"]) byId["stepwell-pavilion"].occupancy += Math.ceil(diverted * 0.6);
      if (byId["inner-sanctum"]) byId["inner-sanctum"].occupancy += Math.floor(diverted * 0.4);
    }

    // 3. Procession slows courtyard egress, compounding Nandi Courtyard density
    if (festivalProcession && byId["nandi-courtyard"]) {
      byId["nandi-courtyard"].occupancy += Math.round(12 * crowdMultiplier);
    }

    // 4. VIP escort temporarily holds Main Gopuram corridor & increases gate queuing
    if (vipMovement && byId["main-gopuram"]) {
      byId["main-gopuram"].occupancy += Math.round(14 * crowdMultiplier);
    }

    const snapshots = working.map((z) => {
      const utilizationPct = Math.round((z.occupancy / Math.max(1, z.capacity)) * 100);
      const risk =
        utilizationPct >= 100 ? "crush_critical" : utilizationPct >= 80 ? "bottleneck" : "normal";
      if (risk !== "normal") peakRisks.add(z.name);
      return {
        zoneId: z.id,
        name: z.name,
        occupancy: z.occupancy,
        capacity: z.capacity,
        utilizationPct,
        risk,
      };
    });

    timeline.push({
      minute: step * 10,
      zones: snapshots,
    });
  }

  const recommendations = [];
  if (rainRush) {
    recommendations.push("Deploy pop-up rain canopies in Nandi Courtyard to prevent indoor sanctum rush.");
  }
  if (closeEastGate) {
    recommendations.push("Open South Stepwell Gate as 2-way relief exit and place one-way stanchions at Fresco Hall.");
  }
  if (festivalProcession) {
    recommendations.push("Hold incoming Main Gopuram slot wave for 20 mins during Nandi Courtyard procession.");
  }
  if (recommendations.length === 0 && peakRisks.size === 0) {
    recommendations.push("Flow stays within safe structural & pedestrian limits across the 60-minute horizon.");
  }

  return {
    scenariosActive: { crowdMultiplier, rainRush, closeEastGate, festivalProcession },
    bottleneckZones: Array.from(peakRisks),
    recommendations,
    timeline,
  };
}

export function computeDispersalRoutes(zones, closedExitIds = []) {
  const exits = zones
    .filter((z) => z.exitGate && !closedExitIds.includes(z.exitGate.id))
    .map((z) => ({
      exitId: z.exitGate.id,
      exitName: z.exitGate.name,
      zoneId: z.id,
      widthMeters: z.exitGate.widthMeters,
      coords: z.coords,
      assignedLoad: z.occupancy,
    }));

  if (exits.length === 0) return [];

  return zones.map((zone) => {
    if (zone.exitGate && !closedExitIds.includes(zone.exitGate.id)) {
      return {
        fromZoneId: zone.id,
        fromZoneName: zone.name,
        peopleCount: zone.occupancy,
        assignedExitId: zone.exitGate.id,
        assignedExitName: zone.exitGate.name,
        estimatedClearMinutes: Math.max(1, Math.ceil(zone.occupancy / (zone.exitGate.widthMeters * 10))),
        routeHint: `Direct exit via ${zone.exitGate.name}`,
      };
    }

    // Score each exit by current assigned crowd divided by physical gate width
    const ranked = [...exits].sort((a, b) => {
      const scoreA = a.assignedLoad / a.widthMeters;
      const scoreB = b.assignedLoad / b.widthMeters;
      return scoreA - scoreB;
    });

    const chosen = ranked[0];
    chosen.assignedLoad += zone.occupancy;

    return {
      fromZoneId: zone.id,
      fromZoneName: zone.name,
      peopleCount: zone.occupancy,
      assignedExitId: chosen.exitId,
      assignedExitName: chosen.exitName,
      estimatedClearMinutes: Math.max(2, Math.ceil(chosen.assignedLoad / (chosen.widthMeters * 10))),
      routeHint: `Dispersal-balanced path -> ${chosen.exitName} (${chosen.widthMeters}m wide)`,
    };
  });
}
