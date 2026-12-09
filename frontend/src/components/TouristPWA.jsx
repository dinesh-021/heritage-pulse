import React, { useEffect, useState } from "react";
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
} from "lucide-react";
import { saveOfflinePack, loadOfflinePack } from "../utils/offlineDb.js";
import {
  generateSimulatedBurst,
  computeTemporalMedianCanvas,
  filesToNormalizedCanvases,
} from "../utils/temporalMedian.js";

const GUIDE_TABS = [
  { id: "explore", label: "Zone Guide & Science" },
  { id: "photo", label: "Photo Queue & Eraser" },
  { id: "safety", label: "Safety & Evacuation" },
  { id: "verify", label: "Conservation & Verify" },
];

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
      label: `Elevated Load (${score}%)`,
    };
  }
  return {
    pill: "bg-emerald-50 text-emerald-800 border-emerald-200",
    bar: "bg-emerald-600",
    label: `Comfortable (${score}%)`,
  };
}

export default function TouristPWA({ state, onRefresh }) {
  const zones = state?.zones || [];
  const [subTab, setSubTab] = useState("explore");
  const [selectedZoneId, setSelectedZoneId] = useState(zones[2]?.id || "inner-sanctum");
  const [deadZoneOffline, setDeadZoneOffline] = useState(false);
  const [offlinePack, setOfflinePack] = useState(null);
  const [packStatus, setPackStatus] = useState("");

  const [sunHour, setSunHour] = useState(10);
  const [monsoonSim, setMonsoonSim] = useState(false);

  const [visitorName, setVisitorName] = useState("Dinesh A.");
  const [queueReply, setQueueReply] = useState(null);
  const [burstPreviews, setBurstPreviews] = useState([]);
  const [cleanPreview, setCleanPreview] = useState("");
  const [eraserStatus, setEraserStatus] = useState("");

  const [damageDesc, setDamageDesc] = useState("");
  const [damageReply, setDamageReply] = useState(null);
  const [tokenInput, setTokenInput] = useState("");
  const [verifyReply, setVerifyReply] = useState(null);
  const [claimInput, setClaimInput] = useState("Guide says secret gold tunnel under this pillar");
  const [factReply, setFactReply] = useState(null);

  const [tetherRadius] = useState(40);
  const [memberDist, setMemberDist] = useState(18);
  const [sosResponse, setSosResponse] = useState(null);
  const [quietPaths, setQuietPaths] = useState([]);

  useEffect(() => {
    loadOfflinePack().then((cached) => {
      if (cached) setOfflinePack(cached);
    });
    fetch("/api/artisans")
      .then((r) => r.json())
      .then((d) => {
        if (d.artisans?.[0]?.signedToken) {
          setTokenInput(d.artisans[0].signedToken);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!deadZoneOffline && selectedZoneId) {
      fetch(`/api/zones/${selectedZoneId}/quiet-path`)
        .then((r) => r.json())
        .then((d) => setQuietPaths(d.recommendations || []))
        .catch(() => {});
    }
  }, [selectedZoneId, deadZoneOffline, state]);

  const activeZones = deadZoneOffline && offlinePack ? offlinePack.zones : zones;
  const activeZone = activeZones.find((z) => z.id === selectedZoneId) || activeZones[0];
  const liveZone = zones.find((z) => z.id === selectedZoneId);

  async function handleDownloadOfflinePack() {
    setPackStatus("Syncing site pack...");
    const res = await fetch("/api/offline-pack");
    const pack = await res.json();
    await saveOfflinePack(pack);
    setOfflinePack(pack);
    setPackStatus(`Pack v${pack.site.offlinePackVersion} saved locally`);
  }

  async function handleJoinPhotoQueue(spotId) {
    const res = await fetch(`/api/photo-queue/${spotId}/join`, {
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

  async function handleReportDamage(e) {
    e.preventDefault();
    if (!damageDesc.trim()) return;
    const res = await fetch("/api/damage-reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        zoneId: selectedZoneId,
        description: damageDesc,
        reporterName: visitorName,
        hasPhoto: true,
      }),
    });
    setDamageReply(await res.json());
    setDamageDesc("");
    onRefresh();
  }

  async function handleVerifyArtisan() {
    const res = await fetch("/api/artisans/verify", {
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
    const res = await fetch("/api/fact-check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ claim: claimInput }),
    });
    setFactReply(await res.json());
  }

  async function handleTriggerSos(source = "tourist_passive_tether") {
    const smsPayload = `sos:brihad-heritage-01:${selectedZoneId}:${activeZone?.coords?.lat || 10.783},${activeZone?.coords?.lng || 79.132}`;
    if (deadZoneOffline) {
      setSosResponse({
        offlineSmsUri: `sms:+911800112202?body=${encodeURIComponent(smsPayload)}`,
        rawSms: smsPayload,
        evacuationRoute: {
          assignedExitName: activeZone?.exitGate?.name || "South Stepwell Gate (Nearest Cached Exit)",
          routeHint: "Follow cached BLE corridor markers toward South Stepwell Gate",
        },
      });
      return;
    }

    const res = await fetch("/api/sos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        zoneId: selectedZoneId,
        source,
        visitorName,
        message:
          memberDist > tetherRadius
            ? `Group tether breach (${memberDist}m > ${tetherRadius}m safe radius)`
            : "Safety assistance requested via Visitor Guide",
      }),
    });
    setSosResponse(await res.json());
    onRefresh();
  }

  const sunX = 24 + ((sunHour - 6) / 12) * 252;
  const sunY = 26 + Math.pow((sunHour - 12) / 6, 2) * 44;
  const stressTone = liveZone ? getStressTone(liveZone.stressScore, liveZone.recoveryLocked) : null;

  return (
    <div className="space-y-6">
      {/* Compact Offline Readiness Bar */}
      <div className="bg-white border border-stone-200/90 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex items-center gap-3">
          <div className="text-xs">
            <span className="font-semibold text-stone-800">Field Guide Offline Pack</span>
            <span className="text-stone-500 ml-2">
              {packStatus || (offlinePack ? `Ready (v${offlinePack.site.offlinePackVersion})` : "Cache before entering stone vaults")}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleDownloadOfflinePack}
            className="px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Sync Offline Pack
          </button>
          <button
            onClick={() => setDeadZoneOffline((v) => !v)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border inline-flex items-center gap-1.5 transition cursor-pointer ${
              deadZoneOffline
                ? "bg-rose-50 border-rose-300 text-rose-800"
                : "bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100"
            }`}
          >
            <WifiOff className="w-3.5 h-3.5" />
            {deadZoneOffline ? "Dead-Zone Mode: ON" : "Simulate Dead-Zone"}
          </button>
        </div>
      </div>

      {/* Sub-Navigation */}
      <div className="border-b border-stone-200 flex overflow-x-auto gap-6">
        {GUIDE_TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setSubTab(t.id)}
            className={`pb-3 text-sm font-medium border-b-2 whitespace-nowrap transition cursor-pointer ${
              subTab === t.id
                ? "border-amber-700 text-stone-900"
                : "border-transparent text-stone-500 hover:text-stone-800"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Zone Selector Pills (Shared Context) */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-stone-500 mr-1 inline-flex items-center gap-1">
          <MapPin className="w-3.5 h-3.5" />
          Zone Plaque:
        </span>
        {activeZones.map((z) => {
          const active = z.id === selectedZoneId;
          return (
            <button
              key={z.id}
              onClick={() => setSelectedZoneId(z.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
                active
                  ? "bg-stone-900 text-white border-stone-900"
                  : "bg-white text-stone-700 border-stone-200 hover:border-stone-400"
              }`}
            >
              {z.name}
            </button>
          );
        })}
      </div>

      {/* TAB 1: ZONE GUIDE & ANCIENT ENGINEERING */}
      {subTab === "explore" && activeZone && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-5">
            <section className="bg-white border border-stone-200/90 rounded-xl p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-amber-800">
                    QR Zone · BLE Minor #{activeZone.bleMinor}
                  </p>
                  <h2 className="font-serif text-2xl font-semibold text-stone-900 mt-0.5">
                    {activeZone.name}
                  </h2>
                </div>
                {!deadZoneOffline && stressTone && (
                  <span className={`px-2.5 py-1 rounded-full text-xs font-medium border ${stressTone.pill}`}>
                    {stressTone.label}
                  </span>
                )}
              </div>

              <p className="text-sm text-stone-600 leading-relaxed">
                {activeZone.ancientScience.historySummary}
              </p>

              {!deadZoneOffline && liveZone && (
                <div className="pt-2 space-y-2">
                  <div className="flex justify-between text-xs text-stone-600">
                    <span>Conservation Stress Budget</span>
                    <span className="font-mono tabular-nums font-medium text-stone-900">
                      {liveZone.occupancy}/{liveZone.capacity} visitors · {liveZone.stressScore}% fatigue
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-stone-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${stressTone.bar}`}
                      style={{ width: `${liveZone.stressScore}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="pt-4 border-t border-stone-100 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-stone-800 flex items-center gap-1.5">
                    <Sun className="w-4 h-4 text-amber-700" />
                    Solar Alignment Engineering
                  </div>
                  <p className="text-xs text-stone-600 leading-relaxed">
                    {activeZone.ancientScience.solarNote}
                  </p>
                </div>
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-stone-800 flex items-center gap-1.5">
                    <Droplets className="w-4 h-4 text-sky-700" />
                    Ancient Water & Climate Design
                  </div>
                  <p className="text-xs text-stone-600 leading-relaxed">
                    {activeZone.ancientScience.hydrologyNote}
                  </p>
                </div>
              </div>
            </section>

            {/* Quiet Path Recommendations */}
            <section className="bg-white border border-stone-200/90 rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
              <h3 className="text-sm font-semibold text-stone-900">Recommended Low-Stress Next Stops</h3>
              {deadZoneOffline || quietPaths.length === 0 ? (
                <p className="text-xs text-stone-500">
                  Live crowd-balanced routing resumes when mobile signal is available.
                </p>
              ) : (
                <div className="divide-y divide-stone-100">
                  {quietPaths.map((p) => (
                    <div key={p.zoneId} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-semibold text-stone-800">{p.name}</p>
                        <p className="text-stone-500">{p.walkMinutes} min walk · {p.reason}</p>
                      </div>
                      <button
                        onClick={() => setSelectedZoneId(p.zoneId)}
                        className="px-2.5 py-1 rounded-md border border-stone-200 text-stone-700 hover:bg-stone-50 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        {p.stressScore}% <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Architectural Solar & Hydrology Blueprint */}
          <div className="lg:col-span-5">
            <section className="bg-white border border-stone-200/90 rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-stone-500">
                  Interactive Architectural Elevation
                </p>
                <h3 className="font-serif text-lg font-semibold text-stone-900">
                  {activeZone.ancientScience.title}
                </h3>
              </div>

              <svg
                viewBox="0 0 300 175"
                className="w-full rounded-lg border border-stone-200 bg-[#FAF8F3]"
              >
                <defs>
                  <pattern id="draftGrid" width="15" height="15" patternUnits="userSpaceOnUse">
                    <path d="M 15 0 L 0 0 0 15" fill="none" stroke="#E7E5E0" strokeWidth="0.6" />
                  </pattern>
                </defs>
                <rect width="300" height="175" fill="url(#draftGrid)" />
                <path d="M 24 72 Q 150 -8 276 72" fill="none" stroke="#D6D3CD" strokeDasharray="3 3" />
                <circle cx={sunX} cy={sunY} r="9" fill="#D97706" />
                <line
                  x1={sunX}
                  y1={sunY}
                  x2="152"
                  y2="132"
                  stroke="#B45309"
                  strokeWidth="1.4"
                  strokeDasharray="4 3"
                />

                {/* Stone Elevation Profile */}
                <polygon
                  points="76,136 116,66 184,66 224,136"
                  fill="#E5DEC9"
                  stroke="#78716C"
                  strokeWidth="1.2"
                />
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

              <div className="space-y-3 pt-1">
                <div>
                  <div className="flex justify-between text-xs text-stone-600 mb-1">
                    <span>Time of Day Solar Angle</span>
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
                  className={`w-full py-2 rounded-lg text-xs font-medium border transition cursor-pointer ${
                    monsoonSim
                      ? "bg-sky-50 border-sky-300 text-sky-900"
                      : "bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100"
                  }`}
                >
                  {monsoonSim ? "Hide Monsoon Runoff Channel" : "Overlay Monsoon Runoff Channel"}
                </button>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: PHOTO QUEUE & TEMPORAL CROWD-ERASER */}
      {subTab === "photo" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-stone-200/90 rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <div>
              <h3 className="font-serif text-xl font-semibold text-stone-900">
                Virtual Photo-Spot Turn Queue
              </h3>
              <p className="text-xs text-stone-500 mt-1">
                Hold a 90-second viewpoint turn digitally instead of blocking narrow stone stairs.
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-700">Visitor Name</label>
              <input
                value={visitorName}
                onChange={(e) => setVisitorName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-stone-200 text-xs bg-stone-50/50"
              />
            </div>

            <div className="divide-y divide-stone-100">
              {(state?.photoSpots || []).map((spot) => (
                <div key={spot.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-stone-900">{spot.name}</p>
                    <p className="text-[11px] text-stone-500">
                      {spot.queue.length} waiting · {spot.queue.length * spot.slotSeconds}s est. wait
                    </p>
                  </div>
                  <button
                    onClick={() => handleJoinPhotoQueue(spot.id)}
                    disabled={deadZoneOffline}
                    className="px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-medium disabled:opacity-40 cursor-pointer"
                  >
                    Reserve Turn
                  </button>
                </div>
              ))}
            </div>

            {queueReply && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                Token <span className="font-mono font-semibold">{queueReply.ticketId}</span> confirmed —
                position #{queueReply.position} (wait ~{queueReply.estimatedWaitSec}s).
              </div>
            )}
          </div>

          <div className="lg:col-span-7 bg-white border border-stone-200/90 rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-serif text-xl font-semibold text-stone-900 flex items-center gap-2">
                  <Camera className="w-5 h-5 text-amber-800" />
                  Temporal Median Crowd-Eraser
                </h3>
                <p className="text-xs text-stone-500 mt-1">
                  Extracts the static stone background across burst frames without synthetic AI edits.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={handleRunSimulatedCrowdEraser}
                  className="px-3.5 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Run 5-Frame Sample
                </button>
                <label className="px-3.5 py-2 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-medium text-stone-700 cursor-pointer">
                  Upload 3+ Burst Images
                  <input type="file" multiple accept="image/*" onChange={handleUploadBurst} className="hidden" />
                </label>
              </div>
            </div>

            {eraserStatus && <p className="text-xs font-medium text-emerald-700">{eraserStatus}</p>}

            {burstPreviews.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div className="space-y-2">
                  <p className="text-xs font-medium text-stone-500">Input Burst Frames</p>
                  <div className="grid grid-cols-3 gap-2">
                    {burstPreviews.slice(0, 3).map((src, i) => (
                      <img key={i} src={src} alt={`Frame ${i + 1}`} className="rounded-lg border border-stone-200 w-full" />
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-medium text-emerald-800">Cleaned Monument Output</p>
                  {cleanPreview && (
                    <img src={cleanPreview} alt="Clean output" className="rounded-lg border border-emerald-300 w-full max-w-xs" />
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-stone-300 bg-stone-50/70 py-10 text-center text-xs text-stone-500">
                Click <strong>Run 5-Frame Sample</strong> or upload a burst of 3+ photos to test temporal crowd removal.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SAFETY, GROUP TETHER & DISPERSAL EVACUATION */}
      {subTab === "safety" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-stone-200/90 rounded-xl p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <h3 className="font-serif text-xl font-semibold text-stone-900">
              Family & Group Separation Tether
            </h3>
            <p className="text-xs text-stone-500">
              Triggers an automatic guard dispatch if a linked child or senior drifts outside the {tetherRadius}m safe boundary.
            </p>
            <div className="space-y-2 pt-2">
              <div className="flex justify-between text-xs">
                <span className="text-stone-600">Simulated Member Distance</span>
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
              className={`p-3 rounded-lg border text-xs ${
                memberDist > tetherRadius
                  ? "bg-rose-50 border-rose-200 text-rose-800"
                  : "bg-stone-50 border-stone-200 text-stone-600"
              }`}
            >
              {memberDist > tetherRadius
                ? "Boundary exceeded — automatic tether alert ready to dispatch."
                : "All linked group members within safe proximity."}
            </div>
          </div>

          <div className="bg-white border border-stone-200/90 rounded-xl p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
            <h3 className="font-serif text-xl font-semibold text-stone-900 flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-rose-700" />
              Dispersal-Balanced Emergency Assistance
            </h3>
            <p className="text-xs text-stone-500">
              Computes a low-congestion evacuation gate instead of directing everyone to the main entrance, with automatic SMS fallback when offline.
            </p>
            <button
              onClick={() => handleTriggerSos("ble_tether")}
              className="w-full py-2.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold transition cursor-pointer"
            >
              {deadZoneOffline ? "Generate Offline SMS SOS & Exit Compass" : "Request Immediate Assistance"}
            </button>

            {sosResponse && (
              <div className="p-4 rounded-lg bg-stone-50 border border-stone-200 space-y-1.5 text-xs">
                <p className="font-semibold text-stone-900">
                  Assigned Exit: {sosResponse.evacuationRoute?.assignedExitName}
                </p>
                <p className="text-stone-600">{sosResponse.evacuationRoute?.routeHint}</p>
                {sosResponse.rawSms && (
                  <p className="font-mono text-[11px] text-amber-800 bg-amber-50 p-2 rounded border border-amber-200 break-all">
                    {sosResponse.rawSms}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: CONSERVATION REPORT, ARTISAN PROVENANCE & FACT CHECK */}
      {subTab === "verify" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleReportDamage}
            className="bg-white border border-stone-200/90 rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3"
          >
            <h3 className="font-serif text-lg font-semibold text-stone-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700" />
              Report Conservation Issue
            </h3>
            <p className="text-xs text-stone-500">
              Automatically tagged to <strong>{activeZone?.name}</strong> for maintenance deduplication.
            </p>
            <textarea
              rows="3"
              value={damageDesc}
              onChange={(e) => setDamageDesc(e.target.value)}
              placeholder="Describe crack, seepage, graffiti, or loose step..."
              className="w-full rounded-lg border border-stone-200 bg-stone-50/50 p-2.5 text-xs text-stone-900"
            />
            <button
              type="submit"
              disabled={deadZoneOffline}
              className="w-full py-2 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-medium disabled:opacity-40 cursor-pointer"
            >
              Submit Triage Ticket
            </button>
            {damageReply && (
              <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5">
                Ticket <span className="font-mono font-semibold">{damageReply.ticket.id}</span> ({damageReply.ticket.category},{" "}
                {damageReply.ticket.severity}) — {damageReply.deduplicated ? `Merged (#${damageReply.ticket.reportCount})` : "Logged"}
              </p>
            )}
          </form>

          <div className="bg-white border border-stone-200/90 rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
            <h3 className="font-serif text-lg font-semibold text-stone-900 flex items-center gap-2">
              <BadgeCheck className="w-4 h-4 text-emerald-700" />
              Artisan Craft Provenance
            </h3>
            <p className="text-xs text-stone-500">
              Verify HMAC-SHA256 craft QR tags to confirm authentic origin and official fair pricing.
            </p>
            <input
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="ART-01:GI-2026:<signature>"
              className="w-full rounded-lg border border-stone-200 bg-stone-50/50 p-2 text-xs font-mono text-stone-800"
            />
            <div className="flex gap-2">
              <button
                onClick={handleVerifyArtisan}
                className="flex-1 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-medium cursor-pointer"
              >
                Verify Signature
              </button>
              <button
                onClick={() => setTokenInput("ART-01:GI-2026:fake000011112222")}
                className="px-3 py-2 rounded-lg border border-stone-200 text-xs text-stone-700 hover:bg-stone-50 cursor-pointer"
              >
                Test Forgery
              </button>
            </div>
            {verifyReply && (
              <div
                className={`p-3 rounded-lg border text-xs ${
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
                      {verifyReply.artisan.craft} · Fair Price ₹{verifyReply.artisan.fairPriceMinInr}–₹
                      {verifyReply.artisan.fairPriceMaxInr}
                    </p>
                  </>
                ) : (
                  <p>{verifyReply.reason}</p>
                )}
              </div>
            )}
          </div>

          <div className="bg-white border border-stone-200/90 rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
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
              className="w-full rounded-lg border border-stone-200 bg-stone-50/50 p-2 text-xs text-stone-800"
            />
            <div className="flex gap-2">
              <button
                onClick={handleFactCheck}
                className="flex-1 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-medium cursor-pointer"
              >
                Check Archive
              </button>
              <button
                onClick={() => setClaimInput("Attendant asking cash VIP fee because gate closing")}
                className="px-3 py-2 rounded-lg border border-stone-200 text-xs text-stone-700 hover:bg-stone-50 cursor-pointer"
              >
                Test Scam
              </button>
            </div>
            {factReply && (
              <div className="p-3 rounded-lg bg-stone-50 border border-stone-200 text-xs space-y-1">
                <span className="inline-block px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold text-[11px]">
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
