import React, { useState } from "react";
import { Server, CheckCircle2, AlertCircle, X, Wifi } from "lucide-react";
import {
  getBackendBaseUrl,
  isNativeRuntime,
  normalizeBaseUrl,
  setBackendBaseUrl,
} from "../utils/apiConfig.js";

export default function ServerConfigModal({ open, onClose, onSaved }) {
  const [urlInput, setUrlInput] = useState(() => getBackendBaseUrl() || "http://192.168.1.100:4000");
  const [testing, setTesting] = useState(false);
  const [probeResult, setProbeResult] = useState(null);

  if (!open) return null;

  const native = isNativeRuntime();

  async function handleTest(candidateRaw = urlInput) {
    const candidate = normalizeBaseUrl(candidateRaw);
    setTesting(true);
    setProbeResult(null);
    const started = performance.now();
    try {
      const target = candidate ? `${candidate}/api/health` : "/api/health";
      const res = await fetch(target, { signal: AbortSignal.timeout(5000) });
      const data = await res.json();
      const ms = Math.round(performance.now() - started);
      if (res.ok && data.status === "ok") {
        setProbeResult({
          ok: true,
          message: `Connected to ${data.site} (${ms} ms · ${data.nodesOnline ?? 0}/${data.nodesTotal ?? 0} nodes online)`,
        });
      } else {
        setProbeResult({ ok: false, message: `Server returned HTTP ${res.status}` });
      }
    } catch (err) {
      setProbeResult({
        ok: false,
        message: `Unreachable (${err.message}). Verify the backend PC is on the same Wi-Fi and port 4000 is open.`,
      });
    } finally {
      setTesting(false);
    }
  }

  function handleSave(e) {
    e.preventDefault();
    const saved = setBackendBaseUrl(urlInput);
    onSaved?.(saved);
    onClose?.();
  }

  function applyPreset(val) {
    setUrlInput(val);
    handleTest(val);
  }

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl border border-stone-200 shadow-xl p-5 space-y-4 safe-bottom">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-900 flex items-center justify-center shrink-0">
              <Server className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-serif text-lg font-semibold text-stone-900">
                Live Backend Gateway
              </h2>
              <p className="text-xs text-stone-500">
                {native ? "Android Native Runtime · Configure PC/Cloud URL" : "Browser Web Runtime"}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-stone-700">
              HeritagePulse Server URL
            </label>
            <input
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="http://192.168.1.100:4000"
              className="w-full px-3 py-2.5 rounded-xl border border-stone-200 bg-stone-50 text-xs font-mono text-stone-900"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => applyPreset("http://10.0.2.2:4000")}
              className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-[11px] font-mono text-stone-700 cursor-pointer"
            >
              Android Emulator (10.0.2.2)
            </button>
            <button
              type="button"
              onClick={() => applyPreset("http://192.168.1.100:4000")}
              className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-[11px] font-mono text-stone-700 cursor-pointer"
            >
              LAN Template (.1.100)
            </button>
            {!native && (
              <button
                type="button"
                onClick={() => applyPreset("")}
                className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-[11px] font-mono text-stone-700 cursor-pointer"
              >
                Same Origin (Dev Proxy)
              </button>
            )}
          </div>

          {probeResult && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                probeResult.ok
                  ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                  : "bg-rose-50 border-rose-200 text-rose-900"
              }`}
            >
              {probeResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{probeResult.message}</span>
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleTest()}
              disabled={testing}
              className="flex-1 py-2.5 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-semibold text-stone-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Wifi className="w-3.5 h-3.5" />
              {testing ? "Pinging..." : "Test Connection"}
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold cursor-pointer"
            >
              Save & Reconnect
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
