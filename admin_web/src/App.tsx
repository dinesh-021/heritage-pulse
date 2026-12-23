import React, { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import {
  apiFetchCsv,
  apiRequest,
  getApiBaseUrl,
  getStepUpToken,
  getWsUrl,
  loadSession,
  saveSession,
  setApiBaseUrl,
  setStepUpToken,
} from "./services/api";
import { ControlCentreShell, type NavKey } from "./components/SidebarAndTopbar";
import { LiveSiteMapPage, OverviewDashboardPage } from "./pages/OverviewAndMapPages";
import { BookingManagementPage, CrowdManagementPage, WeatherMonitoringPage } from "./pages/CrowdBookingWeatherPages";
import { EvacuationManagementPage, SosEmergencyCentrePage } from "./pages/SosAndEvacuationPages";
import { DamageReportsPage, HardwareAndIoTPage } from "./pages/HardwareAndDamagePages";
import {
  NotificationsAndAuditPage,
  ReportsAnalyticsPage,
  SettingsAndRbacPage,
  TouristsAndQrCmsPage,
} from "./pages/TouristQrReportsAuditSettingsPages";
import type { ZoneModel } from "./types/heritage";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

function ControlCentreWorkspace() {
  const qc = useQueryClient();
  const [nav, setNav] = useState<NavKey>("overview");
  const [dark, setDark] = useState(false);
  const [selectedSiteId, setSelectedSiteId] = useState("brihad-heritage-01");
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>("inner-sanctum");
  const [blockedExits, setBlockedExits] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [wsConnected, setWsConnected] = useState(false);
  const [session, setSession] = useState(loadSession);
  const [stepUpToken, setStepUp] = useState(getStepUpToken);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [otpInput, setOtpInput] = useState("");
  const [otpBanner, setOtpBanner] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const isAuthority = Boolean(session?.user?.role && session.user.role !== "visitor");

  const stateQuery = useQuery({
    queryKey: ["hp-state"],
    queryFn: () => apiRequest("GET", "/api/state", { auth: false }),
    refetchInterval: 10_000,
  });

  const monumentsQuery = useQuery({
    queryKey: ["hp-monuments"],
    queryFn: () => apiRequest("GET", "/api/monuments", { auth: false }),
  });

  const langsQuery = useQuery({
    queryKey: ["hp-languages"],
    queryFn: () => apiRequest("GET", "/api/languages", { auth: false }),
  });

  const qrQuery = useQuery({
    queryKey: ["hp-qr-records"],
    queryFn: () => apiRequest("GET", "/api/heritage-qr", { auth: false }),
  });

  const dispersalQuery = useQuery({
    queryKey: ["hp-dispersal", blockedExits],
    queryFn: () => apiRequest("GET", `/api/evacuation/dispersal?closed=${blockedExits.join(",")}`, { auth: false }),
  });

  const activeMon =
    (monumentsQuery.data?.monuments || []).find((m: any) => m.id === selectedSiteId) ||
    monumentsQuery.data?.monuments?.[0] ||
    null;

  const weatherQuery = useQuery({
    queryKey: ["hp-weather", activeMon?.lat, activeMon?.lng],
    queryFn: () => apiRequest("GET", `/api/weather/live?lat=${activeMon?.lat ?? 10.7828}&lng=${activeMon?.lng ?? 79.1318}`, { auth: false }),
    refetchInterval: 300_000,
  });

  const analyticsQuery = useQuery({
    queryKey: ["hp-admin-analytics", isAuthority],
    enabled: isAuthority,
    queryFn: () => apiRequest("GET", "/api/admin/analytics"),
  });

  const bookingsQuery = useQuery({
    queryKey: ["hp-admin-bookings", isAuthority],
    enabled: isAuthority,
    queryFn: () => apiRequest("GET", "/api/admin/bookings"),
  });

  const evacIncidentsQuery = useQuery({
    queryKey: ["hp-evac-incidents", isAuthority],
    enabled: isAuthority,
    queryFn: () => apiRequest("GET", "/api/admin/evacuation/incidents"),
  });

  const ticketsQuery = useQuery({
    queryKey: ["hp-device-tickets", isAuthority],
    enabled: isAuthority,
    queryFn: () => apiRequest("GET", "/api/admin/devices/tickets"),
  });

  const qrAnalyticsQuery = useQuery({
    queryKey: ["hp-qr-analytics", isAuthority],
    enabled: isAuthority,
    queryFn: () => apiRequest("GET", "/api/admin/heritage-qr/analytics"),
  });

  const auditQuery = useQuery({
    queryKey: ["hp-audit-logs", session?.user?.role],
    enabled: session?.user?.role === "admin",
    queryFn: () => apiRequest("GET", "/api/admin/audit-logs"),
  });

  const usersQuery = useQuery({
    queryKey: ["hp-admin-users", session?.user?.role],
    enabled: session?.user?.role === "admin",
    queryFn: () => apiRequest("GET", "/api/admin/users"),
  });

  useEffect(() => {
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(getWsUrl());
      ws.onopen = () => setWsConnected(true);
      ws.onclose = () => setWsConnected(false);
      ws.onerror = () => setWsConnected(false);
      ws.onmessage = () => {
        qc.invalidateQueries({ queryKey: ["hp-state"] });
      };
    } catch {
      setWsConnected(false);
    }
    return () => {
      ws?.close();
    };
  }, [qc]);

  const notify = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  async function refreshAll() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["hp-state"] }),
      qc.invalidateQueries({ queryKey: ["hp-qr-records"] }),
      qc.invalidateQueries({ queryKey: ["hp-admin-analytics"] }),
      qc.invalidateQueries({ queryKey: ["hp-evac-incidents"] }),
      qc.invalidateQueries({ queryKey: ["hp-device-tickets"] }),
      qc.invalidateQueries({ queryKey: ["hp-audit-logs"] }),
    ]);
  }

  async function handleSignIn(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest("POST", "/api/auth/login", {
        auth: false,
        body: { identifier: loginEmail.trim(), password: loginPass, portal: "authority" },
      });
      const sess = { accessToken: res.accessToken, refreshToken: res.refreshToken, user: res.user };
      saveSession(sess);
      setSession(sess);
      setAuthModalOpen(false);
      notify(`Signed in as ${res.user.name} (${res.user.role})`);
      await refreshAll();
    } catch (err: any) {
      notify(err.message || "Sign in failed");
    }
  }

  async function handleRequestStepUp() {
    try {
      const ch = await apiRequest("POST", "/api/auth/admin-challenge", { body: {} });
      if (ch.devOtpHint) {
        setOtpInput(ch.devOtpHint);
        setOtpBanner(`Step-Up Challenge Code (Demo): ${ch.devOtpHint}`);
        const ver = await apiRequest("POST", "/api/auth/admin-stepup", { body: { code: ch.devOtpHint } });
        setStepUpToken(ver.stepUpToken);
        setStepUp(ver.stepUpToken);
        notify("Secondary Admin Security Clearance granted.");
      } else {
        setAuthModalOpen(true);
      }
    } catch (err: any) {
      notify(err.message);
    }
  }

  async function handleVerifyManualStepUp() {
    try {
      const ver = await apiRequest("POST", "/api/auth/admin-stepup", { body: { code: otpInput.trim() } });
      setStepUpToken(ver.stepUpToken);
      setStepUp(ver.stepUpToken);
      setOtpBanner("Security Clearance verified.");
      notify("2FA Step-Up Clearance verified.");
    } catch (err: any) {
      notify(err.message);
    }
  }

  async function handleToggleLock(z: ZoneModel) {
    if (!isAuthority) {
      setAuthModalOpen(true);
      return;
    }
    if (!window.confirm(`${z.recoveryLocked ? "Release" : "Engage"} Conservation Recovery Lock on ${z.name}? This action is audited.`)) {
      return;
    }
    try {
      await apiRequest("POST", `/api/zones/${z.id}/recovery-lock`, {
        stepUp: true,
        body: { locked: !z.recoveryLocked, note: "Control Centre Officer action" },
      });
      await refreshAll();
      notify(`Updated recovery lock on ${z.name}`);
    } catch (err: any) {
      if (err.code === "HP_ERR_STEPUP_REQUIRED") {
        await handleRequestStepUp();
      } else {
        notify(err.message);
      }
    }
  }

  const st = stateQuery.data;
  const zones: ZoneModel[] = st?.zones || [];
  const nodes = st?.nodes || [];
  const sosAlerts = st?.sosAlerts || [];
  const damageReports = st?.damageReports || [];
  const activeSosCount = sosAlerts.filter((a: any) => a.status !== "resolved" && a.status !== "cancelled").length;
  const criticalLocked = zones.some((z) => z.recoveryLocked || z.stressScore >= 85);

  const qLower = searchQuery.trim().toLowerCase();
  const visibleZones = qLower ? zones.filter((z) => z.name.toLowerCase().includes(qLower) || z.id.toLowerCase().includes(qLower)) : zones;

  return (
    <ControlCentreShell
      active={nav}
      onSelectNav={setNav}
      monuments={monumentsQuery.data?.monuments || []}
      selectedSiteId={selectedSiteId}
      onSelectSite={setSelectedSiteId}
      siteStatusText={activeSosCount > 0 ? "SOS Incident Active" : criticalLocked ? "Recovery Lock Engaged" : "Operational Normal"}
      siteCritical={activeSosCount > 0 || criticalLocked}
      wsConnected={wsConnected}
      demoMode={Boolean(st?.demoMode)}
      activeSosCount={activeSosCount}
      notifCount={activeSosCount + damageReports.filter((d: any) => d.status !== "resolved").length}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      user={session?.user || null}
      stepUpActive={Boolean(stepUpToken)}
      onOpenAuthModal={() => setAuthModalOpen(true)}
      onSignOut={() => {
        saveSession(null);
        setSession(null);
        setStepUp(null);
      }}
      dark={dark}
      onToggleDark={() => setDark((d) => !d)}
    >
      {toastMsg && (
        <div className="mb-4 px-4 py-2.5 rounded-lg bg-[#174C3C] text-[#F6E2BC] text-xs font-semibold shadow-sm no-print">
          {toastMsg}
        </div>
      )}

      {stateQuery.isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 animate-pulse">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
          ))}
        </div>
      ) : stateQuery.isError ? (
        <div className="p-6 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          Failed to reach HeritagePulse API ({getApiBaseUrl()}). Check connection or change API URL in Settings.
        </div>
      ) : null}

      {nav === "overview" && (
        <OverviewDashboardPage
          dark={dark}
          monument={activeMon}
          zones={visibleZones}
          nodes={nodes}
          sosAlerts={sosAlerts}
          damageReports={damageReports}
          bookingsCount={bookingsQuery.data?.bookings?.length ?? analyticsQuery.data?.ticketsTotal ?? 0}
          telemetryHistory={analyticsQuery.data?.telemetryHistory || []}
          weatherData={weatherQuery.data}
          demoMode={Boolean(st?.demoMode)}
          selectedZoneId={selectedZoneId}
          onSelectZone={setSelectedZoneId}
          onNavigate={setNav}
        />
      )}

      {nav === "map" && (
        <LiveSiteMapPage
          dark={dark}
          monument={activeMon}
          zones={visibleZones}
          nodes={nodes}
          sosAlerts={sosAlerts}
          selectedZoneId={selectedZoneId}
          onSelectZone={setSelectedZoneId}
          onToggleRecoveryLock={handleToggleLock}
        />
      )}

      {nav === "crowd" && (
        <CrowdManagementPage
          zones={visibleZones}
          onToggleLock={handleToggleLock}
          onNotifySecurity={(zid) => notify(`Patrol notification sent for zone ${zid}`)}
          onManualObservation={async (zid, occ, note) => {
            await apiRequest("POST", `/api/admin/zones/${zid}/observation`, { body: { occupancy: occ, note } });
            await refreshAll();
          }}
        />
      )}

      {nav === "bookings" && (
        <BookingManagementPage
          bookings={bookingsQuery.data?.bookings || []}
          onVerifyTicketQr={async (qrToken) => {
            const r = await apiRequest("POST", "/api/tickets/verify", { body: { qrToken } });
            await refreshAll();
            return r.valid ? `Checked in ${r.ticket.id} (${r.ticket.monument_id})` : `Invalid: ${r.reason}`;
          }}
        />
      )}

      {nav === "sos" && (
        <SosEmergencyCentrePage
          dark={dark}
          monument={activeMon}
          zones={zones}
          nodes={nodes}
          sosAlerts={sosAlerts}
          onUpdateSos={async (id, status, note) => {
            await apiRequest("PATCH", `/api/sos/${id}`, { body: { status, note } });
            await refreshAll();
            notify(`SOS ${id} -> ${status}`);
          }}
          onDeleteSos={async (id) => {
            await apiRequest("DELETE", `/api/sos/${id}`);
            await refreshAll();
            notify(`SOS ${id} deleted`);
          }}
        />
      )}

      {nav === "evacuation" && (
        <EvacuationManagementPage
          dark={dark}
          monument={activeMon}
          zones={zones}
          nodes={nodes}
          dispersalRoutes={dispersalQuery.data?.routes || []}
          incidents={evacIncidentsQuery.data?.incidents || []}
          blockedExits={blockedExits}
          onToggleBlockedExit={(id) =>
            setBlockedExits((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
          }
          onStartIncident={async (reason) => {
            if (!window.confirm("Start live evacuation incident & broadcast dispersal advisories?")) return;
            await apiRequest("POST", "/api/admin/evacuation/incidents", {
              body: { siteId: selectedSiteId, triggerReason: reason, blockedExits },
            });
            await refreshAll();
            notify("Evacuation incident activated & logged.");
          }}
          onCloseIncident={async (id) => {
            await apiRequest("PATCH", `/api/admin/evacuation/incidents/${id}`, { body: { status: "closed" } });
            await refreshAll();
            notify(`Closed evacuation ${id}`);
          }}
        />
      )}

      {nav === "weather" && (
        <WeatherMonitoringPage zones={zones} weatherData={weatherQuery.data} onRefreshWeather={() => weatherQuery.refetch()} />
      )}

      {nav === "hardware" && (
        <HardwareAndIoTPage
          nodes={nodes}
          zones={zones}
          tickets={ticketsQuery.data?.tickets || []}
          telemetryHistory={analyticsQuery.data?.telemetryHistory || []}
          onToggleNode={async (nodeId, enabled) => {
            await apiRequest("PATCH", `/api/admin/devices/${nodeId}/toggle`, { body: { enabled } });
            await refreshAll();
            notify(`Device ${nodeId} ${enabled ? "enabled" : "disabled"}`);
          }}
          onCreateTicket={async (nodeId, zoneId, title, priority) => {
            await apiRequest("POST", `/api/admin/devices/${nodeId}/ticket`, { body: { zoneId, title, priority } });
            await refreshAll();
            notify(`Created maintenance ticket for ${nodeId}`);
          }}
        />
      )}

      {nav === "damage" && (
        <DamageReportsPage
          reports={damageReports}
          onUpdateReport={async (id, status, assignedOfficerId) => {
            await apiRequest("PATCH", `/api/damage-reports/${id}`, { body: { status, assignedOfficerId } });
            await refreshAll();
            notify(`Damage report ${id} marked ${status}`);
          }}
          onDeleteReport={async (id) => {
            await apiRequest("DELETE", `/api/damage-reports/${id}`);
            await refreshAll();
            notify(`Damage report ${id} deleted`);
          }}
        />
      )}

      {nav === "tourists" && (
        <TouristsAndQrCmsPage
          qrRecords={qrQuery.data?.records || []}
          languages={langsQuery.data?.languages || []}
          qrAnalytics={qrAnalyticsQuery.data}
          onCreateQrRecord={async (payload) => {
            await apiRequest("POST", "/api/admin/heritage-qr", { body: payload });
            await refreshAll();
          }}
          onUpsertTranslation={async (recId, lang, payload) => {
            await apiRequest("PUT", `/api/admin/heritage-qr/${recId}/translations/${lang}`, { body: payload });
            await refreshAll();
          }}
          onAiTranslate={async (recId, lang) => {
            await apiRequest("POST", "/api/heritage-qr/translate", { body: { recordId: recId, targetLang: lang } });
            await refreshAll();
          }}
        />
      )}

      {nav === "reports" && (
        <ReportsAnalyticsPage
          zones={zones}
          analyticsData={analyticsQuery.data}
          onDownloadCsv={async () => {
            try {
              const csv = await apiFetchCsv("/api/admin/analytics/export?download=1");
              const blob = new Blob([csv], { type: "text/csv" });
              const u = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = u;
              a.download = "heritagepulse-analytics.csv";
              a.click();
            } catch (err: any) {
              notify(err.message);
            }
          }}
        />
      )}

      {(nav === "notifications" || nav === "audit") && (
        <NotificationsAndAuditPage
          mode={nav}
          logs={auditQuery.data?.logs || []}
          sosAlerts={sosAlerts}
          damageReports={damageReports}
        />
      )}

      {nav === "settings" && (
        <SettingsAndRbacPage
          apiUrl={getApiBaseUrl()}
          onSaveApiUrl={(u) => {
            setApiBaseUrl(u);
            refreshAll();
            notify(`API switched to ${u}`);
          }}
          users={usersQuery.data?.users || []}
          zones={zones}
          stepUpActive={Boolean(stepUpToken)}
          onRequestStepUp={handleRequestStepUp}
          onChangeRole={async (uid, role) => {
            await apiRequest("PATCH", `/api/admin/users/${uid}/role`, { stepUp: true, body: { role } });
            await qc.invalidateQueries({ queryKey: ["hp-admin-users"] });
            notify(`Updated user ${uid} role -> ${role}`);
          }}
          onUpdateThreshold={async (zoneId, warningThreshold, criticalThreshold) => {
            await apiRequest("PATCH", `/api/admin/zones/${zoneId}/thresholds`, {
              stepUp: true,
              body: { warningThreshold, criticalThreshold },
            });
            await refreshAll();
            notify(`Updated thresholds for ${zoneId}`);
          }}
        />
      )}

      {/* Officer Sign-In & Step-Up Modal */}
      {authModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#17201D] rounded-2xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-700 space-y-4 shadow-xl">
            <div className="flex justify-between items-center">
              <h2 className="text-base font-bold text-[#174C3C] dark:text-[#C59B52]">Authority Portal & Step-Up Authentication</h2>
              <button onClick={() => setAuthModalOpen(false)} className="text-xs text-slate-500">Close</button>
            </div>
            <form onSubmit={handleSignIn} className="space-y-3">
              <input value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} placeholder="Admin ID (e.g. admin1 / admin2) or Email" className="w-full text-xs border rounded-lg p-2.5 dark:bg-slate-800 dark:border-slate-700" />
              <input type="password" value={loginPass} onChange={(e) => setLoginPass(e.target.value)} placeholder="Password" className="w-full text-xs border rounded-lg p-2.5 dark:bg-slate-800 dark:border-slate-700" />
              <button type="submit" className="w-full py-2.5 rounded-lg bg-[#174C3C] text-white text-xs font-bold">
                Sign In to Authority Control Centre
              </button>
            </form>
            {session && (
              <div className="border-t pt-3 space-y-2">
                <div className="text-xs font-bold">Secondary Admin 2FA Step-Up Clearance</div>
                {otpBanner && <div className="text-[11px] font-mono text-emerald-700">{otpBanner}</div>}
                <div className="flex gap-2">
                  <button type="button" onClick={handleRequestStepUp} className="px-3 py-1.5 rounded bg-[#C59B52] text-[#174C3C] text-xs font-bold">Request Code</button>
                  <input value={otpInput} onChange={(e) => setOtpInput(e.target.value)} placeholder="6-digit OTP" className="flex-1 text-xs border rounded px-2 dark:bg-slate-800" />
                  <button type="button" onClick={handleVerifyManualStepUp} className="px-3 py-1.5 rounded bg-[#174C3C] text-white text-xs font-bold">Verify</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </ControlCentreShell>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ControlCentreWorkspace />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
