import React, { useEffect, useRef, useState } from "react";
import { Lock, Unlock, RotateCcw, Zap, Usb, Activity, MessageSquare, FileCode2 } from "lucide-react";
import MonumentMap from "./MonumentMap.jsx";
import { apiFetch, apiUrl } from "../utils/apiConfig.js";
import { connectEsp32Serial, getHardwareCapabilities } from "../utils/hardwareBridge.js";

function nodeColor(zone) {
  if (zone.recoveryLocked || zone.stressScore >= 85) return "#BE123C";
  if (zone.stressScore >= 60) return "#B45309";
  return "#15803D";
}

function statusPillClass(status) {
  if (status === "online") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (status === "stale") return "bg-amber-50 text-amber-800 border-amber-200";
  return "bg-stone-100 text-stone-500 border-stone-200";
}

export default function OpsCommandCenter({
  state,
  activeTab = "twin",
  onRefresh,
  wsConnected = false,
  wsFrames = [],
  sendWsFrame,
}) {
  const zones = state?.zones || [];
  const nodes = state?.nodes || [];
  const [selectedId, setSelectedId] = useState(zones[2]?.id || "inner-sanctum");

  const [rainRush, setRainRush] = useState(true);
  const [closeEastGate, setCloseEastGate] = useState(false);
  const [festivalProcession, setFestivalProcession] = useState(false);
  const [crowdMultiplier, setCrowdMultiplier] = useState(1.4);
  const [simResult, setSimResult] = useState(null);
  const [dispersal, setDispersal] = useState([]);
  const [closedExits, setClosedExits] = useState([]);

  const [hwCaps] = useState(getHardwareCapabilities);
  const [serialConnected, setSerialConnected] = useState(false);
  const [serialLog, setSerialLog] = useState([]);
  const [smsTestBody, setSmsTestBody] = useState(
    "HP1|SOS|brihad-heritage-01|inner-sanctum|M3|offline_sms_fallback|10.7831,79.1326|Visitor"
  );
  const [smsTestReply, setSmsTestReply] = useState(null);
  const serialRef = useRef(null);

  const selectedZone = zones.find((z) => z.id === selectedId) || zones[0];

  async function runSimulation() {
    try {
      const res = await apiFetch("/api/simulate/flow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rainRush, closeEastGate, festivalProcession, crowdMultiplier }),
      });
      if (res.ok) setSimResult(await res.json());
    } catch {
      // ignore when backend unreachable
    }
  }

  async function loadDispersal(closedList = closedExits) {
    try {
      const res = await apiFetch(`/api/evacuation/dispersal?closed=${closedList.join(",")}`);
      if (res.ok) {
        const data = await res.json();
        setDispersal(data.routes || []);
      }
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    runSimulation();
    loadDispersal();
  }, [rainRush, closeEastGate, festivalProcession, crowdMultiplier, state]);

  useEffect(() => {
    return () => {
      serialRef.current?.disconnect?.();
    };
  }, []);

  async function toggleRecoveryLock(zone) {
    await apiFetch(`/api/zones/${zone.id}/recovery-lock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locked: !zone.recoveryLocked }),
    });
    onRefresh();
  }

  async function simulateSensorSpike(zoneId) {
    await apiFetch("/api/telemetry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        protocol: "hp-hw/1.0",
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
    await apiFetch(`/api/sos/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "resolved" }),
    });
    onRefresh();
  }

  async function resolveDamage(id) {
    await apiFetch(`/api/damage-reports/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "resolved" }),
    });
    onRefresh();
  }

  async function handleResetDemo() {
    await apiFetch("/api/reset", { method: "POST" });
    onRefresh();
  }

  async function handleToggleUsbSerial() {
    if (serialConnected && serialRef.current) {
      await serialRef.current.disconnect();
      serialRef.current = null;
      setSerialConnected(false);
      return;
    }

    try {
      const conn = await connectEsp32Serial({
        onLog(line) {
          setSerialLog((prev) => [line, ...prev.slice(0, 12)]);
        },
        async onTelemetry(pkt, writeCommand) {
          const res = await apiFetch("/api/telemetry", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(pkt),
          });
          if (res.ok) {
            const data = await res.json();
            await writeCommand(data.directives?.recoveryLocked ? "LOCK:1" : "LOCK:0");
            setSerialLog((prev) => [
              `[RELAY] ${pkt.nodeId} (${pkt.zoneId}) -> stress=${data.zone.stressScore}%`,
              ...prev.slice(0, 12),
            ]);
          }
        },
        async onSos(sos) {
          await apiFetch("/api/sos", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(sos),
          });
          onRefresh();
        },
      });
      serialRef.current = conn;
      setSerialConnected(true);
    } catch (err) {
      setSerialLog((prev) => [`[ERR] ${err.message}`, ...prev.slice(0, 12)]);
    }
  }

  async function handleTestInboundSms(e) {
    e.preventDefault();
    const res = await apiFetch("/api/sms/inbound", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rawSms: smsTestBody, from: "+919800000001" }),
    });
    setSmsTestReply(await res.json());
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
    <div className="space-y-4">
      {/* Executive KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-stone-200/90 rounded-2xl p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-[11px] text-stone-500">Complex Occupancy</p>
          <p className="text-xl sm:text-2xl font-semibold font-mono tabular-nums text-stone-900 mt-0.5">
            {totalVisitors}
          </p>
        </div>
        <div className="bg-white border border-stone-200/90 rounded-2xl p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-[11px] text-stone-500">Peak Zone Fatigue</p>
          <p className={`text-xl sm:text-2xl font-semibold font-mono tabular-nums mt-0.5 ${peakStress >= 85 ? "text-rose-700" : "text-stone-900"}`}>
            {peakStress}%
          </p>
        </div>
        <div className="bg-white border border-stone-200/90 rounded-2xl p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-[11px] text-stone-500">Recovery Locks</p>
          <p className="text-xl sm:text-2xl font-semibold font-mono tabular-nums text-stone-900 mt-0.5">
            {lockedCount}
          </p>
        </div>
        <div className="bg-white border border-stone-200/90 rounded-2xl p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex items-center justify-between">
          <div>
            <p className="text-[11px] text-stone-500">Open Alerts</p>
            <p className="text-xl sm:text-2xl font-semibold font-mono tabular-nums text-stone-900 mt-0.5">
              {openIncidents}
            </p>
          </div>
          <button
            onClick={handleResetDemo}
            title="Reset sample telemetry"
            className="p-2 rounded-xl border border-stone-200 text-stone-600 hover:bg-stone-50 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* TAB 1: LIVE SITE TWIN */}
      {activeTab === "twin" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7">
            <MonumentMap
              zones={zones}
              selectedZoneId={selectedZone?.id}
              onSelectZone={setSelectedId}
            />
          </div>

          {selectedZone && (
            <div className="lg:col-span-5 bg-white border border-stone-200/90 rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col justify-between space-y-4">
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

                <div className="grid grid-cols-3 gap-2">
                  {[
                    ["Temp", `${selectedZone.temperatureC}°C`],
                    ["Humidity", `${selectedZone.humidityPct}%`],
                    ["CO₂", `${selectedZone.co2Ppm} ppm`],
                    ["Acoustic", `${selectedZone.noiseDb} dB`],
                    ["Vibration", `${selectedZone.vibrationG} g`],
                    ["Shelter", selectedZone.sheltered ? "Indoor" : "Open Air"],
                  ].map(([label, val]) => (
                    <div key={label} className="rounded-xl bg-stone-50 border border-stone-200/80 p-2.5">
                      <div className="text-[10px] text-stone-500">{label}</div>
                      <div className="text-xs font-mono font-semibold text-stone-900 mt-0.5 tabular-nums">
                        {val}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-stone-100 flex gap-2">
                <button
                  onClick={() => toggleRecoveryLock(selectedZone)}
                  className={`flex-1 py-2.5 rounded-xl text-xs font-semibold border inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                    selectedZone.recoveryLocked
                      ? "bg-rose-50 border-rose-300 text-rose-800"
                      : "bg-stone-900 border-stone-900 text-white hover:bg-stone-800"
                  }`}
                >
                  {selectedZone.recoveryLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                  {selectedZone.recoveryLocked ? "Release Lock" : "Engage Lock"}
                </button>
                <button
                  onClick={() => simulateSensorSpike(selectedZone.id)}
                  className="px-3 py-2.5 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-semibold text-stone-700 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-700" />
                  Spike
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: WHAT-IF SURGE SIMULATOR & DISPERSAL EVACUATION */}
      {activeTab === "simulator" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 bg-white border border-stone-200/90 rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <h3 className="font-serif text-lg font-semibold text-stone-900">
              Festival What-If Scenario Controls
            </h3>
            <div className="space-y-2 text-xs">
              <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-stone-200 bg-stone-50/50 cursor-pointer">
                <input type="checkbox" checked={rainRush} onChange={(e) => setRainRush(e.target.checked)} className="accent-stone-900" />
                <span>Sudden Heavy Rain (Outdoor-to-Shelter Rush)</span>
              </label>
              <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-stone-200 bg-stone-50/50 cursor-pointer">
                <input type="checkbox" checked={closeEastGate} onChange={(e) => setCloseEastGate(e.target.checked)} className="accent-stone-900" />
                <span>Close East Garden Exit</span>
              </label>
              <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-stone-200 bg-stone-50/50 cursor-pointer">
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

          <div className="lg:col-span-7 bg-white border border-stone-200/90 rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-serif text-lg font-semibold text-stone-900">
                  Dispersal-Balanced Multi-Exit Matrix
                </h3>
                <p className="text-xs text-stone-500">Balances evacuees across open gate widths.</p>
              </div>
              <div className="flex gap-1.5">
                {["EXIT-EAST", "EXIT-SOUTH"].map((ex) => (
                  <button
                    key={ex}
                    onClick={() => toggleClosedExit(ex)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-medium border cursor-pointer ${
                      closedExits.includes(ex)
                        ? "bg-rose-50 border-rose-300 text-rose-800"
                        : "bg-stone-50 border-stone-200 text-stone-700"
                    }`}
                  >
                    {closedExits.includes(ex) ? `Reopen ${ex}` : `Close ${ex}`}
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
                    <th className="py-2 font-medium text-right">Clear</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {dispersal.map((r) => (
                    <tr key={r.fromZoneId}>
                      <td className="py-2.5 font-medium text-stone-900">{r.fromZoneName}</td>
                      <td className="py-2.5 text-stone-600">{r.routeHint}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-emerald-800 font-semibold">
                        ~{r.estimatedClearMinutes}m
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
      {activeTab === "dispatch" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-stone-200/90 rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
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
                      className="px-2.5 py-1.5 rounded-xl border border-stone-200 hover:bg-stone-50 text-stone-700 shrink-0 cursor-pointer"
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

          <div className="bg-white border border-stone-200/90 rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
            <h3 className="font-serif text-lg font-semibold text-stone-900">Conservation Maintenance Queue</h3>
            <div className="divide-y divide-stone-100">
              {(state?.damageReports || []).slice(0, 6).map((r) => (
                <div key={r.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="font-semibold text-stone-900">
                      <span className="font-mono">{r.id}</span> · {r.zoneId} ·{" "}
                      <span className="text-amber-800">{r.category}</span>
                    </div>
                    <p className="text-stone-600">{r.description}</p>
                    <p className="text-stone-500">
                      Severity: {r.severity} · Reports: {r.reportCount}
                      {r.coords ? ` · GPS ${r.coords.lat}, ${r.coords.lng}` : ""}
                    </p>
                    {r.photoDataUrl && (
                      <img src={r.photoDataUrl} alt="Reported damage" className="h-16 w-24 object-cover rounded-lg border border-stone-200" />
                    )}
                  </div>
                  {r.status !== "resolved" ? (
                    <button
                      onClick={() => resolveDamage(r.id)}
                      className="px-2.5 py-1.5 rounded-xl border border-stone-200 hover:bg-stone-50 text-stone-700 shrink-0 cursor-pointer"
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

      {/* TAB 4: HARDWARE FLEET & PROTOCOL CONSOLE */}
      {activeTab === "hardware" && (
        <div className="space-y-4">
          <div className="bg-white border border-stone-200/90 rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-serif text-lg font-semibold text-stone-900">
                  ESP32 Node Fleet & BLE Registry (hp-hw/1.0)
                </h3>
                <p className="text-xs text-stone-500">
                  Tracks live Wi-Fi nodes, sequence drops, BLE Minor IDs, and USB Web Serial relay.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={handleToggleUsbSerial}
                  disabled={!hwCaps.hasSerial}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border cursor-pointer disabled:opacity-40 ${
                    serialConnected
                      ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                      : "bg-stone-900 border-stone-900 text-white hover:bg-stone-800"
                  }`}
                >
                  <Usb className="w-3.5 h-3.5" />
                  {serialConnected ? "Disconnect USB" : "USB Web Serial"}
                </button>
                <a
                  href={apiUrl("/api/protocol")}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-semibold text-stone-700 inline-flex items-center gap-1.5"
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  Protocol
                </a>
                <a
                  href={apiUrl("/api/openapi.json")}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-semibold text-stone-700 inline-flex items-center gap-1.5"
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  OpenAPI
                </a>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-stone-200 text-stone-500">
                    <th className="py-2 font-medium">Node ID</th>
                    <th className="py-2 font-medium">Zone</th>
                    <th className="py-2 font-medium">Minor</th>
                    <th className="py-2 font-medium">Status</th>
                    <th className="py-2 font-medium">Seq / Pkts</th>
                    <th className="py-2 font-medium text-right">RSSI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {nodes.map((n) => (
                    <tr key={n.nodeId}>
                      <td className="py-2.5 font-mono font-semibold text-stone-900">{n.nodeId}</td>
                      <td className="py-2.5 text-stone-700">{n.zoneId}</td>
                      <td className="py-2.5 font-mono text-stone-600">#{n.bleMinor}</td>
                      <td className="py-2.5">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${statusPillClass(n.status)}`}>
                          {n.status}
                        </span>
                      </td>
                      <td className="py-2.5 font-mono text-stone-600 tabular-nums">
                        {n.lastSeq ?? "-"} / {n.packetCount || 0}
                        {n.droppedSeqCount > 0 && (
                          <span className="text-rose-700 ml-1">(-{n.droppedSeqCount})</span>
                        )}
                      </td>
                      <td className="py-2.5 text-right font-mono text-stone-600">
                        {n.health?.wifiRssiDbm ? `${n.health.wifiRssiDbm} dBm` : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {serialLog.length > 0 && (
              <div className="rounded-xl bg-stone-900 text-stone-200 p-3 font-mono text-[11px] space-y-1 max-h-36 overflow-y-auto">
                {serialLog.map((line, i) => (
                  <div key={i}>{line}</div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <form
              onSubmit={handleTestInboundSms}
              className="bg-white border border-stone-200/90 rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3"
            >
              <h3 className="font-serif text-lg font-semibold text-stone-900 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-amber-800" />
                Inbound SMS Gateway (HP1 / sos:)
              </h3>
              <input
                value={smsTestBody}
                onChange={(e) => setSmsTestBody(e.target.value)}
                className="w-full rounded-xl border border-stone-200 bg-stone-50/70 p-2.5 text-xs font-mono text-stone-800"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold cursor-pointer"
              >
                Ingest SMS SOS
              </button>
              {smsTestReply && (
                <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-xs space-y-1 font-mono">
                  <div className="text-emerald-800 font-semibold">{smsTestReply.smsAck || smsTestReply.error?.message}</div>
                  {smsTestReply.alert && (
                    <div className="text-stone-600">
                      Alert {smsTestReply.alert.id} -> {smsTestReply.alert.assignedExit}
                    </div>
                  )}
                </div>
              )}
            </form>

            <div className="bg-white border border-stone-200/90 rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-serif text-lg font-semibold text-stone-900 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-emerald-700" />
                  WebSocket Stream (hp-ws/1.0)
                </h3>
                <button
                  onClick={() => sendWsFrame?.({ type: "ping", clientTime: Date.now() })}
                  disabled={!wsConnected}
                  className="px-2.5 py-1.5 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-semibold text-stone-700 disabled:opacity-40 cursor-pointer"
                >
                  WS Ping
                </button>
              </div>
              <div className="divide-y divide-stone-100 max-h-52 overflow-y-auto text-[11px] font-mono">
                {wsFrames.length === 0 ? (
                  <p className="text-stone-500 py-4 font-sans text-xs">Waiting for WebSocket frames...</p>
                ) : (
                  wsFrames.map((f) => (
                    <div key={f.id} className="py-1.5 flex items-center justify-between gap-2">
                      <span className="text-stone-800">
                        <span className={f.direction === "out" ? "text-amber-700" : "text-emerald-700"}>
                          {f.direction === "out" ? "↑" : "↓"}
                        </span>{" "}
                        {f.type} <span className="text-stone-400">seq:{f.seq}</span>
                      </span>
                      <span className="text-stone-400">{new Date(f.timestamp).toLocaleTimeString()}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
