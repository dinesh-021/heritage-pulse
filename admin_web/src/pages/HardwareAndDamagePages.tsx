import React, { useState } from "react";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { Cpu, Wrench, Power, Hammer, CheckCircle2, Sparkles } from "lucide-react";
import type { DamageReportModel, HardwareNodeModel, ZoneModel } from "../types/heritage";

export const HardwareAndIoTPage: React.FC<{
  nodes: HardwareNodeModel[];
  zones: ZoneModel[];
  tickets: any[];
  telemetryHistory: any[];
  onToggleNode: (nodeId: string, enabled: boolean) => Promise<void>;
  onCreateTicket: (nodeId: string, zoneId: string, title: string, priority: string) => Promise<void>;
}> = ({ nodes, zones, tickets, telemetryHistory, onToggleNode, onCreateTicket }) => {
  const [selectedNodeId, setSelectedNodeId] = useState(nodes[0]?.nodeId || "ROUTER-ZONE-01");
  const [ticketTitle, setTicketTitle] = useState("Verify Wi-Fi router LAN relay & offline sync");
  const [ticketPriority, setTicketPriority] = useState("medium");

  const selected = nodes.find((n) => n.nodeId === selectedNodeId) || nodes[0] || null;
  const nodeZone = zones.find((z) => z.nodeId === selected?.nodeId || z.id === selected?.zoneId);
  const nodeSeries = telemetryHistory
    .filter((t) => !selected || t.zone_id === selected.zoneId)
    .slice(-12)
    .map((t, idx) => ({
      time: String(t.recorded_at || "").slice(11, 16) || `P${idx + 1}`,
      temp: t.temp_c,
      co2: Math.round((t.co2_ppm || 450) / 10),
    }));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold flex items-center gap-2"><Cpu size={20} className="text-[#174C3C]" /> Wi-Fi Routers & Zone Monitors</h1>
        <p className="text-xs text-slate-500">100% software zone monitors & offline local Wi-Fi router LAN SOS relays (zero microcontroller hardware required)</p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F4F6F5] dark:bg-slate-800 text-left">
              <tr>
                <th className="p-3">Monitor / Router ID</th>
                <th className="p-3">Zone</th>
                <th className="p-3">Channel / Proto</th>
                <th className="p-3">Updates / Drops</th>
                <th className="p-3">Engine</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Control</th>
              </tr>
            </thead>
            <tbody>
              {nodes.map((n) => {
                const disabled = n.calibrationStatus === "disabled_by_admin";
                return (
                  <tr
                    key={n.nodeId}
                    onClick={() => setSelectedNodeId(n.nodeId)}
                    className={`border-t border-slate-100 dark:border-slate-800 cursor-pointer ${selected?.nodeId === n.nodeId ? "bg-emerald-50/60 dark:bg-emerald-950/30" : ""}`}
                  >
                    <td className="p-3 font-mono font-bold">{n.nodeId}</td>
                    <td className="p-3">{n.zoneName}</td>
                    <td className="p-3 font-mono">Ch#{n.bleMinor} · {n.protocol}</td>
                    <td className="p-3 font-mono">{n.packetCount ?? 0} / {n.droppedSeqCount ?? 0}</td>
                    <td className="p-3 font-mono">{n.firmwareVersion}</td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${n.status === "online" ? "bg-emerald-100 text-emerald-700" : disabled ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-600"}`}>
                        {disabled ? "disabled" : n.status}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleNode(n.nodeId, disabled);
                        }}
                        className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 font-semibold"
                      >
                        <Power size={11} className="inline mr-1" />
                        {disabled ? "Enable" : "Disable"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Selected Monitor Detail + Ticket */}
        <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
          <div className="text-xs font-mono text-[#C59B52] font-bold">ZONE MONITOR INSPECTOR</div>
          {selected ? (
            <>
              <div className="font-bold text-base">{selected.nodeId} — {selected.zoneName}</div>
              <div className="text-xs text-slate-500">Last sync: {selected.lastSeenAt || "Ready for Wi-Fi LAN / Cloud API stream (Software Sim)"}</div>
              {nodeZone && (
                <div className="p-2.5 rounded-lg bg-[#F4F6F5] dark:bg-slate-800 text-xs font-mono">
                  Latest Zone Values: {nodeZone.occupancy} visitors · {nodeZone.temperatureC}°C · {nodeZone.humidityPct}% · {nodeZone.co2Ppm} ppm
                </div>
              )}
              <div className="h-36">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={nodeSeries}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis dataKey="time" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="temp" stroke="#174C3C" strokeWidth={2} name="Temp °C" />
                    <Line type="monotone" dataKey="co2" stroke="#C59B52" strokeWidth={2} name="CO2/10" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await onCreateTicket(selected.nodeId, selected.zoneId, ticketTitle, ticketPriority);
                }}
                className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700"
              >
                <div className="text-xs font-bold flex items-center gap-1"><Wrench size={13} /> Create Maintenance Ticket</div>
                <input value={ticketTitle} onChange={(e) => setTicketTitle(e.target.value)} className="w-full text-xs border border-slate-200 dark:border-slate-700 dark:bg-slate-800 rounded-lg p-2" />
                <select value={ticketPriority} onChange={(e) => setTicketPriority(e.target.value)} className="w-full text-xs border border-slate-200 dark:border-slate-700 dark:bg-slate-800 rounded-lg p-2">
                  <option value="low">Low Priority</option>
                  <option value="medium">Medium Priority</option>
                  <option value="high">High Priority</option>
                </select>
                <button type="submit" className="w-full py-2 rounded-lg bg-[#174C3C] text-white text-xs font-bold">Create Maintenance Ticket</button>
              </form>
            </>
          ) : null}
        </div>
      </div>

      {tickets.length > 0 && (
        <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <h2 className="text-sm font-bold mb-2">Open Zone & Wi-Fi Relay Tickets ({tickets.length})</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
            {tickets.map((t) => (
              <div key={t.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700">
                <div className="font-mono font-bold">{t.id} · {t.node_id}</div>
                <div>{t.title}</div>
                <div className="text-[10.5px] text-slate-500 uppercase">{t.priority} · {t.status}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export const DamageReportsPage: React.FC<{
  reports: DamageReportModel[];
  onUpdateReport: (id: string, status: string, assignedOfficerId?: string) => Promise<void>;
  onDeleteReport: (id: string) => Promise<void>;
}> = ({ reports, onUpdateReport, onDeleteReport }) => {
  const [catFilter, setCatFilter] = useState("all");
  const filtered = catFilter === "all" ? reports : reports.filter((r) => r.category.includes(catFilter));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2"><Hammer size={20} className="text-[#C59B52]" /> Heritage Damage Conservation Triage</h1>
          <p className="text-xs text-slate-500">AI severity labels remain preliminary recommendations pending Conservation Officer inspection</p>
        </div>
        <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="text-xs bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5">
          <option value="all">All Categories</option>
          <option value="crack">Structural Cracks</option>
          <option value="water">Water / Seepage</option>
          <option value="signage">Signage / Boards</option>
          <option value="surface">Surface Wear / Vandalism</option>
        </select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((r) => (
          <div key={r.id} className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <div className="font-mono text-xs font-bold text-[#174C3C] dark:text-[#C59B52]">{r.id} · {r.zoneId}</div>
                <div className="text-sm font-bold capitalize mt-0.5">{r.category.replace(/_/g, " ")}</div>
              </div>
              <div className="text-right">
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${r.severity === "high" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"}`}>
                  {r.severity}
                </span>
                <div className="text-[10px] text-slate-400 font-mono mt-0.5">{r.reportCount} merged report(s)</div>
              </div>
            </div>

            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 text-[10px] font-medium">
              <Sparkles size={11} /> Preliminary AI Recommendation — Officer Verification Required
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300">{r.description}</p>
            {r.photoDataUrl && r.photoDataUrl.startsWith("data:image") && (
              <img src={r.photoDataUrl} alt="Damage evidence" className="h-36 w-full object-cover rounded-lg border border-slate-200" />
            )}

            <div className="flex flex-wrap gap-1.5 pt-1">
              <button onClick={() => onUpdateReport(r.id, "inspection", "usr-demo-conservation")} className="px-2.5 py-1 rounded bg-amber-600 text-white text-[11px] font-bold">
                Assign Conservation Officer
              </button>
              <button onClick={() => onUpdateReport(r.id, "verified")} className="px-2.5 py-1 rounded bg-[#174C3C] text-white text-[11px] font-bold">
                Verify Report
              </button>
              <button onClick={() => onUpdateReport(r.id, "needs_info")} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-[11px]">
                Request Info
              </button>
              {r.status !== "resolved" ? (
                <button onClick={() => onUpdateReport(r.id, "resolved")} className="px-2.5 py-1 rounded bg-emerald-700 text-white text-[11px] font-bold">
                  <CheckCircle2 size={11} className="inline mr-1" /> Close Fixed
                </button>
              ) : (
                <span className="px-2.5 py-1 rounded bg-emerald-100 text-emerald-800 text-[11px] font-bold">Resolved</span>
              )}
              <button
                onClick={() => {
                  if (window.confirm(`Delete damage report ${r.id} permanently?`)) {
                    onDeleteReport(r.id);
                  }
                }}
                className="px-2.5 py-1 rounded bg-red-600 text-white text-[11px] font-bold"
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
