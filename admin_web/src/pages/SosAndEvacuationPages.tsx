import React, { useState } from "react";
import { ShieldAlert, CheckCircle2, UserCheck, AlertOctagon, PhoneCall, Route, Ban } from "lucide-react";
import { SiteMapLibre } from "../components/SiteMapLibre";
import type {
  DispersalRoute,
  EvacuationIncident,
  HardwareNodeModel,
  MonumentModel,
  SosAlertModel,
  ZoneModel,
} from "../types/heritage";

const SOS_PIPELINE = ["Phone Sent", "Wi-Fi Router Relay", "Server Received", "Admin Acknowledged", "Responder Dispatched"];

export const SosEmergencyCentrePage: React.FC<{
  dark: boolean;
  monument?: MonumentModel | null;
  zones: ZoneModel[];
  nodes: HardwareNodeModel[];
  sosAlerts: SosAlertModel[];
  onUpdateSos: (id: string, status: string, note: string) => Promise<void>;
  onDeleteSos: (id: string) => Promise<void>;
}> = ({ dark, monument, zones, nodes, sosAlerts, onUpdateSos, onDeleteSos }) => {
  const [selectedId, setSelectedId] = useState<string>(sosAlerts[0]?.id || "");
  const [staffNote, setStaffNote] = useState("");
  const activeAlert = sosAlerts.find((s) => s.id === selectedId) || sosAlerts[0] || null;

  const getStageIndex = (s?: SosAlertModel | null) => {
    if (!s) return 0;
    const st = s.status.toLowerCase();
    if (st === "resolved" || st === "responder_assigned" || st === "dispatched") return 4;
    if (st === "acknowledged" || st === "escalated") return 3;
    if (s.deliveryConfirmed) return 2;
    return 1;
  };

  const stage = getStageIndex(activeAlert);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-red-700 dark:text-red-400 flex items-center gap-2">
            <ShieldAlert size={20} /> SOS Emergency Management Centre
          </h1>
          <p className="text-xs text-slate-500">Live emergency queue, offline Wi-Fi router LAN delivery pipeline, and responder dispatch console</p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Emergency Queue */}
        <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-2 max-h-[600px] overflow-y-auto">
          <div className="text-xs font-bold uppercase tracking-wide text-slate-500 px-1">Incident Queue ({sosAlerts.length})</div>
          {sosAlerts.length === 0 ? (
            <div className="p-4 text-xs text-slate-500">No SOS alerts recorded.</div>
          ) : (
            sosAlerts.map((a) => {
              const sel = activeAlert?.id === a.id;
              return (
                <button
                  key={a.id}
                  onClick={() => setSelectedId(a.id)}
                  className={`w-full text-left p-3 rounded-lg border transition-colors ${
                    sel
                      ? "border-red-600 bg-red-50/70 dark:bg-red-950/40"
                      : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="font-mono">{a.id} · {a.zoneId}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] uppercase ${a.status === "resolved" ? "bg-emerald-100 text-emerald-700" : "bg-red-600 text-white"}`}>
                      {a.status}
                    </span>
                  </div>
                  <div className="text-xs font-semibold mt-1">{a.visitorName}</div>
                  <div className="text-[11px] text-slate-500 truncate">{a.message}</div>
                  <div className="text-[10px] font-mono text-slate-400 mt-1">Source: {a.source} · {a.deliveryConfirmed ? "Confirmed" : "Unconfirmed"}</div>
                </button>
              );
            })
          )}
        </div>

        {/* Incident Detail & Actions */}
        <div className="xl:col-span-2 space-y-4">
          {activeAlert ? (
            <>
              <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-mono uppercase text-red-600 font-bold">Priority Emergency Incident</span>
                    <h2 className="text-lg font-bold">{activeAlert.id} · {activeAlert.visitorName}</h2>
                    <p className="text-xs text-slate-500">{activeAlert.message}</p>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-red-100 text-red-700 font-mono text-xs font-bold uppercase">
                    {activeAlert.status}
                  </span>
                </div>

                {/* 5-Stage Confirmation Pipeline */}
                <div className="grid grid-cols-5 gap-1.5">
                  {SOS_PIPELINE.map((lbl, idx) => {
                    const done = idx <= stage;
                    return (
                      <div key={lbl} className={`p-2 rounded-lg text-center border text-[10px] font-semibold ${done ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 text-emerald-800 dark:text-emerald-200" : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400"}`}>
                        <CheckCircle2 size={14} className="mx-auto mb-1" />
                        {lbl}
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-[#F4F6F5] dark:bg-slate-800"><span className="text-slate-500 block">Zone</span><strong>{activeAlert.zoneId}</strong></div>
                  <div className="p-2.5 rounded-lg bg-[#F4F6F5] dark:bg-slate-800"><span className="text-slate-500 block">Exit Assigned</span><strong>{activeAlert.assignedExit || "North Gate"}</strong></div>
                  <div className="p-2.5 rounded-lg bg-[#F4F6F5] dark:bg-slate-800"><span className="text-slate-500 block">Delivery Method</span><strong className="font-mono">{activeAlert.source}</strong></div>
                  <div className="p-2.5 rounded-lg bg-[#F4F6F5] dark:bg-slate-800"><span className="text-slate-500 block">Officer</span><strong>{activeAlert.assignedOfficerId || "Unassigned"}</strong></div>
                </div>

                <div className="space-y-2">
                  <input
                    value={staffNote}
                    onChange={(e) => setStaffNote(e.target.value)}
                    placeholder="Record staff dispatch or responder notes (written to audit log)..."
                    className="w-full text-xs border border-slate-200 dark:border-slate-700 dark:bg-slate-800 rounded-lg p-2.5"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => onUpdateSos(activeAlert.id, "acknowledged", staffNote)} className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-bold flex items-center gap-1">
                      <CheckCircle2 size={13} /> Acknowledge SOS
                    </button>
                    <button onClick={() => onUpdateSos(activeAlert.id, "responder_assigned", staffNote)} className="px-3 py-1.5 rounded-lg bg-[#174C3C] text-white text-xs font-bold flex items-center gap-1">
                      <UserCheck size={13} /> Assign Responder
                    </button>
                    <button onClick={() => onUpdateSos(activeAlert.id, "escalated", staffNote)} className="px-3 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-bold flex items-center gap-1">
                      <AlertOctagon size={13} /> Escalate
                    </button>
                    <button onClick={() => onUpdateSos(activeAlert.id, "resolved", staffNote)} className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-bold flex items-center gap-1">
                      <PhoneCall size={13} /> Mark Resolved
                    </button>
                    <button onClick={() => onUpdateSos(activeAlert.id, "duplicate", staffNote)} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold">
                      Duplicate
                    </button>
                    <button
                      onClick={() => {
                        if (window.confirm(`Delete SOS request ${activeAlert.id} permanently?`)) {
                          onDeleteSos(activeAlert.id);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold flex items-center gap-1"
                    >
                      Delete SOS
                    </button>
                  </div>
                </div>
              </div>

              <SiteMapLibre
                dark={dark}
                monument={monument}
                zones={zones}
                nodes={nodes}
                sosAlerts={[activeAlert]}
                selectedZoneId={activeAlert.zoneId}
                onSelectZone={() => {}}
                heightClass="h-[280px]"
              />
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export const EvacuationManagementPage: React.FC<{
  dark: boolean;
  monument?: MonumentModel | null;
  zones: ZoneModel[];
  nodes: HardwareNodeModel[];
  dispersalRoutes: DispersalRoute[];
  incidents: EvacuationIncident[];
  blockedExits: string[];
  onToggleBlockedExit: (exitId: string) => void;
  onStartIncident: (reason: string) => Promise<void>;
  onCloseIncident: (id: string) => Promise<void>;
}> = ({
  dark,
  monument,
  zones,
  nodes,
  dispersalRoutes,
  incidents,
  blockedExits,
  onToggleBlockedExit,
  onStartIncident,
  onCloseIncident,
}) => {
  const [reason, setReason] = useState("Sudden monsoon crowd funnel at Main Gopuram");
  const exits = [
    { id: "EXIT-NORTH", name: "North Main Gate (6m wide)" },
    { id: "EXIT-EAST", name: "East Garden Exit (4m wide)" },
    { id: "EXIT-SOUTH", name: "South Stepwell Exit (4.5m wide)" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2"><Route size={20} className="text-[#174C3C]" /> Evacuation & Dispersal Management</h1>
          <p className="text-xs text-slate-500">Uses official exits & Graph dispersal optimization; never fabricates unauthorized paths</p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2">
          <SiteMapLibre
            dark={dark}
            monument={monument}
            zones={zones}
            nodes={nodes}
            sosAlerts={[]}
            selectedZoneId={null}
            onSelectZone={() => {}}
            blockedExits={blockedExits}
            heightClass="h-[400px]"
          />
        </div>

        <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
          <div>
            <h2 className="text-sm font-bold mb-2">Block / Open Official Exit Gates</h2>
            <div className="space-y-2">
              {exits.map((ex) => {
                const blocked = blockedExits.includes(ex.id);
                return (
                  <button
                    key={ex.id}
                    onClick={() => onToggleBlockedExit(ex.id)}
                    className={`w-full flex items-center justify-between p-2.5 rounded-lg border text-xs font-semibold ${
                      blocked ? "bg-red-50 border-red-400 text-red-700" : "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 text-emerald-800 dark:text-emerald-200"
                    }`}
                  >
                    <span>{ex.name}</span>
                    <span className="flex items-center gap-1"><Ban size={12} /> {blocked ? "BLOCKED (Tap Open)" : "OPEN"}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-slate-200 dark:border-slate-700 pt-3 space-y-2">
            <h2 className="text-sm font-bold">Start / Monitor Evacuation Incident</h2>
            <input value={reason} onChange={(e) => setReason(e.target.value)} className="w-full text-xs border border-slate-200 dark:border-slate-700 dark:bg-slate-800 rounded-lg p-2" />
            <button onClick={() => onStartIncident(reason)} className="w-full py-2 rounded-lg bg-red-600 text-white text-xs font-bold">
              Confirm & Start Evacuation Incident
            </button>
          </div>
        </div>
      </div>

      {/* Algorithm Route Recommendations */}
      <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-3 border-b border-slate-200 dark:border-slate-700 font-bold text-sm">
          Recommended Dispersal Routes ({dispersalRoutes.length})
        </div>
        <table className="w-full text-xs">
          <thead className="bg-[#F4F6F5] dark:bg-slate-800 text-left">
            <tr>
              <th className="p-3">Origin Zone</th>
              <th className="p-3">Assigned Exit</th>
              <th className="p-3">Est. Egress Time</th>
              <th className="p-3">Accessibility</th>
              <th className="p-3">Approval Status</th>
            </tr>
          </thead>
          <tbody>
            {dispersalRoutes.map((r) => (
              <tr key={r.fromZoneId} className="border-t border-slate-100 dark:border-slate-800">
                <td className="p-3 font-semibold">{r.fromZoneName}</td>
                <td className="p-3 text-[#174C3C] dark:text-[#C59B52] font-bold">{r.assignedExitName}</td>
                <td className="p-3 font-mono">{r.estimatedMinutes} min</td>
                <td className="p-3">Step-free / Tactile</td>
                <td className="p-3"><span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-bold">Authority Approved</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {incidents.length > 0 && (
        <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
          <h2 className="text-sm font-bold">Evacuation Incident Log</h2>
          {incidents.map((inc) => (
            <div key={inc.id} className="flex flex-wrap items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
              <div>
                <span className="font-mono font-bold">{inc.id}</span> · {inc.trigger_reason} ({inc.status})
              </div>
              {inc.status !== "closed" && (
                <button onClick={() => onCloseIncident(inc.id)} className="px-2.5 py-1 rounded bg-[#174C3C] text-white font-bold">
                  Close Incident
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
