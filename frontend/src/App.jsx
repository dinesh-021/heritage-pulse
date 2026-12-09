import React, { useCallback, useEffect, useState } from "react";
import { Compass, LayoutDashboard } from "lucide-react";
import TouristPWA from "./components/TouristPWA.jsx";
import OpsCommandCenter from "./components/OpsCommandCenter.jsx";

export default function App() {
  const [mode, setMode] = useState("tourist");
  const [state, setState] = useState(null);
  const [wsConnected, setWsConnected] = useState(false);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch("/api/state");
      if (res.ok) setState(await res.json());
    } catch {
      // Offline mode continues using cached IndexedDB site pack inside TouristPWA
    }
  }, []);

  useEffect(() => {
    fetchState();

    const protocol = window.location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${protocol}://${window.location.host}/ws`);
    ws.onopen = () => setWsConnected(true);
    ws.onclose = () => setWsConnected(false);
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.state) setState(msg.state);
      } catch {
        // Ignore malformed frame
      }
    };
    return () => ws.close();
  }, [fetchState]);

  const siteName = state?.site?.name || "Brihad Heritage & Stepwell Complex";

  return (
    <div className="min-h-screen bg-[#F6F4EF] text-stone-900 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-stone-200/90 bg-white/95 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-stone-900 text-amber-300 flex items-center justify-center font-serif font-semibold text-lg shrink-0">
              H
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <span className="font-serif text-xl font-semibold tracking-tight text-stone-900">
                  HeritagePulse
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                    wsConnected
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-stone-100 text-stone-500 border-stone-200"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      wsConnected ? "bg-emerald-600" : "bg-stone-400"
                    }`}
                  />
                  {wsConnected ? "Live Sync" : "Offline Ready"}
                </span>
              </div>
              <p className="text-xs text-stone-500 truncate">{siteName}</p>
            </div>
          </div>

          <nav
            aria-label="Application mode"
            className="inline-flex p-1 rounded-lg bg-stone-100 border border-stone-200/80 shrink-0"
          >
            <button
              onClick={() => setMode("tourist")}
              className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
                mode === "tourist"
                  ? "bg-white text-stone-900 shadow-sm"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              Visitor Guide
            </button>
            <button
              onClick={() => setMode("ops")}
              className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
                mode === "ops"
                  ? "bg-white text-stone-900 shadow-sm"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              Operations Console
            </button>
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {mode === "tourist" ? (
          <TouristPWA state={state} onRefresh={fetchState} />
        ) : (
          <OpsCommandCenter state={state} onRefresh={fetchState} />
        )}
      </main>
    </div>
  );
}
