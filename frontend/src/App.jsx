import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Compass,
  LayoutDashboard,
  Server,
  Map as MapIcon,
  Camera,
  ShieldAlert,
  Wrench,
  Activity,
  GitBranch,
  ClipboardList,
  Cpu,
  AlertTriangle,
} from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { StatusBar, Style } from "@capacitor/status-bar";
import { SplashScreen } from "@capacitor/splash-screen";
import TouristPWA from "./components/TouristPWA.jsx";
import OpsCommandCenter from "./components/OpsCommandCenter.jsx";
import ServerConfigModal from "./components/ServerConfigModal.jsx";
import {
  apiFetch,
  getBackendBaseUrl,
  isNativeRuntime,
  wsUrl,
} from "./utils/apiConfig.js";
import {
  getNetworkOnlineStatus,
  subscribeNetworkChanges,
} from "./utils/hardwareBridge.js";
import { parsePlaqueUri } from "../../shared/protocol.js";

function getInitialZoneFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get("zone") || "";
  } catch {
    return "";
  }
}

const VISITOR_NAV = [
  { id: "explore", label: "Explore", icon: MapIcon },
  { id: "photo", label: "Photo", icon: Camera },
  { id: "safety", label: "Safety", icon: ShieldAlert },
  { id: "verify", label: "Conserve", icon: Wrench },
];

const OPS_NAV = [
  { id: "twin", label: "Twin", icon: Activity },
  { id: "simulator", label: "Surge Sim", icon: GitBranch },
  { id: "dispatch", label: "Dispatch", icon: ClipboardList },
  { id: "hardware", label: "Wi-Fi LAN", icon: Cpu },
];

