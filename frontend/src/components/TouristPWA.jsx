import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  WifiOff,
  Download,
  Sun,
  Droplets,
  Camera,
  ShieldAlert,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Sparkles,
  SearchCheck,
  Bluetooth,
  Radio,
  MessageSquareWarning,
  QrCode,
  RefreshCw,
  Compass,
  Lock,
} from "lucide-react";
import MonumentMap from "./MonumentMap.jsx";
import { apiFetch } from "../utils/apiConfig.js";
import {
  saveOfflinePack,
  loadOfflinePack,
  enqueueOutboxItem,
  listOutboxItems,
  removeOutboxItem,
} from "../utils/offlineDb.js";
import {
  generateSimulatedBurst,
  computeTemporalMedianCanvas,
  filesToNormalizedCanvases,
} from "../utils/temporalMedian.js";
import {
  captureMonumentPhoto,
  connectHeritageBleBeacon,
  getCurrentCoords,
  getHardwareCapabilities,
  scanNativeBleReadings,
} from "../utils/hardwareBridge.js";
import {
  BLE_CONSTANTS,
  formatSmsSosPayload,
  localizeFromBleReadings,
  parsePlaqueUri,
} from "../../../shared/protocol.js";

function getStressTone(score, locked) {
  if (locked || score >= 85) {
    return {
      pill: "bg-rose-50 text-rose-800 border-rose-200",
      bar: "bg-rose-600",
      label: locked ? `Cooling Recovery (${score}%)` : `Critical Load (${score}%)`,
    };
  }
  if (score >= 60) {
    return {
      pill: "bg-amber-50 text-amber-800 border-amber-200",
      bar: "bg-amber-600",
      label: `Elevated (${score}%)`,
    };
  }
  return {
    pill: "bg-emerald-50 text-emerald-800 border-emerald-200",
    bar: "bg-emerald-600",
    label: `Comfortable (${score}%)`,
  };
}

