import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { jsPDF } from "jspdf";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { QrCode, Download, FileDown, Languages, Sparkles, CheckCircle2, Printer, Plus, ShieldCheck } from "lucide-react";
import type { HeritageQrRecord, SupportedLanguage, ZoneModel } from "../types/heritage";

export const TouristsAndQrCmsPage: React.FC<{
  qrRecords: HeritageQrRecord[];
  languages: SupportedLanguage[];
  qrAnalytics: any;
  onCreateQrRecord: (payload: any) => Promise<void>;
  onUpsertTranslation: (recordId: string, lang: string, payload: any) => Promise<void>;
  onAiTranslate: (recordId: string, lang: string) => Promise<void>;
}> = ({ qrRecords, languages, qrAnalytics, onCreateQrRecord, onUpsertTranslation, onAiTranslate }) => {
  const [selectedId, setSelectedId] = useState(qrRecords[0]?.id || "");
  const [editLang, setEditLang] = useState("ta");
  const [qrPngUrl, setQrPngUrl] = useState("");
  const [creating, setCreating] = useState(false);

  const selected = qrRecords.find((r) => r.id === selectedId) || qrRecords[0] || null;
  const activeTr = selected?.translations.find((t) => t.lang === editLang) || selected?.translations[0] || null;

  const [trTitle, setTrTitle] = useState("");
  const [trSub, setTrSub] = useState("");
  const [trHistory, setTrHistory] = useState("");
  const [trArch, setTrArch] = useState("");
  const [trCult, setTrCult] = useState("");
  const [trAudio, setTrAudio] = useState("");
  const [trStatus, setTrStatus] = useState("approved");
  const [newTitle, setNewTitle] = useState("");
  const [newCity, setNewCity] = useState("");
  const [newCat, setNewCat] = useState("temples");
  const [newQr, setNewQr] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    const tr = selected?.translations.find((t) => t.lang === editLang);
    setTrTitle(tr?.title || "");
    setTrSub(tr?.subtitle || "");
    setTrHistory(tr?.originHistory || "");
    setTrArch(tr?.architecturalSignificance || "");
    setTrCult(tr?.culturalImportance || "");
    setTrAudio(tr?.audioScript || "");
    setTrStatus(tr?.status || "approved");
  }, [selected?.id, editLang, activeTr?.updatedAt]);

  useEffect(() => {
    if (!selected?.qrCode) return;
    QRCode.toDataURL(`heritagepulse://qr/${selected.qrCode}`, { width: 320, margin: 2, color: { dark: "#174C3C", light: "#FFFFFF" } })
      .then(setQrPngUrl)
      .catch(() => {});
  }, [selected?.qrCode]);

  function downloadQrPng() {
    if (!qrPngUrl || !selected) return;
    const a = document.createElement("a");
    a.href = qrPngUrl;
    a.download = `${selected.qrCode}.png`;
    a.click();
  }

  function downloadQrPdf() {
    if (!qrPngUrl || !selected) return;
    const doc = new jsPDF();
    doc.setFillColor(23, 76, 60);
    doc.rect(0, 0, 210, 32, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(18);
    doc.text("HERITAGEPULSE · OFFICIAL HERITAGE QR PLAQUE", 15, 20);
    doc.setTextColor(32, 40, 36);
    doc.setFontSize(16);
    doc.text(selected.translation?.title || selected.qrCode, 15, 48);
    doc.setFontSize(11);
    doc.text(`${selected.city}, ${selected.region} · ${selected.era}`, 15, 56);
    doc.addImage(qrPngUrl, "PNG", 55, 70, 100, 100);
    doc.setFontSize(14);
    doc.text(`Heritage ID: ${selected.qrCode}`, 68, 182);
    doc.setFontSize(10);
    doc.text("Scan with HeritagePulse Android App for Tamil, Hindi, English & 17 Native Languages.", 25, 195);
    doc.save(`${selected.qrCode}-plaque.pdf`);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2"><QrCode size={20} className="text-[#174C3C]" /> Tourists, QR Plaque Registry & Multilingual Studio</h1>
          <p className="text-xs text-slate-500">Create QR heritage plaques, download PNG/PDF plates, manage translations across 17 languages without altering physical QR IDs</p>
        </div>
        <button onClick={() => setCreating((v) => !v)} className="px-3 py-1.5 rounded-lg bg-[#174C3C] text-white text-xs font-bold flex items-center gap-1">
          <Plus size={14} /> New QR Heritage Record
        </button>
      </div>

      {msg && <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-200 border border-emerald-300">{msg}</div>}

      {creating && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onCreateQrRecord({ title: newTitle, city: newCity, category: newCat, qrCode: newQr || undefined, lang: "en" });
            setCreating(false);
            setNewTitle("");
            setNewCity("");
            setNewQr("");
            setMsg("Created new QR-linked Heritage record cleanly.");
          }}
          className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3"
        >
          <input required value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Monument / Artifact Title" className="text-xs border rounded-lg p-2 dark:bg-slate-800 dark:border-slate-700" />
          <input required value={newCity} onChange={(e) => setNewCity(e.target.value)} placeholder="City (e.g. Madurai)" className="text-xs border rounded-lg p-2 dark:bg-slate-800 dark:border-slate-700" />
          <input value={newQr} onChange={(e) => setNewQr(e.target.value)} placeholder="Optional QR ID (HP-QR-...)" className="text-xs border rounded-lg p-2 font-mono dark:bg-slate-800 dark:border-slate-700" />
          <div className="flex gap-2">
            <select value={newCat} onChange={(e) => setNewCat(e.target.value)} className="flex-1 text-xs border rounded-lg p-2 dark:bg-slate-800 dark:border-slate-700">
              <option value="temples">Temples</option>
              <option value="ancient_cities">Ancient Cities</option>
              <option value="artifacts">Artifacts</option>
              <option value="heritage_sites">Heritage Sites</option>
            </select>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#C59B52] text-[#174C3C] text-xs font-bold">Create</button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Left List + QR Card */}
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-2 max-h-72 overflow-y-auto">
            <div className="text-xs font-bold text-slate-500 px-1">QR Heritage Catalog ({qrRecords.length})</div>
            {qrRecords.map((r) => (
              <button
                key={r.id}
                onClick={() => setSelectedId(r.id)}
                className={`w-full text-left p-2.5 rounded-lg border text-xs ${selected?.id === r.id ? "border-[#174C3C] bg-emerald-50/70 dark:bg-emerald-950/30" : "border-slate-200 dark:border-slate-700"}`}
              >
                <div className="flex justify-between font-bold">
                  <span>{r.translation?.title || r.qrCode}</span>
                  <span className="font-mono text-[#C59B52]">{r.scanCount} scans</span>
                </div>
                <div className="font-mono text-[10.5px] text-slate-500 mt-0.5">{r.qrCode} · {r.availableLanguages.length} languages</div>
              </button>
            ))}
          </div>

          {selected && (
            <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4 text-center space-y-3">
              <div className="text-xs font-mono font-bold text-[#174C3C] dark:text-[#C59B52]">PHYSICAL PLAQUE QR CODE</div>
              {qrPngUrl && <img src={qrPngUrl} alt={selected.qrCode} className="w-44 h-44 mx-auto rounded-lg border p-1 bg-white" />}
              <div className="font-mono text-xs font-bold">{selected.qrCode}</div>
              <div className="flex gap-2 justify-center">
                <button onClick={downloadQrPng} className="px-3 py-1.5 rounded-lg bg-[#174C3C] text-white text-xs font-bold flex items-center gap-1">
                  <Download size={13} /> PNG
                </button>
                <button onClick={downloadQrPdf} className="px-3 py-1.5 rounded-lg bg-[#C59B52] text-[#174C3C] text-xs font-bold flex items-center gap-1">
                  <FileDown size={13} /> PDF Plaque
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Multilingual Content Editor */}
        {selected && (
          <div className="xl:col-span-2 bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Languages size={17} className="text-[#174C3C] dark:text-[#C59B52]" />
                <select value={editLang} onChange={(e) => setEditLang(e.target.value)} className="text-xs border rounded-lg px-2.5 py-1.5 font-semibold dark:bg-slate-800 dark:border-slate-700">
                  {languages.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.nativeName} ({l.name}) {l.dir === "rtl" ? "· RTL" : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={async () => {
                    await onAiTranslate(selected.id, editLang);
                    setMsg(`Generated Workers AI translation in ${editLang} (marked pending review).`);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-sky-700 text-white text-xs font-bold flex items-center gap-1"
                >
                  <Sparkles size={13} /> AI Draft Translation
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <input value={trTitle} onChange={(e) => setTrTitle(e.target.value)} placeholder="Localized Monument Title" className="text-xs border rounded-lg p-2 dark:bg-slate-800 dark:border-slate-700" />
              <input value={trSub} onChange={(e) => setTrSub(e.target.value)} placeholder="Subtitle / Era & Region" className="text-xs border rounded-lg p-2 dark:bg-slate-800 dark:border-slate-700" />
            </div>
            <textarea rows={3} value={trHistory} onChange={(e) => setTrHistory(e.target.value)} placeholder="Origin & Historical Background" className="w-full text-xs border rounded-lg p-2 dark:bg-slate-800 dark:border-slate-700" />
            <textarea rows={2} value={trArch} onChange={(e) => setTrArch(e.target.value)} placeholder="Architectural Significance" className="w-full text-xs border rounded-lg p-2 dark:bg-slate-800 dark:border-slate-700" />
            <textarea rows={2} value={trCult} onChange={(e) => setTrCult(e.target.value)} placeholder="Cultural Importance & Traditions" className="w-full text-xs border rounded-lg p-2 dark:bg-slate-800 dark:border-slate-700" />
            <textarea rows={2} value={trAudio} onChange={(e) => setTrAudio(e.target.value)} placeholder="Audio Narration & Subtitles Script" className="w-full text-xs border rounded-lg p-2 dark:bg-slate-800 dark:border-slate-700" />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <select value={trStatus} onChange={(e) => setTrStatus(e.target.value)} className="text-xs border rounded-lg px-2.5 py-1.5 dark:bg-slate-800 dark:border-slate-700">
                <option value="approved">Approved</option>
                <option value="pending_review">Pending Review</option>
                <option value="draft">Draft</option>
              </select>
              <button
                onClick={async () => {
                  await onUpsertTranslation(selected.id, editLang, {
                    title: trTitle, subtitle: trSub, originHistory: trHistory, architecturalSignificance: trArch, culturalImportance: trCult, audioScript: trAudio, status: trStatus,
                  });
                  setMsg(`Saved & ${trStatus} translation (${editLang}) without modifying physical QR ${selected.qrCode}.`);
                }}
                className="px-4 py-2 rounded-lg bg-[#174C3C] text-white text-xs font-bold flex items-center gap-1"
              >
                <CheckCircle2 size={14} /> Save & Approve Content
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Scan Stats */}
      {qrAnalytics?.topLocations?.length > 0 && (
        <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <h2 className="text-sm font-bold mb-3">QR Scanning Statistics by Heritage Plaque</h2>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={qrAnalytics.topLocations}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.35} />
                <XAxis dataKey="qr_code" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="scan_count" fill="#174C3C" radius={[4, 4, 0, 0]} name="QR Scans" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
};

export const ReportsAnalyticsPage: React.FC<{
  zones: ZoneModel[];
  analyticsData: any;
  onDownloadCsv: () => void;
}> = ({ zones, analyticsData, onDownloadCsv }) => {
  const hist = (analyticsData?.telemetryHistory || []).slice(-18).map((h: any, i: number) => ({
    t: String(h.recorded_at || "").slice(11, 16) || `#${i + 1}`,
    occupancy: h.occupancy,
    stress: h.stress_score,
  }));

  function downloadPdfSummary() {
    const doc = new jsPDF();
    doc.setFillColor(23, 76, 60);
    doc.rect(0, 0, 210, 26, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16);
    doc.text("HeritagePulse Control Centre · Operations Report", 14, 17);
    doc.setTextColor(32, 40, 36);
    doc.setFontSize(11);
    doc.text(`Generated: ${new Date().toISOString()}`, 14, 36);
    zones.forEach((z, idx) => {
      doc.text(`${z.name}: ${z.occupancy}/${z.capacity} visitors | Stress ${z.stressScore}% | Temp ${z.temperatureC}C | Exit ${z.exitGate?.name}`, 14, 48 + idx * 10);
    });
    doc.save("heritagepulse-operations-report.pdf");
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 no-print">
        <div>
          <h1 className="text-xl font-bold">Reports & Conservation Analytics</h1>
          <p className="text-xs text-slate-500">Export SQL telemetry & compliance summaries as CSV, PDF, or print view</p>
        </div>
        <div className="flex gap-2">
          <button onClick={onDownloadCsv} className="px-3 py-1.5 rounded-lg bg-[#174C3C] text-white text-xs font-bold flex items-center gap-1"><Download size={13} /> Export CSV</button>
          <button onClick={downloadPdfSummary} className="px-3 py-1.5 rounded-lg bg-[#C59B52] text-[#174C3C] text-xs font-bold flex items-center gap-1"><FileDown size={13} /> Export PDF</button>
          <button onClick={() => window.print()} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1"><Printer size={13} /> Print</button>
        </div>
      </div>

      <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <h2 className="text-sm font-bold mb-3">Historical Telemetry Occupancy & Conservation Stress</h2>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={hist.length ? hist : zones.map((z) => ({ t: z.name.split(" ")[0], occupancy: z.occupancy, stress: z.stressScore }))}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.35} />
              <XAxis dataKey="t" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip />
              <Bar dataKey="occupancy" fill="#174C3C" name="Occupancy" />
              <Bar dataKey="stress" fill="#C59B52" name="Stress %" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

export const NotificationsAndAuditPage: React.FC<{
  mode: "notifications" | "audit";
  logs: any[];
  sosAlerts: any[];
  damageReports: any[];
}> = ({ mode, logs, sosAlerts, damageReports }) => {
  if (mode === "notifications") {
    const items = [
      ...sosAlerts.map((s) => ({ kind: "SOS Emergency", msg: `${s.id} in ${s.zoneId}: ${s.message}`, time: s.createdAt, tone: "border-red-400 bg-red-50/50 dark:bg-red-950/30" })),
      ...damageReports.map((d) => ({ kind: "Damage Report", msg: `${d.id} (${d.category}, ${d.severity}): ${d.description}`, time: d.createdAt, tone: "border-amber-300 bg-amber-50/50 dark:bg-amber-950/30" })),
    ];
    return (
      <div className="space-y-3">
        <h1 className="text-xl font-bold">Notifications & Operational Alerts</h1>
        {items.map((it, idx) => (
          <div key={idx} className={`p-3 rounded-xl border ${it.tone} text-xs`}>
            <div className="flex justify-between font-bold"><span>{it.kind}</span><span className="font-mono text-[10px]">{it.time}</span></div>
            <div className="mt-1">{it.msg}</div>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Tamper-Evident Security & Safety Audit Trail</h1>
      <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-[#F4F6F5] dark:bg-slate-800 text-left">
            <tr>
              <th className="p-3">Timestamp</th>
              <th className="p-3">Actor & Role</th>
              <th className="p-3">Action</th>
              <th className="p-3">Target</th>
              <th className="p-3">Details</th>
            </tr>
          </thead>
          <tbody>
            {logs.length === 0 ? (
              <tr><td colSpan={5} className="p-6 text-center text-slate-500">Sign in as Super Admin (`admin`) to view protected audit logs.</td></tr>
            ) : (
              logs.map((l, i) => (
                <tr key={l.id || i} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="p-3 font-mono text-[11px]">{l.createdAt}</td>
                  <td className="p-3">{l.actorUserId || "system"} ({l.actorRole})</td>
                  <td className="p-3 font-bold font-mono">{l.action}</td>
                  <td className="p-3 font-mono">{l.targetType}:{l.targetId}</td>
                  <td className="p-3 font-mono text-[11px]">{JSON.stringify(l.details || {})}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const SettingsAndRbacPage: React.FC<{
  apiUrl: string;
  onSaveApiUrl: (url: string) => void;
  users: any[];
  onChangeRole: (uid: string, role: string) => Promise<void>;
  onUpdateThreshold: (zoneId: string, warn: number, crit: number) => Promise<void>;
  zones: ZoneModel[];
  stepUpActive: boolean;
  onRequestStepUp: () => Promise<void>;
}> = ({ apiUrl, onSaveApiUrl, users, onChangeRole, onUpdateThreshold, zones, stepUpActive, onRequestStepUp }) => {
  const [urlInput, setUrlInput] = useState(apiUrl);
  const [warnVal, setWarnVal] = useState("75");
  const [critVal, setCritVal] = useState("85");
  const [zId, setZId] = useState(zones[0]?.id || "inner-sanctum");

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold flex items-center gap-2"><ShieldCheck size={20} className="text-[#174C3C]" /> System Configuration, Thresholds & RBAC</h1>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
          <div className="text-sm font-bold">Backend / Cloudflare Edge API Endpoint</div>
          <input value={urlInput} onChange={(e) => setUrlInput(e.target.value)} className="w-full text-xs font-mono border rounded-lg p-2 dark:bg-slate-800 dark:border-slate-700" />
          <div className="flex flex-wrap gap-2">
            <button onClick={() => onSaveApiUrl(urlInput)} className="px-3 py-1.5 rounded-lg bg-[#174C3C] text-white text-xs font-bold">Apply Endpoint</button>
            <button onClick={() => { setUrlInput("https://heritagepulse-api.heritagepulse-ad08.workers.dev"); onSaveApiUrl("https://heritagepulse-api.heritagepulse-ad08.workers.dev"); }} className="px-3 py-1.5 rounded-lg border text-xs">Cloudflare Edge</button>
            <button onClick={() => { setUrlInput("http://localhost:4000"); onSaveApiUrl("http://localhost:4000"); }} className="px-3 py-1.5 rounded-lg border text-xs">Localhost:4000</button>
          </div>
          <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs">
            <span>Admin 2FA Step-Up Clearance: <strong>{stepUpActive ? "VERIFIED" : "REQUIRED FOR LOCKS / ROLES"}</strong></span>
            <button onClick={onRequestStepUp} className="px-3 py-1 rounded bg-[#C59B52] text-[#174C3C] font-bold">Verify Step-Up</button>
          </div>
        </div>

        <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
          <div className="text-sm font-bold">Zone Stress Thresholds (Requires Step-Up)</div>
          <select value={zId} onChange={(e) => setZId(e.target.value)} className="w-full text-xs border rounded-lg p-2 dark:bg-slate-800 dark:border-slate-700">
            {zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input value={warnVal} onChange={(e) => setWarnVal(e.target.value)} placeholder="Warning %" className="text-xs border rounded-lg p-2 dark:bg-slate-800 dark:border-slate-700" />
            <input value={critVal} onChange={(e) => setCritVal(e.target.value)} placeholder="Critical %" className="text-xs border rounded-lg p-2 dark:bg-slate-800 dark:border-slate-700" />
          </div>
          <button onClick={() => onUpdateThreshold(zId, Number(warnVal), Number(critVal))} className="px-3 py-1.5 rounded-lg bg-[#174C3C] text-white text-xs font-bold">Update Thresholds</button>
        </div>
      </div>

      <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <div className="p-3 border-b border-slate-200 dark:border-slate-700 text-sm font-bold">RBAC User Roles ({users.length})</div>
        <table className="w-full text-xs">
          <thead className="bg-[#F4F6F5] dark:bg-slate-800 text-left">
            <tr><th className="p-3">User</th><th className="p-3">Email</th><th className="p-3">Role</th></tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-t border-slate-100 dark:border-slate-800">
                <td className="p-3 font-semibold">{u.name}</td>
                <td className="p-3 font-mono">{u.email}</td>
                <td className="p-3">
                  <select value={u.role} onChange={(e) => onChangeRole(u.id, e.target.value)} className="text-xs border rounded px-2 py-1 dark:bg-slate-800 dark:border-slate-700">
                    <option value="visitor">Visitor</option>
                    <option value="admin">Super Admin</option>
                    <option value="security_officer">Security Officer</option>
                    <option value="conservation_officer">Conservation Officer</option>
                    <option value="maintenance_officer">Emergency / Maintenance</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