export default function App() {
  const [mode, setMode] = useState("tourist");
  const [visitorTab, setVisitorTab] = useState("explore");
  const [opsTab, setOpsTab] = useState("twin");

  const [state, setState] = useState(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [networkOnline, setNetworkOnline] = useState(true);
  const [backendReachable, setBackendReachable] = useState(true);
  const [backendError, setBackendError] = useState("");
  const [serverModalOpen, setServerModalOpen] = useState(false);
  const [serverRevision, setServerRevision] = useState(0);
  const [wsFrames, setWsFrames] = useState([]);
  const [deepLinkPayload, setDeepLinkPayload] = useState(null);
  const [initialZoneId] = useState(getInitialZoneFromUrl);
  const wsRef = useRef(null);

  const fetchState = useCallback(async () => {
    try {
      const res = await apiFetch("/api/state", {
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      setState(await res.json());
      setBackendReachable(true);
      setBackendError("");
    } catch (err) {
      setBackendReachable(false);
      setBackendError(err?.message || "Backend unreachable");
    }
  }, []);

  const recordWsFrame = useCallback((direction, frame) => {
    setWsFrames((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        direction,
        type: frame.type || frame.event || "unknown",
        seq: frame.seq ?? "-",
        timestamp: frame.timestamp || frame.serverTime || new Date().toISOString(),
        payload: frame.payload || frame.error || null,
      },
      ...prev.slice(0, 14),
    ]);
  }, []);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
      StatusBar.setBackgroundColor({ color: "#1C1917" }).catch(() => {});
      SplashScreen.hide().catch(() => {});
    }

    getNetworkOnlineStatus().then(setNetworkOnline);
    let removeNetListener = null;
    subscribeNetworkChanges((online) => {
      setNetworkOnline(online);
      if (online) fetchState();
    }).then((unsub) => {
      removeNetListener = unsub;
    });

    const backHandle = CapApp.addListener("backButton", () => {
      if (serverModalOpen) {
        setServerModalOpen(false);
        return;
      }
      if (mode === "ops") {
        setMode("tourist");
        return;
      }
      if (visitorTab !== "explore") {
        setVisitorTab("explore");
        return;
      }
      CapApp.exitApp().catch(() => {});
    });

    const linkHandle = CapApp.addListener("appUrlOpen", (event) => {
      const parsed = parsePlaqueUri(event.url, state?.zones || []);
      if (parsed) {
        setMode("tourist");
        setDeepLinkPayload({ ...parsed, receivedAt: Date.now() });
        setVisitorTab(parsed.kind === "artisan" ? "verify" : "explore");
      }
    });

    return () => {
      removeNetListener?.();
      backHandle.then((h) => h.remove()).catch(() => {});
      linkHandle.then((h) => h.remove()).catch(() => {});
    };
  }, [fetchState, mode, serverModalOpen, state?.zones, visitorTab]);

  useEffect(() => {
    fetchState();

    let ws;
    try {
      ws = new WebSocket(wsUrl("/ws"));
      wsRef.current = ws;
      ws.onopen = () => {
        setWsConnected(true);
        setBackendReachable(true);
        setBackendError("");
        ws.send(JSON.stringify({ type: "subscribe", channels: ["all"] }));
      };
      ws.onclose = () => {
        setWsConnected(false);
        wsRef.current = null;
      };
      ws.onerror = () => {
        setWsConnected(false);
      };
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.state) setState(msg.state);
          recordWsFrame("in", msg);
        } catch {
          // Ignore malformed frame
        }
      };
    } catch {
      setWsConnected(false);
    }

    const pingTimer = setInterval(() => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "ping", clientTime: Date.now() }));
      }
    }, 20_000);

    return () => {
      clearInterval(pingTimer);
      ws?.close();
    };
  }, [fetchState, recordWsFrame, serverRevision]);

  const sendWsFrame = useCallback(
    (frame) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify(frame));
        recordWsFrame("out", frame);
        return true;
      }
      return false;
    },
    [recordWsFrame]
  );

  const siteName = state?.site?.name || "Brihad Heritage & Stepwell";
  const currentBase = getBackendBaseUrl();
  const activeNavItems = mode === "tourist" ? VISITOR_NAV : OPS_NAV;
  const activeNavValue = mode === "tourist" ? visitorTab : opsTab;
  const setActiveNavValue = mode === "tourist" ? setVisitorTab : setOpsTab;

  return (
    <div className="min-h-screen bg-[#F6F4EF] text-stone-900 flex flex-col pb-24">
      {/* Native-Friendly Mobile Top App Bar */}
      <header className="sticky top-0 z-30 border-b border-stone-200/90 bg-white/95 backdrop-blur safe-top">
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-stone-900 text-amber-300 flex items-center justify-center font-serif font-semibold text-base sm:text-lg shrink-0 shadow-sm">
              H
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-serif text-lg sm:text-xl font-semibold tracking-tight text-stone-900 truncate">
                  HeritagePulse
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${
                    wsConnected
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : networkOnline
                        ? "bg-amber-50 text-amber-800 border-amber-200"
                        : "bg-rose-50 text-rose-800 border-rose-200"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      wsConnected
                        ? "bg-emerald-600"
                        : networkOnline
                          ? "bg-amber-600"
                          : "bg-rose-600"
                    }`}
                  />
                  {wsConnected ? "Live" : networkOnline ? "Syncing" : "Offline"}
                </span>
              </div>
              <p className="text-[11px] text-stone-500 truncate">{siteName}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setServerModalOpen(true)}
              title="Configure Live Backend URL"
              className={`p-2 rounded-xl border text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition ${
                backendReachable
                  ? "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                  : "border-rose-300 bg-rose-50 text-rose-800"
              }`}
            >
              <Server className="w-3.5 h-3.5" />
              <span className="hidden sm:inline font-mono text-[11px]">
                {currentBase ? new URL(currentBase).host : "Gateway"}
              </span>
            </button>

            <nav
              aria-label="Application mode"
              className="inline-flex p-0.5 rounded-xl bg-stone-100 border border-stone-200/80"
            >
              <button
                onClick={() => setMode("tourist")}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer ${
                  mode === "tourist"
                    ? "bg-white text-stone-900 shadow-sm"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span className="hidden xs:inline sm:inline">Visitor</span>
              </button>
              <button
                onClick={() => setMode("ops")}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer ${
                  mode === "ops"
                    ? "bg-white text-stone-900 shadow-sm"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                <span className="hidden xs:inline sm:inline">Ops</span>
              </button>
            </nav>
          </div>
        </div>
      </header>

      {/* Live Backend Connection Prompt (especially helpful on Android APK first boot) */}
      {!backendReachable && (
        <div className="max-w-5xl w-full mx-auto px-3.5 sm:px-6 pt-3">
          <div className="rounded-2xl bg-amber-50 border border-amber-300 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  {isNativeRuntime()
                    ? "Connect Android App to Live HeritagePulse Server"
                    : "HeritagePulse Backend Unreachable"}
                </p>
                <p className="text-[11px] text-amber-800">
                  Target: <span className="font-mono">{currentBase || "same-origin"}</span> ({backendError || "offline"})
                </p>
              </div>
            </div>
            <button
              onClick={() => setServerModalOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-stone-900 text-white text-xs font-semibold cursor-pointer"
            >
              Set Server IP
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-3.5 sm:px-6 py-4 sm:py-6">
        {mode === "tourist" ? (
          <TouristPWA
            state={state}
            activeTab={visitorTab}
            onChangeTab={setVisitorTab}
            onRefresh={fetchState}
            initialZoneId={initialZoneId}
            deepLinkPayload={deepLinkPayload}
            sendWsFrame={sendWsFrame}
          />
        ) : (
          <OpsCommandCenter
            state={state}
            activeTab={opsTab}
            onRefresh={fetchState}
            wsConnected={wsConnected}
            wsFrames={wsFrames}
            sendWsFrame={sendWsFrame}
          />
        )}
      </main>

      {/* Mobile-First Bottom Tab Navigation */}
      <footer className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-stone-200 safe-bottom shadow-[0_-4px_20px_rgba(28,25,23,0.06)]">
        <div className="max-w-xl mx-auto grid grid-cols-4 h-16 px-2">
          {activeNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeNavValue === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveNavValue(item.id)}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl my-1 transition cursor-pointer ${
                  active
                    ? mode === "tourist"
                      ? "text-amber-800 bg-amber-50/90 font-semibold"
                      : "text-stone-900 bg-stone-100 font-semibold"
                    : "text-stone-500 hover:text-stone-800"
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </footer>

      <ServerConfigModal
        open={serverModalOpen}
        onClose={() => setServerModalOpen(false)}
        onSaved={() => setServerRevision((v) => v + 1)}
      />
    </div>
  );
}
