import React, { useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import {
  Users,
  TicketCheck,
  ShieldAlert,
  Activity,
  CloudSun,
  Wifi,
  WifiOff,
  Hammer,
  Layers,
  Lock,
  Unlock,
} from "lucide-react";
import { DEFAULT_LAYER_FLAGS, type MapLayerFlags, SiteMapLibre } from "../components/SiteMapLibre";
import type {
  DamageReportModel,
  HardwareNodeModel,
  MonumentModel,
  SosAlertModel,
  ZoneModel,
} from "../types/heritage";

interface OverviewProps {
  dark: boolean;
  monument?: MonumentModel | null;
  zones: ZoneModel[];
  nodes: HardwareNodeModel[];
  sosAlerts: SosAlertModel[];
  damageReports: DamageReportModel[];
  bookingsCount: number;
  telemetryHistory: any[];
  weatherData: any;
  demoMode: boolean;
  selectedZoneId: string | null;
  onSelectZone: (id: string) => void;
  onNavigate: (tab: any) => void;
}

export const OverviewDashboardPage: React.FC<OverviewProps> = ({
  dark,
  monument,
  zones,
  nodes,
  sosAlerts,
  damageReports,
  bookingsCount,
  telemetryHistory,
  weatherData,
  demoMode,
  selectedZoneId,
  onSelectZone,
  onNavigate,
}) => {
  const totalOcc = zones.reduce((s, z) => s + z.occupancy, 0);
  const totalCap = zones.reduce((s, z) => s + z.capacity, 0);
  const activeSos = sosAlerts.filter((a) => a.status !== "resolved" && a.status !== "cancelled");
  const openDmg = damageReports.filter((d) => d.status !== "resolved");
  const onlineNodes = nodes.filter((n) => n.status === "online").length;
  const offlineNodes = nodes.length - onlineNodes;
  const maxStress = Math.max(0, ...zones.map((z) => z.stressScore));
  const crowdRisk = maxStress >= 85 ? "Critical" : maxStress >= 65 ? "Elevated" : "Normal";
  const weatherTemp = weatherData?.current?.temperatureC ?? monument?.weather?.tempC ?? 30.4;
  const weatherWarn = (weatherData?.warnings?.length ?? 0) > 0 || weatherTemp >= 35;

  const trendSeries =
    telemetryHistory.length > 0
      ? telemetryHistory.slice(-14).map((t, i) => ({
          label: String(t.recorded_at || "").slice(11, 16) || `T${i + 1}`,
          occupancy: t.occupancy,
          stress: t.stress_score,
        }))
      : zones.map((z) => ({
          label: z.name.split(" ")[0],
          occupancy: z.occupancy,
          stress: z.stressScore,
        }));

  const entryExitData = zones.map((z) => ({
    zone: z.name.split(" ")[0],
    entries: Math.round(z.occupancy * 1.18),
    exits: Math.round(z.occupancy * 0.94),
  }));

  const cards = [
    { label: "Current Occupancy", value: `${totalOcc} / ${totalCap}`, sub: `${totalCap ? Math.round((totalOcc / totalCap) * 100) : 0}% capacity`, icon: Users, tone: "text-[#174C3C]" },
    { label: "Confirmed Bookings", value: `${bookingsCount}`, sub: "SQLite / D1 passes", icon: TicketCheck, tone: "text-emerald-700" },
    { label: "Active SOS Incidents", value: `${activeSos.length}`, sub: activeSos.length ? "Immediate triage" : "Queue clear", icon: ShieldAlert, tone: activeSos.length ? "text-red-600" : "text-emerald-700" },
    { label: "Crowd Risk Status", value: crowdRisk, sub: `Peak stress ${maxStress}%`, icon: Activity, tone: maxStress >= 85 ? "text-red-600" : "text-amber-600" },
    { label: "Weather Risk Status", value: weatherWarn ? "Advisory" : "Favorable", sub: `${weatherTemp}°C · ${weatherData?.sourceLabel ? "Live Feed" : "Site Baseline"}`, icon: CloudSun, tone: weatherWarn ? "text-amber-600" : "text-sky-700" },
    { label: "Online Monitors", value: `${onlineNodes}`, sub: `of ${nodes.length} Wi-Fi zone monitors`, icon: Wifi, tone: "text-emerald-600" },
    { label: "Standby Monitors", value: `${offlineNodes}`, sub: offlineNodes > 0 ? "Standby until live push" : "All reporting", icon: WifiOff, tone: offlineNodes > 0 ? "text-slate-500" : "text-emerald-600" },
    { label: "Pending Damage Reports", value: `${openDmg.length}`, sub: "Conservation triage", icon: Hammer, tone: openDmg.length > 0 ? "text-amber-700" : "text-emerald-700" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Operations Overview</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real-time heritage destination command telemetry · {demoMode ? "Simulated Demo Baseline Labeled" : "Live Production Mode"}
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => onNavigate("sos")} className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold">
            Open SOS Console ({activeSos.length})
          </button>
          <button onClick={() => onNavigate("tourists")} className="px-3 py-1.5 rounded-lg bg-[#174C3C] text-white text-xs font-bold">
            QR & Multilingual CMS
          </button>
        </div>
      </div>

      {/* 8 Summary KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{c.label}</span>
                <Icon size={16} className={c.tone} />
              </div>
              <div className={`mt-2 text-2xl font-bold font-mono ${c.tone}`}>{c.value}</div>
              <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{c.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Map Preview + Crowd / Entry-Exit Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-bold">Live Heritage Site Overview Map</h2>
              <p className="text-[11px] text-slate-500">Click any micro-zone marker to inspect sensor telemetry & exits</p>
            </div>
            <button onClick={() => onNavigate("map")} className="text-xs font-semibold text-[#174C3C] dark:text-[#C59B52] hover:underline">
              Expand Map →
            </button>
          </div>
          <SiteMapLibre
            dark={dark}
            monument={monument}
            zones={zones}
            nodes={nodes}
            sosAlerts={sosAlerts}
            selectedZoneId={selectedZoneId}
            onSelectZone={onSelectZone}
            heightClass="h-[340px]"
          />
        </div>

        <div className="space-y-4">
          <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <h2 className="text-sm font-bold mb-1">Active Incidents Queue</h2>
            <p className="text-[11px] text-slate-500 mb-3">Confirmed telemetry & SOS alerts</p>
            {activeSos.length === 0 ? (
              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-700 dark:text-emerald-300">
                No active SOS incidents.
              </div>
            ) : (
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {activeSos.map((a) => (
                  <button
                    key={a.id}
                    onClick={() => onNavigate("sos")}
                    className="w-full text-left p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs"
                  >
                    <div className="flex justify-between font-bold text-red-700 dark:text-red-300">
                      <span>{a.id} · {a.zoneId}</span>
                      <span className="uppercase">{a.status}</span>
                    </div>
                    <div className="text-slate-600 dark:text-slate-300 truncate">{a.message}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <h2 className="text-sm font-bold mb-2">Recent Activity & Hardware Health</h2>
            <div className="space-y-2 text-xs">
              {zones.slice(0, 4).map((z) => (
                <div key={z.id} className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800 last:border-0">
                  <span className="font-medium truncate mr-2">{z.name}</span>
                  <span className={`font-mono font-bold ${z.stressScore >= 85 ? "text-red-600" : z.stressScore >= 65 ? "text-amber-600" : "text-emerald-600"}`}>
                    {z.occupancy}/{z.capacity} · {z.stressScore}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold">Crowd Occupancy & Stress Trend</h2>
            <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">
              {telemetryHistory.length ? "SQL Telemetry Log" : "Simulated Snapshot"}
            </span>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area type="monotone" dataKey="occupancy" stroke="#174C3C" fill="#174C3C" fillOpacity={0.22} name="Occupancy" />
                <Area type="monotone" dataKey="stress" stroke="#C59B52" fill="#C59B52" fillOpacity={0.18} name="Stress %" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold">Estimated Entry vs Exit Rate by Zone</h2>
            <span className="text-[10px] px-2 py-0.5 rounded bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-mono">
              Modelled Flow Rate
            </span>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={entryExitData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                <XAxis dataKey="zone" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="entries" fill="#174C3C" radius={[4, 4, 0, 0]} name="Est. Entries" />
                <Bar dataKey="exits" fill="#C59B52" radius={[4, 4, 0, 0]} name="Est. Exits" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};

interface MapPageProps {
  dark: boolean;
  monument?: MonumentModel | null;
  zones: ZoneModel[];
  nodes: HardwareNodeModel[];
  sosAlerts: SosAlertModel[];
  selectedZoneId: string | null;
  onSelectZone: (id: string) => void;
  onToggleRecoveryLock: (zone: ZoneModel) => void;
}

export const LiveSiteMapPage: React.FC<MapPageProps> = ({
  dark,
  monument,
  zones,
  nodes,
  sosAlerts,
  selectedZoneId,
  onSelectZone,
  onToggleRecoveryLock,
}) => {
  const [layers, setLayers] = useState<MapLayerFlags>(DEFAULT_LAYER_FLAGS);
  const selectedZone = zones.find((z) => z.id === selectedZoneId) || zones[0] || null;
  const connectedNodes = selectedZone ? nodes.filter((n) => n.zoneId === selectedZone.id || n.nodeId === selectedZone.nodeId) : [];
  const zoneAlerts = selectedZone ? sosAlerts.filter((a) => a.zoneId === selectedZone.id && a.status !== "resolved") : [];

  const layerLabels: Array<[keyof MapLayerFlags, string]> = [
    ["boundaries", "Site Boundaries"],
    ["zones", "Visitor Zones"],
    ["entrancesExits", "Entrances & Exits"],
    ["emergencyStations", "Emergency Stations"],
    ["sensors", "Wi-Fi Zone Monitors"],
    ["weatherStations", "Weather Stations"],
    ["securityPoints", "Security Points"],
    ["assemblyPoints", "Assembly Points"],
    ["evacRoutes", "Approved Evac Routes"],
    ["blockedRoutes", "Blocked Routes"],
    ["sosMarkers", "Active SOS Markers"],
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold">Interactive Live Heritage Site Map</h1>
          <p className="text-xs text-slate-500">MapLibre GL command canvas with toggleable GIS operational layers</p>
        </div>
      </div>

      {/* Layer Filters */}
      <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 text-xs font-bold text-[#174C3C] dark:text-[#C59B52] mr-2">
          <Layers size={14} /> Map Layers:
        </span>
        {layerLabels.map(([k, lbl]) => (
          <label
            key={k}
            className={`px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer border select-none ${
              layers[k]
                ? "bg-[#174C3C] text-white border-[#174C3C]"
                : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
            }`}
          >
            <input
              type="checkbox"
              className="hidden"
              checked={layers[k]}
              onChange={(e) => setLayers((prev) => ({ ...prev, [k]: e.target.checked }))}
            />
            {lbl}
          </label>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2">
          <SiteMapLibre
            dark={dark}
            monument={monument}
            zones={zones}
            nodes={nodes}
            sosAlerts={sosAlerts}
            selectedZoneId={selectedZone?.id || null}
            onSelectZone={onSelectZone}
            layers={layers}
            heightClass="h-[540px]"
          />
        </div>

        {/* Selected Zone Inspector */}
        <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
          {selectedZone ? (
            <>
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#C59B52] font-bold">Selected Zone Inspector</span>
                  <h2 className="text-lg font-bold">{selectedZone.name}</h2>
                  {selectedZone.nameTa && <p className="text-xs text-slate-500">{selectedZone.nameTa}</p>}
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                    selectedZone.recoveryLocked || selectedZone.stressScore >= 85
                      ? "bg-red-100 text-red-700"
                      : selectedZone.stressScore >= 65
                      ? "bg-amber-100 text-amber-800"
                      : "bg-emerald-100 text-emerald-700"
                  }`}
                >
                  Stress {selectedZone.stressScore}%
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 rounded-lg bg-[#F4F6F5] dark:bg-slate-800">
                  <div className="text-slate-500">Occupancy</div>
                  <div className="font-mono font-bold text-base">
                    {selectedZone.occupancy} / {selectedZone.capacity}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#F4F6F5] dark:bg-slate-800">
                  <div className="text-slate-500">Utilization %</div>
                  <div className="font-mono font-bold text-base">
                    {Math.round((selectedZone.occupancy / Math.max(1, selectedZone.capacity)) * 100)}%
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#F4F6F5] dark:bg-slate-800">
                  <div className="text-slate-500">CO₂ / Humidity</div>
                  <div className="font-mono font-bold">{selectedZone.co2Ppm} ppm · {selectedZone.humidityPct}%</div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#F4F6F5] dark:bg-slate-800">
                  <div className="text-slate-500">Evacuation Gate</div>
                  <div className="font-bold">{selectedZone.exitGate?.name || "North Main Gate"}</div>
                </div>
              </div>

              <div>
                <div className="text-xs font-bold mb-1">Connected Wi-Fi Zone Monitors ({connectedNodes.length})</div>
                {connectedNodes.map((n) => (
                  <div key={n.nodeId} className="text-xs flex justify-between p-2 rounded border border-slate-200 dark:border-slate-700 mb-1">
                    <span className="font-mono">{n.nodeId} (Ch #{n.bleMinor})</span>
                    <span className="uppercase font-bold text-[#174C3C] dark:text-[#C59B52]">{n.status}</span>
                  </div>
                ))}
              </div>

              <div>
                <div className="text-xs font-bold mb-1">Active Zone Alerts ({zoneAlerts.length})</div>
                {zoneAlerts.length === 0 ? (
                  <p className="text-xs text-slate-500">No unresolved SOS alerts in this zone.</p>
                ) : (
                  zoneAlerts.map((a) => (
                    <div key={a.id} className="p-2 rounded bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
                      {a.id}: {a.message}
                    </div>
                  ))
                )}
              </div>

              <button
                onClick={() => onToggleRecoveryLock(selectedZone)}
                className={`w-full py-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-2 ${
                  selectedZone.recoveryLocked ? "bg-emerald-700 text-white" : "bg-red-600 text-white"
                }`}
              >
                {selectedZone.recoveryLocked ? <Unlock size={14} /> : <Lock size={14} />}
                {selectedZone.recoveryLocked ? "Authorize Recovery Release" : "Engage Conservation Recovery Lock"}
              </button>
            </>
          ) : (
            <p className="text-xs text-slate-500">Select a zone on the map.</p>
          )}
        </div>
      </div>
    </div>
  );
};