export default function TouristPWA({
  state,
  activeTab = "explore",
  onChangeTab,
  onRefresh,
  initialZoneId = "",
  deepLinkPayload = null,
  sendWsFrame,
}) {
  const zones = state?.zones || [];
  const [selectedZoneId, setSelectedZoneId] = useState(
    initialZoneId || zones[2]?.id || "inner-sanctum"
  );
  const [deadZoneOffline, setDeadZoneOffline] = useState(false);
  const [offlinePack, setOfflinePack] = useState(null);
  const [packStatus, setPackStatus] = useState("");
  const [outboxItems, setOutboxItems] = useState([]);

  // Hardware BLE, Camera & GPS State
  const [hwCaps] = useState(getHardwareCapabilities);
  const [bleStatus, setBleStatus] = useState("Ready to scan");
  const [bleTelemetry, setBleTelemetry] = useState(null);
  const [blePinnedZone, setBlePinnedZone] = useState(null);
  const [gpsCoords, setGpsCoords] = useState(null);
  const [plaqueInput, setPlaqueInput] = useState("");
  const [plaqueStatus, setPlaqueStatus] = useState("");
  const bleSessionRef = useRef(null);

  const [sunHour, setSunHour] = useState(10);
  const [monsoonSim, setMonsoonSim] = useState(false);

  const [visitorName, setVisitorName] = useState("Dinesh A.");
  const [queueReply, setQueueReply] = useState(null);
  const [burstPreviews, setBurstPreviews] = useState([]);
  const [cleanPreview, setCleanPreview] = useState("");
  const [eraserStatus, setEraserStatus] = useState("");

  const [damageDesc, setDamageDesc] = useState("");
  const [damagePhoto, setDamagePhoto] = useState("");
  const [damageReply, setDamageReply] = useState(null);
  const [tokenInput, setTokenInput] = useState("");
  const [verifyReply, setVerifyReply] = useState(null);
  const [claimInput, setClaimInput] = useState("Guide says secret gold tunnel under this pillar");
  const [factReply, setFactReply] = useState(null);

  const [tetherRadius] = useState(40);
  const [memberDist, setMemberDist] = useState(18);
  const [sosResponse, setSosResponse] = useState(null);
  const [quietPaths, setQuietPaths] = useState([]);

  const refreshOutbox = useCallback(async () => {
    try {
      setOutboxItems(await listOutboxItems());
    } catch {
      // ignore IndexedDB unavailable
    }
  }, []);

  const flushOutbox = useCallback(async () => {
    if (deadZoneOffline) return;
    try {
      const items = await listOutboxItems();
      for (const item of items) {
        const res = await apiFetch(item.endpoint, {
          method: item.method || "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(item.body),
        });
        if (res.ok) {
          await removeOutboxItem(item.id);
        }
      }
      await refreshOutbox();
      if (items.length > 0) onRefresh?.();
    } catch {
      // Keep queued until network recovers
    }
  }, [deadZoneOffline, onRefresh, refreshOutbox]);

  useEffect(() => {
    loadOfflinePack().then((cached) => {
      if (cached) setOfflinePack(cached);
    });
    refreshOutbox();
    apiFetch("/api/artisans")
      .then((r) => r.json())
      .then((d) => {
        if (d.artisans?.[0]?.signedToken) {
          setTokenInput(d.artisans[0].signedToken);
        }
      })
      .catch(() => {});

    return () => {
      bleSessionRef.current?.disconnect?.();
    };
  }, [refreshOutbox]);

  useEffect(() => {
    if (!deepLinkPayload) return;
    if (deepLinkPayload.kind === "zone" && deepLinkPayload.zoneId) {
      setSelectedZoneId(deepLinkPayload.zoneId);
      setPlaqueStatus(`Opened plaque -> ${deepLinkPayload.zoneId}`);
    } else if (deepLinkPayload.kind === "artisan" && deepLinkPayload.token) {
      setTokenInput(deepLinkPayload.token);
    }
  }, [deepLinkPayload]);

  useEffect(() => {
    if (!deadZoneOffline) {
      flushOutbox();
    }
  }, [deadZoneOffline, flushOutbox]);

  useEffect(() => {
    if (!deadZoneOffline && selectedZoneId) {
      apiFetch(`/api/zones/${selectedZoneId}/quiet-path`)
        .then((r) => r.json())
        .then((d) => setQuietPaths(d.recommendations || []))
        .catch(() => {});
    }
  }, [selectedZoneId, deadZoneOffline, state]);

  const activeZones = deadZoneOffline && offlinePack ? offlinePack.zones : zones;
  const activeZone = activeZones.find((z) => z.id === selectedZoneId) || activeZones[0];
  const liveZone = zones.find((z) => z.id === selectedZoneId);
  const emergencyPhone =
    offlinePack?.site?.emergencyPhone || state?.site?.emergencyPhone || "+911800112202";

  async function handleDownloadOfflinePack() {
    setPackStatus("Syncing...");
    try {
      const res = await apiFetch("/api/offline-pack");
      const pack = await res.json();
      await saveOfflinePack(pack);
      setOfflinePack(pack);
      setPackStatus(`Pack v${pack.site.offlinePackVersion} cached`);
    } catch {
      setPackStatus("Connect to backend to sync pack");
    }
  }

  async function handleConnectBleBeacon() {
    try {
      setBleStatus("Scanning ESP32 BLE GATT beacon...");
      const session = await connectHeritageBleBeacon({
        onZoneMeta(meta) {
          const targetZone =
            meta.zone || activeZones.find((z) => z.bleMinor === Number(meta.minor))?.id;
          if (targetZone) {
            setSelectedZoneId(targetZone);
            setBlePinnedZone({ zoneId: targetZone, minor: meta.minor, rssi: -60 });
            sendWsFrame?.({
              type: "ble_sighting",
              payload: { readings: [{ minor: Number(meta.minor), rssi: -60 }] },
            });
          }
          setBleStatus(`Connected: ${meta.name || meta.zone || "ESP32 Beacon"} (M#${meta.minor})`);
        },
        onLiveTelemetry(tel) {
          setBleTelemetry(tel);
        },
        onDisconnect() {
          setBleStatus("BLE beacon disconnected");
          bleSessionRef.current = null;
        },
      });
      bleSessionRef.current = session;
    } catch (err) {
      setBleStatus(err.message || "BLE scan cancelled");
    }
  }

  async function handleBleRssiSweep() {
    let readings = [{ minor: activeZone?.bleMinor || 3, rssi: -61 }];
    if (hwCaps.isNative) {
      try {
        setBleStatus("Sweeping nearby BLE beacons (2.5s)...");
        const nativeHits = await scanNativeBleReadings(2500);
        if (nativeHits.length > 0) readings = nativeHits;
      } catch (err) {
        setBleStatus(`BLE sweep fallback: ${err.message}`);
      }
    }

    if (!deadZoneOffline) {
      try {
        const res = await apiFetch("/api/ble/localize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            siteUuid: BLE_CONSTANTS.siteUuid,
            major: BLE_CONSTANTS.siteMajor,
            readings,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          setSelectedZoneId(data.zoneId);
          setBlePinnedZone(data);
          setBleStatus(
            `Pinned: ${data.zoneName} (~${data.estimatedDistanceMeters}m, Minor #${data.bleMinor})`
          );
          return;
        }
      } catch {
        // Fallback offline
      }
    }
    const localHit = localizeFromBleReadings(activeZones, readings);
    if (localHit.matched) {
      setSelectedZoneId(localHit.zoneId);
      setBlePinnedZone(localHit);
      setBleStatus(
        `Offline BLE Pin: ${localHit.zoneName} (~${localHit.estimatedDistanceMeters}m, M#${localHit.bleMinor})`
      );
    }
  }

  async function handleCaptureGps() {
    const coords = await getCurrentCoords();
    if (coords) {
      setGpsCoords(coords);
    } else {
      setPlaqueStatus("GPS unavailable inside stone vault — using BLE/zone pin.");
    }
  }

  function handleResolvePlaqueUri(e) {
    e.preventDefault();
    const parsed = parsePlaqueUri(plaqueInput, activeZones);
    if (!parsed) {
      setPlaqueStatus("Try heritagepulse://zone/brihad-heritage-01/inner-sanctum?minor=3");
      return;
    }
    if (parsed.kind === "zone" && parsed.zoneId) {
      setSelectedZoneId(parsed.zoneId);
      onChangeTab?.("explore");
      setPlaqueStatus(`Zone plaque -> ${parsed.zoneId}`);
    } else if (parsed.kind === "artisan" && parsed.token) {
      setTokenInput(parsed.token);
      onChangeTab?.("verify");
      setPlaqueStatus("Artisan provenance token loaded.");
    }
  }

  async function handleJoinPhotoQueue(spotId) {
    const res = await apiFetch(`/api/photo-queue/${spotId}/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visitorName }),
    });
    setQueueReply(await res.json());
    onRefresh();
  }

  function handleRunSimulatedCrowdEraser() {
    const canvases = generateSimulatedBurst(5);
    setBurstPreviews(canvases.map((c) => c.toDataURL()));
    const clean = computeTemporalMedianCanvas(canvases);
    setCleanPreview(clean.toDataURL());
    setEraserStatus("Removed moving visitors across 5 aligned frames.");
  }

  async function handleUploadBurst(e) {
    const files = e.target.files;
    if (!files || files.length < 3) {
      setEraserStatus("Select at least 3 burst frames of the same viewpoint.");
      return;
    }
    const canvases = await filesToNormalizedCanvases(files);
    setBurstPreviews(canvases.map((c) => c.toDataURL()));
    const clean = computeTemporalMedianCanvas(canvases);
    setCleanPreview(clean.toDataURL());
    setEraserStatus(`Processed ${canvases.length} uploaded frames via temporal median filter.`);
  }

  async function handleNativeDamagePhoto() {
    try {
      const dataUrl = await captureMonumentPhoto();
      if (dataUrl) setDamagePhoto(dataUrl);
      const coords = await getCurrentCoords();
      if (coords) setGpsCoords(coords);
    } catch {
      // Cancelled
    }
  }

  async function handleReportDamage(e) {
    e.preventDefault();
    if (!damageDesc.trim()) return;
    const payload = {
      zoneId: selectedZoneId,
      description: damageDesc,
      reporterName: visitorName,
      hasPhoto: Boolean(damagePhoto) || true,
      photoDataUrl: damagePhoto || undefined,
      coords: gpsCoords || undefined,
    };

    if (deadZoneOffline) {
      await enqueueOutboxItem({ endpoint: "/api/damage-reports", method: "POST", body: payload });
      await refreshOutbox();
      setDamageReply({
        queuedOffline: true,
        ticket: { id: "OFFLINE-QUEUED", category: "queued_sync", severity: "pending", reportCount: 1 },
      });
      setDamageDesc("");
      setDamagePhoto("");
      return;
    }

    try {
      const res = await apiFetch("/api/damage-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setDamageReply(await res.json());
      setDamageDesc("");
      setDamagePhoto("");
      onRefresh();
    } catch {
      await enqueueOutboxItem({ endpoint: "/api/damage-reports", method: "POST", body: payload });
      await refreshOutbox();
      setDamageReply({
        queuedOffline: true,
        ticket: { id: "OFFLINE-QUEUED", category: "queued_sync", severity: "pending", reportCount: 1 },
      });
      setDamageDesc("");
      setDamagePhoto("");
    }
  }

  async function handleVerifyArtisan() {
    if (deadZoneOffline && offlinePack) {
      const hit = offlinePack.artisans.find((a) => a.sampleToken === tokenInput.trim());
      setVerifyReply(
        hit
          ? { valid: true, batchCode: "OFFLINE-CACHE", artisan: hit }
          : { valid: false, reason: "Not in offline pack (connect to verify fresh batches)." }
      );
      return;
    }
    const res = await apiFetch("/api/artisans/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: tokenInput }),
    });
    setVerifyReply(await res.json());
  }

  async function handleFactCheck() {
    if (deadZoneOffline && offlinePack) {
      const q = claimInput.toLowerCase();
      const hit = offlinePack.verifiedFacts.find((f) => f.keywords.some((kw) => q.includes(kw)));
      setFactReply(
        hit || {
          verdict: "UNVERIFIED",
          officialFact: "No matching record found in offline archive.",
          source: "IndexedDB Local Archive",
        }
      );
      return;
    }
    const res = await apiFetch("/api/fact-check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ claim: claimInput }),
    });
    setFactReply(await res.json());
  }

  async function handleTriggerSos(source = "tourist_passive_tether") {
    const liveGps = gpsCoords || (await getCurrentCoords());
    if (liveGps) setGpsCoords(liveGps);

    const smsPayload = formatSmsSosPayload({
      siteId: state?.site?.id || "brihad-heritage-01",
      zoneId: selectedZoneId,
      bleMinor: activeZone?.bleMinor,
      source,
      lat: liveGps?.lat ?? activeZone?.coords?.lat ?? 10.783,
      lng: liveGps?.lng ?? activeZone?.coords?.lng ?? 79.132,
      visitorName,
    });
    const smsUri = `sms:${emergencyPhone}?body=${encodeURIComponent(smsPayload)}`;

    const sosBody = {
      zoneId: selectedZoneId,
      source,
      visitorName,
      rawSms: deadZoneOffline ? smsPayload : undefined,
      message:
        memberDist > tetherRadius
          ? `Group tether breach (${memberDist}m > ${tetherRadius}m safe radius)`
          : "Safety assistance requested via Visitor App",
    };

    if (deadZoneOffline) {
      await enqueueOutboxItem({ endpoint: "/api/sos", method: "POST", body: { rawSms: smsPayload, visitorName } });
      await refreshOutbox();
      setSosResponse({
        offlineSmsUri: smsUri,
        rawSms: smsPayload,
        evacuationRoute: {
          assignedExitName: activeZone?.exitGate?.name || "South Stepwell Gate (Cached BLE Exit)",
          routeHint: "Follow cached BLE corridor markers toward South Stepwell Gate",
        },
      });
      return;
    }

    try {
      const res = await apiFetch("/api/sos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sosBody),
      });
      const data = await res.json();
      setSosResponse({ ...data, offlineSmsUri: smsUri, rawSms: smsPayload });
      onRefresh();
    } catch {
      await enqueueOutboxItem({ endpoint: "/api/sos", method: "POST", body: { rawSms: smsPayload, visitorName } });
      await refreshOutbox();
      setSosResponse({
        offlineSmsUri: smsUri,
        rawSms: smsPayload,
        evacuationRoute: {
          assignedExitName: activeZone?.exitGate?.name || "South Stepwell Gate (Cached BLE Exit)",
          routeHint: "Network unreachable — queued and ready for native SMS launch",
        },
      });
    }
  }

  async function handleSendBlePillarSos() {
    if (!bleSessionRef.current) return;
    const wire = formatSmsSosPayload({
      siteId: state?.site?.id || "brihad-heritage-01",
      zoneId: selectedZoneId,
      bleMinor: activeZone?.bleMinor,
      source: "ble_gatt",
      visitorName,
    });
    await bleSessionRef.current.sendBleSos(wire);
    setBleStatus(`Sent BLE GATT SOS -> ${wire}`);
  }

  const sunX = 24 + ((sunHour - 6) / 12) * 252;
  const sunY = 26 + Math.pow((sunHour - 12) / 6, 2) * 44;
  const stressTone = liveZone ? getStressTone(liveZone.stressScore, liveZone.recoveryLocked) : null;

  return (
    <div className="space-y-4">
      {/* Compact Mobile Hardware, Offline & BLE Quick Bar */}
      <div className="bg-white border border-stone-200/90 rounded-2xl p-3.5 space-y-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-stone-900">Hardware & Offline Pack</span>
              {outboxItems.length > 0 && (
                <button
                  onClick={flushOutbox}
                  className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-2.5 h-2.5" />
                  {outboxItems.length} queued
                </button>
              )}
            </div>
            <p className="text-[11px] text-stone-500 truncate">
              {packStatus || (offlinePack ? `Pack v${offlinePack.site.offlinePackVersion}` : "Not cached")} · BLE:{" "}
              <span className="font-mono text-stone-700">{bleStatus}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={handleConnectBleBeacon}
              disabled={!hwCaps.hasBluetooth}
              className="px-2.5 py-1.5 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
            >
              <Bluetooth className="w-3.5 h-3.5" />
              BLE Connect
            </button>
            <button
              onClick={handleBleRssiSweep}
              className="px-2.5 py-1.5 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Radio className="w-3.5 h-3.5 text-amber-700" />
              Auto-Pin
            </button>
            <button
              onClick={handleDownloadOfflinePack}
              className="px-2.5 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Sync
            </button>
            <button
              onClick={() => setDeadZoneOffline((v) => !v)}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border inline-flex items-center gap-1 cursor-pointer ${
                deadZoneOffline
                  ? "bg-rose-50 border-rose-300 text-rose-800"
                  : "bg-stone-50 border-stone-200 text-stone-700"
              }`}
            >
              <WifiOff className="w-3.5 h-3.5" />
              {deadZoneOffline ? "Dead-Zone ON" : "Dead-Zone"}
            </button>
          </div>
        </div>

        {bleTelemetry && (
          <div className="font-mono text-[11px] bg-emerald-50 text-emerald-900 border border-emerald-200 px-2.5 py-1.5 rounded-xl">
            BLE GATT Live: occ={bleTelemetry.occ} · stress={bleTelemetry.stress}% · temp={bleTelemetry.temp}°C · hum={bleTelemetry.hum}%
          </div>
        )}

        {/* Horizontal Scrollable Zone Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
          {activeZones.map((z) => {
            const active = z.id === selectedZoneId;
            return (
              <button
                key={z.id}
                onClick={() => setSelectedZoneId(z.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border transition cursor-pointer shrink-0 ${
                  active
                    ? "bg-stone-900 text-white border-stone-900 shadow-sm"
                    : "bg-stone-50 text-stone-700 border-stone-200 hover:border-stone-400"
                }`}
              >
                {z.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Recovery Lock Banner */}
      {!deadZoneOffline && liveZone?.recoveryLocked && (
        <div className="rounded-2xl bg-rose-50 border border-rose-300 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-950">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-rose-700 shrink-0" />
            <span>
              <strong>{liveZone.name}</strong> is in Conservation Cooling Recovery ({liveZone.stressScore}% fatigue).
            </span>
          </div>
          {quietPaths[0] && (
            <button
              onClick={() => setSelectedZoneId(quietPaths[0].zoneId)}
              className="px-3 py-1.5 rounded-xl bg-rose-700 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              Go to {quietPaths[0].name} <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* TAB 1: EXPLORE (MONUMENT MAP + ZONE SCIENCE + QUIET PATHS) */}
      {activeTab === "explore" && activeZone && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 space-y-4">
            <MonumentMap
              zones={activeZones}
              selectedZoneId={selectedZoneId}
              blePinnedZoneId={blePinnedZone?.zoneId}
              onSelectZone={setSelectedZoneId}
              offline={deadZoneOffline}
            />

            <section className="bg-white border border-stone-200/90 rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-amber-800">
                    BLE Minor #{activeZone.bleMinor} · {activeZone.nodeId || "ESP32"}
                  </p>
                  <h2 className="font-serif text-2xl font-semibold text-stone-900 mt-0.5">
                    {activeZone.name}
                  </h2>
                </div>
                {!deadZoneOffline && stressTone && (
                  <span className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${stressTone.pill}`}>
                    {stressTone.label}
                  </span>
                )}
              </div>

              <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                {activeZone.ancientScience.historySummary}
              </p>

              {!deadZoneOffline && liveZone && (
                <div className="space-y-2">
                  <div className="flex justify-between text-xs text-stone-600">
                    <span>Conservation Stress Budget</span>
                    <span className="font-mono tabular-nums font-semibold text-stone-900">
                      {liveZone.occupancy}/{liveZone.capacity} visitors · {liveZone.stressScore}%
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-stone-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${stressTone.bar}`}
                      style={{ width: `${liveZone.stressScore}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-4 gap-2 pt-1">
                    {[
                      ["Temp", `${liveZone.temperatureC}°C`],
                      ["Humidity", `${liveZone.humidityPct}%`],
                      ["CO₂", `${liveZone.co2Ppm}`],
                      ["Noise", `${liveZone.noiseDb}dB`],
                    ].map(([k, v]) => (
                      <div key={k} className="rounded-xl bg-stone-50 border border-stone-200/80 p-2 text-center">
                        <div className="text-[10px] text-stone-500">{k}</div>
                        <div className="text-xs font-mono font-semibold text-stone-900 tabular-nums">{v}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-stone-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-stone-800 flex items-center gap-1.5">
                    <Sun className="w-4 h-4 text-amber-700" />
                    Solar Alignment
                  </div>
                  <p className="text-xs text-stone-600 leading-relaxed">
                    {activeZone.ancientScience.solarNote}
                  </p>
                </div>
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-stone-800 flex items-center gap-1.5">
                    <Droplets className="w-4 h-4 text-sky-700" />
                    Water & Climate
                  </div>
                  <p className="text-xs text-stone-600 leading-relaxed">
                    {activeZone.ancientScience.hydrologyNote}
                  </p>
                </div>
              </div>
            </section>
          </div>

          <div className="lg:col-span-5 space-y-4">
            {/* Interactive Solar & Hydrology Elevation */}
            <section className="bg-white border border-stone-200/90 rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-wider text-stone-500">
                  Architectural Elevation
                </p>
                <h3 className="font-serif text-lg font-semibold text-stone-900">
                  {activeZone.ancientScience.title}
                </h3>
              </div>

              <svg viewBox="0 0 300 175" className="w-full rounded-xl border border-stone-200 bg-[#FAF8F3]">
                <defs>
                  <pattern id="draftGrid" width="15" height="15" patternUnits="userSpaceOnUse">
                    <path d="M 15 0 L 0 0 0 15" fill="none" stroke="#E7E5E0" strokeWidth="0.6" />
                  </pattern>
                </defs>
                <rect width="300" height="175" fill="url(#draftGrid)" />
                <path d="M 24 72 Q 150 -8 276 72" fill="none" stroke="#D6D3CD" strokeDasharray="3 3" />
                <circle cx={sunX} cy={sunY} r="9" fill="#D97706" />
                <line x1={sunX} y1={sunY} x2="152" y2="132" stroke="#B45309" strokeWidth="1.4" strokeDasharray="4 3" />
                <polygon points="76,136 116,66 184,66 224,136" fill="#E5DEC9" stroke="#78716C" strokeWidth="1.2" />
                <rect x="136" y="92" width="28" height="44" fill="#44403C" />
                <line x1="20" y1="136" x2="280" y2="136" stroke="#57534E" strokeWidth="1.5" />
                {monsoonSim && (
                  <g>
                    <path d="M 80 134 Q 150 142 222 148" stroke="#0284C7" strokeWidth="2.4" fill="none" />
                    <rect x="220" y="138" width="54" height="22" rx="2" fill="#E0F2FE" stroke="#0284C7" />
                    <text x="247" y="152" textAnchor="middle" fontSize="8" fill="#0369A1" fontFamily="monospace">
                      CISTERN
                    </text>
                  </g>
                )}
              </svg>

              <div className="space-y-2.5">
                <div>
                  <div className="flex justify-between text-xs text-stone-600 mb-1">
                    <span>Solar Angle Time</span>
                    <span className="font-mono font-semibold text-stone-900">{sunHour}:00 hrs</span>
                  </div>
                  <input
                    type="range"
                    min="6"
                    max="18"
                    value={sunHour}
                    onChange={(e) => setSunHour(Number(e.target.value))}
                    className="w-full accent-amber-700"
                  />
                </div>
                <button
                  onClick={() => setMonsoonSim((v) => !v)}
                  className={`w-full py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    monsoonSim
                      ? "bg-sky-50 border-sky-300 text-sky-900"
                      : "bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100"
                  }`}
                >
                  {monsoonSim ? "Hide Monsoon Runoff Channel" : "Overlay Monsoon Runoff Channel"}
                </button>
              </div>
            </section>

            {/* Quiet Path Recommendations */}
            <section className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-2.5">
              <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-1.5">
                <Compass className="w-4 h-4 text-emerald-700" />
                Low-Stress Next Stops
              </h3>
              {deadZoneOffline || quietPaths.length === 0 ? (
                <p className="text-xs text-stone-500">
                  Live crowd-balanced routing resumes when connected.
                </p>
              ) : (
                <div className="divide-y divide-stone-100">
                  {quietPaths.map((p) => (
                    <div key={p.zoneId} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <p className="font-semibold text-stone-800">{p.name}</p>
                        <p className="text-[11px] text-stone-500">{p.walkMinutes} min · {p.reason}</p>
                      </div>
                      <button
                        onClick={() => setSelectedZoneId(p.zoneId)}
                        className="px-2.5 py-1.5 rounded-xl border border-stone-200 text-stone-800 font-mono font-semibold hover:bg-stone-50 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        {p.stressScore}% <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* NFC / QR Plaque Deep-Link Reader */}
            <form
              onSubmit={handleResolvePlaqueUri}
              className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-2"
            >
              <label className="text-xs font-semibold text-stone-800 flex items-center gap-1.5">
                <QrCode className="w-3.5 h-3.5 text-amber-800" />
                NFC / QR Plaque Resolver
              </label>
              <div className="flex gap-2">
                <input
                  value={plaqueInput}
                  onChange={(e) => setPlaqueInput(e.target.value)}
                  placeholder="heritagepulse://zone/.../inner-sanctum"
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-stone-200 bg-stone-50 text-xs font-mono text-stone-800"
                />
                <button
                  type="submit"
                  className="px-3 py-2 rounded-xl bg-stone-900 text-white text-xs font-semibold shrink-0 cursor-pointer"
                >
                  Open
                </button>
              </div>
              {plaqueStatus && <p className="text-[11px] text-stone-600">{plaqueStatus}</p>}
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: PHOTO QUEUE & TEMPORAL CROWD-ERASER */}
      {activeTab === "photo" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 bg-white border border-stone-200/90 rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <div>
              <h3 className="font-serif text-xl font-semibold text-stone-900">
                Virtual 90s Photo Queue
              </h3>
              <p className="text-xs text-stone-500 mt-1">
                Hold your turn digitally instead of crowding narrow stone stairs.
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-700">Visitor Name</label>
              <input
                value={visitorName}
                onChange={(e) => setVisitorName(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-stone-200 text-xs bg-stone-50/70"
              />
            </div>

            <div className="divide-y divide-stone-100">
              {(state?.photoSpots || []).map((spot) => (
                <div key={spot.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-stone-900">{spot.name}</p>
                    <p className="text-[11px] text-stone-500">
                      {spot.queue.length} waiting · {spot.queue.length * spot.slotSeconds}s wait
                    </p>
                  </div>
                  <button
                    onClick={() => handleJoinPhotoQueue(spot.id)}
                    disabled={deadZoneOffline}
                    className="px-3 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    Reserve Turn
                  </button>
                </div>
              ))}
            </div>

            {queueReply && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                Token <span className="font-mono font-semibold">{queueReply.ticketId}</span> confirmed —
                position #{queueReply.position} (wait ~{queueReply.estimatedWaitSec}s).
              </div>
            )}
          </div>

          <div className="lg:col-span-7 bg-white border border-stone-200/90 rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-serif text-xl font-semibold text-stone-900 flex items-center gap-2">
                  <Camera className="w-5 h-5 text-amber-800" />
                  Temporal Crowd-Eraser
                </h3>
                <p className="text-xs text-stone-500 mt-1">
                  Median pixel filtering removes moving crowds while preserving stone texture.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={handleRunSimulatedCrowdEraser}
                  className="px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  5-Frame Sample
                </button>
                <label className="px-3.5 py-2 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-semibold text-stone-700 cursor-pointer">
                  Pick 3+ Photos
                  <input type="file" multiple accept="image/*" onChange={handleUploadBurst} className="hidden" />
                </label>
              </div>
            </div>

            {eraserStatus && <p className="text-xs font-medium text-emerald-700">{eraserStatus}</p>}

            {burstPreviews.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                <div className="space-y-2">
                  <p className="text-xs font-medium text-stone-500">Burst Frames</p>
                  <div className="grid grid-cols-3 gap-2">
                    {burstPreviews.slice(0, 3).map((src, i) => (
                      <img key={i} src={src} alt={`Frame ${i + 1}`} className="rounded-xl border border-stone-200 w-full" />
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-medium text-emerald-800">Cleaned Monument</p>
                  {cleanPreview && (
                    <img src={cleanPreview} alt="Clean output" className="rounded-xl border border-emerald-300 w-full max-w-xs" />
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50/70 py-10 text-center text-xs text-stone-500 px-4">
                Tap <strong>5-Frame Sample</strong> or select 3+ burst photos to strip moving passersby.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SAFETY, GROUP TETHER & DISPERSAL EVACUATION */}
      {activeTab === "safety" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white border border-rose-200 rounded-2xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-serif text-xl font-semibold text-stone-900 flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-rose-700" />
                  Emergency SOS & Exit Routing
                </h3>
                <p className="text-xs text-stone-500 mt-1">
                  Dispatches guard rescue with dispersal-balanced exit routing and offline <span className="font-mono">HP1|SOS</span> SMS fallback.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                onClick={() => handleTriggerSos("ble_tether")}
                className="w-full py-3.5 px-4 rounded-2xl bg-rose-700 hover:bg-rose-800 text-white text-sm font-bold shadow-sm transition cursor-pointer"
              >
                {deadZoneOffline ? "Generate Offline HP1 SMS SOS" : "Trigger Emergency SOS Alert"}
              </button>
              <div className="flex gap-2">
                <button
                  onClick={handleCaptureGps}
                  className="flex-1 py-2 px-3 rounded-xl border border-stone-200 bg-stone-50 text-xs font-semibold text-stone-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5 text-amber-700" />
                  {gpsCoords ? `${gpsCoords.lat}, ${gpsCoords.lng}` : "Refresh GPS Pin"}
                </button>
                {bleSessionRef.current && (
                  <button
                    onClick={handleSendBlePillarSos}
                    className="flex-1 py-2 px-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-900 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Bluetooth className="w-3.5 h-3.5" />
                    BLE Pillar SOS
                  </button>
                )}
              </div>
            </div>

            {sosResponse && (
              <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200 space-y-2.5 text-xs">
                <p className="font-semibold text-stone-900">
                  Assigned Exit: {sosResponse.evacuationRoute?.assignedExitName}
                </p>
                <p className="text-stone-600">{sosResponse.evacuationRoute?.routeHint}</p>
                {sosResponse.rawSms && (
                  <p className="font-mono text-[11px] text-amber-900 bg-amber-50 p-2.5 rounded-xl border border-amber-200 break-all">
                    {sosResponse.rawSms}
                  </p>
                )}
                {sosResponse.offlineSmsUri && (
                  <a
                    href={sosResponse.offlineSmsUri}
                    className="w-full justify-center inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-stone-900 text-white font-semibold hover:bg-stone-800"
                  >
                    <MessageSquareWarning className="w-4 h-4" />
                    Send Native SMS ({emergencyPhone})
                  </a>
                )}
              </div>
            )}
          </div>

          <div className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <h3 className="font-serif text-xl font-semibold text-stone-900">
              Family & Group BLE Tether
            </h3>
            <p className="text-xs text-stone-500">
              Alerts automatically if a linked child or senior drifts outside the {tetherRadius}m safe boundary.
            </p>
            <div className="space-y-2 pt-2">
              <div className="flex justify-between text-xs">
                <span className="text-stone-600">Measured BLE Proximity</span>
                <span className={`font-mono font-semibold ${memberDist > tetherRadius ? "text-rose-700" : "text-emerald-700"}`}>
                  {memberDist} m / {tetherRadius} m limit
                </span>
              </div>
              <input
                type="range"
                min="5"
                max="80"
                value={memberDist}
                onChange={(e) => setMemberDist(Number(e.target.value))}
                className="w-full accent-stone-900"
              />
            </div>
            <div
              className={`p-3.5 rounded-xl border text-xs ${
                memberDist > tetherRadius
                  ? "bg-rose-50 border-rose-200 text-rose-800 font-medium"
                  : "bg-stone-50 border-stone-200 text-stone-600"
              }`}
            >
              {memberDist > tetherRadius
                ? "Boundary exceeded — tap Trigger Emergency SOS Alert to dispatch security."
                : "All linked group members within safe proximity."}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: CONSERVATION REPORT, ARTISAN PROVENANCE & FACT CHECK */}
      {activeTab === "verify" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form
            onSubmit={handleReportDamage}
            className="bg-white border border-stone-200/90 rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3"
          >
            <h3 className="font-serif text-lg font-semibold text-stone-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700" />
              Report Conservation Issue
            </h3>
            <p className="text-xs text-stone-500">
              Geo-tagged to <strong>{activeZone?.name}</strong>. Queues locally in IndexedDB if offline.
            </p>
            <textarea
              rows="3"
              value={damageDesc}
              onChange={(e) => setDamageDesc(e.target.value)}
              placeholder="Describe crack, seepage, graffiti, or loose step..."
              className="w-full rounded-xl border border-stone-200 bg-stone-50/70 p-2.5 text-xs text-stone-900"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleNativeDamagePhoto}
                className="flex-1 py-2 px-3 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-semibold text-stone-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                {damagePhoto ? "Retake Photo" : "Camera Photo"}
              </button>
              <button
                type="button"
                onClick={handleCaptureGps}
                className="px-3 py-2 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-semibold text-stone-700 inline-flex items-center gap-1 cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5" />
                {gpsCoords ? "GPS OK" : "GPS"}
              </button>
            </div>
            {damagePhoto && (
              <img src={damagePhoto} alt="Captured conservation evidence" className="w-full h-28 object-cover rounded-xl border border-stone-200" />
            )}
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold cursor-pointer"
            >
              {deadZoneOffline ? "Queue Offline Triage Ticket" : "Submit Triage Ticket"}
            </button>
            {damageReply && (
              <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">
                {damageReply.queuedOffline ? (
                  "Saved to IndexedDB outbox — auto-syncs when online."
                ) : (
                  <>
                    Ticket <span className="font-mono font-semibold">{damageReply.ticket.id}</span> (
                    {damageReply.ticket.category}, {damageReply.ticket.severity}) —{" "}
                    {damageReply.deduplicated ? `Merged (#${damageReply.ticket.reportCount})` : "Logged"}
                  </>
                )}
              </p>
            )}
          </form>

          <div className="bg-white border border-stone-200/90 rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
            <h3 className="font-serif text-lg font-semibold text-stone-900 flex items-center gap-2">
              <BadgeCheck className="w-4 h-4 text-emerald-700" />
              Artisan Craft Provenance
            </h3>
            <p className="text-xs text-stone-500">
              Verify HMAC-SHA256 craft QR tags or <span className="font-mono">heritagepulse://artisan/...</span> URIs.
            </p>
            <input
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="ART-01:GI-2026:<signature>"
              className="w-full rounded-xl border border-stone-200 bg-stone-50/70 p-2.5 text-xs font-mono text-stone-800"
            />
            <div className="flex gap-2">
              <button
                onClick={handleVerifyArtisan}
                className="flex-1 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold cursor-pointer"
              >
                Verify Signature
              </button>
              <button
                onClick={() => setTokenInput("ART-01:GI-2026:fake000011112222")}
                className="px-3 py-2.5 rounded-xl border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
              >
                Forgery
              </button>
            </div>
            {verifyReply && (
              <div
                className={`p-3 rounded-xl border text-xs ${
                  verifyReply.valid
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : "bg-rose-50 border-rose-200 text-rose-900"
                }`}
              >
                {verifyReply.valid ? (
                  <>
                    <p className="font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> {verifyReply.artisan.name}
                    </p>
                    <p className="mt-0.5">
                      {verifyReply.artisan.craft} · Fair ₹{verifyReply.artisan.fairPriceMinInr}–₹
                      {verifyReply.artisan.fairPriceMaxInr}
                    </p>
                  </>
                ) : (
                  <p>{verifyReply.reason}</p>
                )}
              </div>
            )}
          </div>

          <div className="bg-white border border-stone-200/90 rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
            <h3 className="font-serif text-lg font-semibold text-stone-900 flex items-center gap-2">
              <SearchCheck className="w-4 h-4 text-stone-700" />
              Claim & Rate Fact-Check
            </h3>
            <p className="text-xs text-stone-500">
              Cross-check unofficial guide stories or cash-fee claims against ASI site records.
            </p>
            <input
              value={claimInput}
              onChange={(e) => setClaimInput(e.target.value)}
              className="w-full rounded-xl border border-stone-200 bg-stone-50/70 p-2.5 text-xs text-stone-800"
            />
            <div className="flex gap-2">
              <button
                onClick={handleFactCheck}
                className="flex-1 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold cursor-pointer"
              >
                Check Archive
              </button>
              <button
                onClick={() => setClaimInput("Attendant asking cash VIP fee because gate closing")}
                className="px-3 py-2.5 rounded-xl border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
              >
                Scam
              </button>
            </div>
            {factReply && (
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-xs space-y-1">
                <span className="inline-block px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-semibold text-[11px]">
                  {factReply.verdict}
                </span>
                <p className="text-stone-700 leading-relaxed">{factReply.officialFact}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
