import React, { useEffect, useState } from "react";
import { Lock, Unlock, RotateCcw, Zap } from "lucide-react";

const OPS_TABS = [
  { id: "twin", label: "Live Site Twin" },
  { id: "simulator", label: "Surge Simulator & Evacuation" },
  { id: "dispatch", label: "SOS & Maintenance Log" },
];

function nodeColor(zone) {
  if (zone.recoveryLocked || zone.stressScore >= 85) return "#BE123C";
  if (zone.stressScore >= 60) return "#B45309";
  return "#15803D";
}

export default function OpsCommandCenter({ state, onRefresh }) {
  const zones = state?.zones || [];
  const [opsTab, setOpsTab] = useState("twin");
  const [selectedId, setSelectedId] = useState(zones[2]?.id || "inner-sanctum");

  const [rainRush, setRainRush] = useState(true);
  const [closeEastGate, setCloseEastGate] = useState(false);
  const [festivalProcession, setFestivalProcession] = useState(false);
  const [crowdMultiplier, setCrowdMultiplier] = useState(1.4);
  const [simResult, setSimResult] = useState(null);
  const [dispersal, setDispersal] = useState([]);
  const [closedExits, setClosedExits] = useState([]);

  const selectedZone = zones.find((z) => z.id === selectedId) || zones[0];

  async function runSimulation() {
    const res = await fetch("/api/simulate/flow", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rainRush, closeEastGate, festivalProcession, crowdMultiplier }),
    });
    setSimResult(await res.json());
  }

  async function loadDispersal(closedList = closedExits) {
    const res = await fetch(`/api/evacuation/dispersal?closed=${closedList.join(",")}`);
    const data = await res.json();
    setDispersal(data.routes || []);
  }

  useEffect(() => {
    runSimulation();
    loadDispersal();
  }, [rainRush, closeEastGate, festivalProcession, crowdMultiplier, state]);

  async function toggleRecoveryLock(zone) {
    await fetch(`/api/zones/${zone.id}/recovery-lock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locked: !zone.recoveryLocked }),
    });
    onRefresh();
  }

  async function simulateSensorSpike(zoneId) {
    await fetch("/api/telemetry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        zoneId,
        occupancy: 46,
        humidityPct: 86,
        co2Ppm: 1480,
        noiseDb: 84,
        vibrationG: 0.13,
      }),
    });
    onRefresh();
  }

  async function resolveSos(id) {
    await fetch(`/api/sos/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "resolved" }),
    });
    onRefresh();
  }

  async function resolveDamage(id) {
    await fetch(`/api/damage-reports/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "resolved" }),
    });
    onRefresh();
  }

  async function handleResetDemo() {
    await fetch("/api/reset", { method: "POST" });
    onRefresh();
  }

  function toggleClosedExit(exitId) {
    const next = closedExits.includes(exitId)
      ? closedExits.filter((x) => x !== exitId)
      : [...closedExits, exitId];
    setClosedExits(next);
    loadDispersal(next);
  }

  const totalVisitors = zones.reduce((acc, z) => acc + (z.occupancy || 0), 0);
  const peakStress = zones.length ? Math.max(...zones.map((z) => z.stressScore)) : 0;
  const lockedCount = zones.filter((z) => z.recoveryLocked).length;
  const openIncidents =
    (state?.sosAlerts || []).filter((a) => a.status !== "resolved").length +
    (state?.damageReports || []).filter((d) => d.status !== "resolved").length;

  return (
    <div className="space-y-6">
      {/* Executive KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-stone-200/90 rounded-xl p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-xs text-stone-500">Active Complex Occupancy</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-stone-900 mt-1">
            {totalVisitors}
          </p>
        </div>
        <div className="bg-white border border-stone-200/90 rounded-xl p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-xs text-stone-500">Peak Zone Fatigue</p>
          <p className={`text-2xl font-semibold font-mono tabular-nums mt-1 ${peakStress >= 85 ? "text-rose-700" : "text-stone-900"}`}>
            {peakStress}%
          </p>
        </div>
        <div className="bg-white border border-stone-200/90 rounded-xl p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-xs text-stone-500">Recovery Locks Active</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-stone-900 mt-1">
            {lockedCount}
          </p>
        </div>
        <div className="bg-white border border-stone-200/90 rounded-xl p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex items-center justify-between">
          <div>
            <p className="text-xs text-stone-500">Open Alerts & Tickets</p>
            <p className="text-2xl font-semibold font-mono tabular-nums text-stone-900 mt-1">
              {openIncidents}
            </p>
          </div>
          <button
            onClick={handleResetDemo}
            title="Reset sample telemetry"
            className="p-2 rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-50 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Console Sub-Tabs */}
      <div className="border-b border-stone-200 flex overflow-x-auto gap-6">
        {OPS_TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setOpsTab(t.id)}
            className={`pb-3 text-sm font-medium border-b-2 whitespace-nowrap transition cursor-pointer ${
              opsTab === t.id
                ? "border-stone-900 text-stone-900"
                : "border-transparent text-stone-500 hover:text-stone-800"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: LIVE SITE TWIN */}
      {opsTab === "twin" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-stone-200/90 rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-serif text-lg font-semibold text-stone-900">
                  Micro-Zone Conservation Topology
                </h3>
                <p className="text-xs text-stone-500">Select any zone node to inspect live ESP32 sensor telemetry.</p>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-stone-500">
                <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-700" /> Safe</span>
                <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-700" /> Elevated</span>
                <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-rose-700" /> Locked</span>
              </div>
            </div>

            <svg viewBox="0 0 100 100" className="w-full h-72 rounded-lg border border-stone-200 bg-[#FAF8F3]">
              <defs>
                <pattern id="opsPlanGrid" width="10" height="10" patternUnits="userSpaceOnUse">
                  <path d="M 10 0 L 0 0 0 10" fill="none" stroke="#EAE6DD" strokeWidth="0.4" />
                </pattern>
              </defs>
              <rect width="100" height="100" fill="url(#opsPlanGrid)" />
              {/* Perimeter Wall */}
              <rect x="8" y="14" width="84" height="78" fill="none" stroke="#D6D3CD" strokeWidth="0.9" strokeDasharray="2 1" />

              {/* Corridors */}
              <line x1="18" y1="50" x2="46" y2="50" stroke="#A8A29E" strokeWidth="1.2" />
              <line x1="46" y1="50" x2="76" y2="34" stroke="#A8A29E" strokeWidth="1.2" />
              <line x1="46" y1="50" x2="74" y2="74" stroke="#A8A29E" strokeWidth="1.2" />
              <line x1="46" y1="50" x2="46" y2="82" stroke="#A8A29E" strokeWidth="1.2" />
              <line x1="46" y1="82" x2="74" y2="74" stroke="#A8A29E" strokeWidth="1.2" />

              {zones.map((z) => {
                const color = nodeColor(z);
                const isSelected = z.id === selectedZone?.id;
                return (
                  <g
                    key={z.id}
                    onClick={() => setSelectedId(z.id)}
                    className="cursor-pointer"
                  >
                    {isSelected && (
                      <circle cx={z.coords.x} cy={z.coords.y} r="11.5" fill="none" stroke="#1C1917" strokeWidth="0.9" strokeDasharray="1.5 1" />
                    )}
                    <circle cx={z.coords.x} cy={z.coords.y} r="8.2" fill="#FFFFFF" stroke={color} strokeWidth="2" />
                    <text
                      x={z.coords.x}
                      y={z.coords.y + 1.3}
                      textAnchor="middle"
                      fontSize="3.8"
                      fill={color}
                      fontWeight="600"
                      fontFamily="monospace"
                    >
                      {z.stressScore}%
                    </text>
                    <text x={z.coords.x} y={z.coords.y - 10.5} textAnchor="middle" fontSize="3.2" fill="#44403C" fontWeight="500">
                      {z.name.split(" ").slice(0, 2).join(" ")}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Zone Inspector Panel */}
          {selectedZone && (
            <div className="lg:col-span-5 bg-white border border-stone-200/90 rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-mono text-stone-500">{selectedZone.nodeId}</p>
                    <h3 className="font-serif text-xl font-semibold text-stone-900">{selectedZone.name}</h3>
                  </div>
                  <span
                    className="px-2.5 py-1 rounded-full text-xs font-mono font-semibold"
                    style={{
                      backgroundColor: `${nodeColor(selectedZone)}15`,
                      color: nodeColor(selectedZone),
                    }}
                  >
                    {selectedZone.stressScore}% Stress
                  </span>
                </div>

                <div>
                  <div className="flex justify-between text-xs text-stone-600 mb-1">
                    <span>Occupancy Load</span>
                    <span className="font-mono tabular-nums">
                      {selectedZone.occupancy} / {selectedZone.capacity}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-stone-100 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.min(100, Math.round((selectedZone.occupancy / selectedZone.capacity) * 100))}%`,
                        backgroundColor: nodeColor(selectedZone),
                      }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5 pt-1">
                  {[
                    ["Temp", `${selectedZone.temperatureC}°C`],
                    ["Humidity", `${selectedZone.humidityPct}%`],
                    ["CO₂", `${selectedZone.co2Ppm} ppm`],
                    ["Acoustic", `${selectedZone.noiseDb} dB`],
                    ["Vibration", `${selectedZone.vibrationG} g`],
                    ["Shelter", selectedZone.sheltered ? "Indoor" : "Open Air"],
                  ].map(([label, val]) => (
                    <div key={label} className="rounded-lg bg-stone-50 border border-stone-200/80 p-2.5">
                      <div className="text-[11px] text-stone-500">{label}</div>
                      <div className="text-xs font-mono font-semibold text-stone-900 mt-0.5 tabular-nums">
                        {val}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-stone-100 flex gap-2.5">
                <button
                  onClick={() => toggleRecoveryLock(selectedZone)}
                  className={`flex-1 py-2 rounded-lg text-xs font-medium border inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                    selectedZone.recoveryLocked
                      ? "bg-rose-50 border-rose-300 text-rose-800"
                      : "bg-stone-900 border-stone-900 text-white hover:bg-stone-800"
                  }`}
                >
                  {selectedZone.recoveryLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                  {selectedZone.recoveryLocked ? "Release Recovery Lock" : "Engage Recovery Lock"}
                </button>
                <button
                  onClick={() => simulateSensorSpike(selectedZone.id)}
                  className="px-3 py-2 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-medium text-stone-700 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-700" />
                  Spike Test
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: WHAT-IF SURGE SIMULATOR & DISPERSAL EVACUATION */}
      {opsTab === "simulator" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-stone-200/90 rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <h3 className="font-serif text-lg font-semibold text-stone-900">
              Festival What-If Scenario Controls
            </h3>
            <div className="space-y-2 text-xs">
              <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-stone-200 bg-stone-50/50 cursor-pointer">
                <input type="checkbox" checked={rainRush} onChange={(e) => setRainRush(e.target.checked)} className="accent-stone-900" />
                <span>Sudden Heavy Rain (Outdoor-to-Shelter Rush)</span>
              </label>
              <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-stone-200 bg-stone-50/50 cursor-pointer">
                <input type="checkbox" checked={closeEastGate} onChange={(e) => setCloseEastGate(e.target.checked)} className="accent-stone-900" />
                <span>Close East Garden Exit</span>
              </label>
              <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-stone-200 bg-stone-50/50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={festivalProcession}
                  onChange={(e) => setFestivalProcession(e.target.checked)}
                  className="accent-stone-900"
                />
                <span>Festival Procession Bottleneck</span>
              </label>
            </div>

            <div className="pt-1 space-y-1">
              <div className="flex justify-between text-xs text-stone-600">
                <span>Incoming Crowd Multiplier</span>
                <span className="font-mono font-semibold text-stone-900">{crowdMultiplier.toFixed(1)}×</span>
              </div>
              <input
                type="range"
                min="1"
                max="2.2"
                step="0.1"
                value={crowdMultiplier}
                onChange={(e) => setCrowdMultiplier(Number(e.target.value))}
                className="w-full accent-stone-900"
              />
            </div>

            {simResult && (
              <div className="pt-3 border-t border-stone-100 space-y-2.5">
                <div className="text-xs">
                  <span className="text-stone-500">Predicted Bottlenecks: </span>
                  <span className="font-semibold text-rose-700">
                    {simResult.bottleneckZones.length ? simResult.bottleneckZones.join(", ") : "None"}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {simResult.timeline.map((step) => {
                    const peak = Math.max(...step.zones.map((z) => z.utilizationPct));
                    return (
                      <div key={step.minute} className="flex items-center gap-2.5 text-xs">
                        <span className="w-12 font-mono text-stone-500 tabular-nums">T+{step.minute}m</span>
                        <div className="flex-1 h-2 bg-stone-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${peak >= 100 ? "bg-rose-600" : peak >= 80 ? "bg-amber-600" : "bg-emerald-600"}`}
                            style={{ width: `${Math.min(100, peak)}%` }}
                          />
                        </div>
                        <span className="w-10 text-right font-mono tabular-nums font-medium text-stone-800">
                          {peak}%
                        </span>
                      </div>
                    );
                  })}
                </div>
                <ul className="space-y-1 text-xs text-stone-600 list-disc pl-4 pt-1">
                  {simResult.recommendations.map((rec, i) => (
                    <li key={i}>{rec}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 bg-white border border-stone-200/90 rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-serif text-lg font-semibold text-stone-900">
                  Dispersal-Balanced Multi-Exit Matrix
                </h3>
                <p className="text-xs text-stone-500">Balances evacuees across open gate widths to prevent exit crushes.</p>
              </div>
              <div className="flex gap-1.5">
                {["EXIT-EAST", "EXIT-SOUTH"].map((ex) => (
                  <button
                    key={ex}
                    onClick={() => toggleClosedExit(ex)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium border cursor-pointer ${
                      closedExits.includes(ex)
                        ? "bg-rose-50 border-rose-300 text-rose-800"
                        : "bg-stone-50 border-stone-200 text-stone-700"
                    }`}
                  >
                    {closedExits.includes(ex) ? `Reopen ${ex}` : `Simulate Close ${ex}`}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-stone-200 text-stone-500">
                    <th className="py-2 font-medium">Origin Zone</th>
                    <th className="py-2 font-medium">Assigned Dispersal Gate</th>
                    <th className="py-2 font-medium text-right">Est. Clear Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {dispersal.map((r) => (
                    <tr key={r.fromZoneId}>
                      <td className="py-3 font-medium text-stone-900">{r.fromZoneName}</td>
                      <td className="py-3 text-stone-600">{r.routeHint}</td>
                      <td className="py-3 text-right font-mono tabular-nums text-emerald-800 font-semibold">
                        ~{r.estimatedClearMinutes} min
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DISPATCH & MAINTENANCE LOG */}
      {opsTab === "dispatch" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-stone-200/90 rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
            <h3 className="font-serif text-lg font-semibold text-stone-900">Safety & Dead-Zone SOS Queue</h3>
            <div className="divide-y divide-stone-100">
              {(state?.sosAlerts || []).slice(0, 6).map((a) => (
                <div key={a.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-stone-900">
                      <span className="font-mono">{a.id}</span> · {a.zoneId}{" "}
                      <span className="text-stone-400 font-normal">({a.source})</span>
                    </div>
                    <p className="text-stone-600">{a.message}</p>
                    <p className="text-emerald-800 font-medium">Exit Vector: {a.assignedExit}</p>
                  </div>
                  {a.status !== "resolved" ? (
                    <button
                      onClick={() => resolveSos(a.id)}
                      className="px-2.5 py-1 rounded-md border border-stone-200 hover:bg-stone-50 text-stone-700 shrink-0 cursor-pointer"
                    >
                      Resolve
                    </button>
                  ) : (
                    <span className="text-stone-400 shrink-0">Resolved</span>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-stone-200/90 rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
            <h3 className="font-serif text-lg font-semibold text-stone-900">Conservation Maintenance Queue</h3>
            <div className="divide-y divide-stone-100">
              {(state?.damageReports || []).slice(0, 6).map((r) => (
                <div key={r.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-stone-900">
                      <span className="font-mono">{r.id}</span> · {r.zoneId} ·{" "}
                      <span className="text-amber-800">{r.category}</span>
                    </div>
                    <p className="text-stone-600">{r.description}</p>
                    <p className="text-stone-500">
                      Severity: {r.severity} · Merged reports: {r.reportCount}
                    </p>
                  </div>
                  {r.status !== "resolved" ? (
                    <button
                      onClick={() => resolveDamage(r.id)}
                      className="px-2.5 py-1 rounded-md border border-stone-200 hover:bg-stone-50 text-stone-700 shrink-0 cursor-pointer"
                    >
                      Mark Fixed
                    </button>
                  ) : (
                    <span className="text-stone-400 shrink-0">Fixed</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
