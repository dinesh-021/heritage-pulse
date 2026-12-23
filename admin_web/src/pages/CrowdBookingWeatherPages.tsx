import React, { useState } from "react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, LineChart, Line } from "recharts";
import { QrCode, Search, CloudRain, ThermometerSun, Lock, Unlock, ClipboardPlus } from "lucide-react";
import type { BookingRow, ZoneModel } from "../types/heritage";

export const CrowdManagementPage: React.FC<{
  zones: ZoneModel[];
  onToggleLock: (z: ZoneModel) => void;
  onManualObservation: (zoneId: string, occ: number, note: string) => Promise<void>;
  onNotifySecurity: (zoneId: string) => void;
}> = ({ zones, onToggleLock, onManualObservation, onNotifySecurity }) => {
  const [filterZone, setFilterZone] = useState("all");
  const [obsZone, setObsZone] = useState(zones[0]?.id || "inner-sanctum");
  const [obsOcc, setObsOcc] = useState("45");
  const [obsNote, setObsNote] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const visibleZones = filterZone === "all" ? zones : zones.filter((z) => z.id === filterZone);

  const chartData = visibleZones.map((z) => ({
    name: z.name.split(" ")[0],
    measured: z.occupancy,
    predicted30m: Math.min(z.capacity + 20, Math.round(z.occupancy * 1.18 + 6)),
    capacity: z.capacity,
  }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Crowd Management & Threshold Control</h1>
          <p className="text-xs text-slate-500">Measured sensor counts are separated cleanly from 30-min predictive projections</p>
        </div>
        <select
          value={filterZone}
          onChange={(e) => setFilterZone(e.target.value)}
          className="text-xs bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5"
        >
          <option value="all">All Micro-Zones</option>
          {zones.map((z) => (
            <option key={z.id} value={z.id}>{z.name}</option>
          ))}
        </select>
      </div>

      <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold">Measured Occupancy vs Predicted 30-Min Load</h2>
          <div className="flex gap-2 text-[10px] font-mono">
            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">Measured (Sensor/Baseline)</span>
            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800">Predicted (Forecast Only)</span>
          </div>
        </div>
        <div className="h-60">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="measured" fill="#174C3C" radius={[4, 4, 0, 0]} name="Measured Occupancy" />
              <Bar dataKey="predicted30m" fill="#C59B52" radius={[4, 4, 0, 0]} name="Predicted (+30m)" />
              <Bar dataKey="capacity" fill="#94A3B8" radius={[4, 4, 0, 0]} name="Approved Capacity" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {msg && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 text-xs text-emerald-800 dark:text-emerald-200">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <table className="w-full text-xs">
            <thead className="bg-[#F4F6F5] dark:bg-slate-800 text-left">
              <tr>
                <th className="p-3">Micro-Zone</th>
                <th className="p-3">Occupancy / Cap</th>
                <th className="p-3">Stress %</th>
                <th className="p-3">Thresholds</th>
                <th className="p-3 text-right">Officer Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleZones.map((z) => {
                const util = Math.round((z.occupancy / Math.max(1, z.capacity)) * 100);
                return (
                  <tr key={z.id} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="p-3 font-semibold">{z.name}</td>
                    <td className="p-3 font-mono">{z.occupancy} / {z.capacity} ({util}%)</td>
                    <td className="p-3 font-mono font-bold">{z.stressScore}%</td>
                    <td className="p-3 font-mono">Warn {z.warningThreshold ?? 75}% / Crit {z.criticalThreshold ?? 85}%</td>
                    <td className="p-3 text-right space-x-1.5">
                      <button
                        onClick={() => {
                          onNotifySecurity(z.id);
                          setMsg(`Dispatched security patrol alert for ${z.name}`);
                        }}
                        className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 font-semibold"
                      >
                        Notify Sec
                      </button>
                      <button
                        onClick={() => onToggleLock(z)}
                        className={`px-2 py-1 rounded text-white font-semibold ${z.recoveryLocked ? "bg-emerald-700" : "bg-red-600"}`}
                      >
                        {z.recoveryLocked ? <Unlock size={11} className="inline mr-1" /> : <Lock size={11} className="inline mr-1" />}
                        {z.recoveryLocked ? "Release" : "Lock"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Manual Crowd Observation Form */}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onManualObservation(obsZone, Number(obsOcc), obsNote);
            setMsg(`Logged manual occupancy (${obsOcc}) for zone ${obsZone}`);
            setObsNote("");
          }}
          className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
        >
          <div className="flex items-center gap-2 text-sm font-bold">
            <ClipboardPlus size={16} className="text-[#174C3C] dark:text-[#C59B52]" /> Record Manual Crowd Observation
          </div>
          <select value={obsZone} onChange={(e) => setObsZone(e.target.value)} className="w-full text-xs border border-slate-200 dark:border-slate-700 dark:bg-slate-800 rounded-lg p-2">
            {zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
          </select>
          <input type="number" min={0} value={obsOcc} onChange={(e) => setObsOcc(e.target.value)} placeholder="Observed headcount" className="w-full text-xs border border-slate-200 dark:border-slate-700 dark:bg-slate-800 rounded-lg p-2" />
          <input value={obsNote} onChange={(e) => setObsNote(e.target.value)} placeholder="Gate / queue observation note..." className="w-full text-xs border border-slate-200 dark:border-slate-700 dark:bg-slate-800 rounded-lg p-2" />
          <button type="submit" className="w-full py-2 rounded-lg bg-[#174C3C] text-white text-xs font-bold">
            Save Field Observation
          </button>
        </form>
      </div>
    </div>
  );
};

export const BookingManagementPage: React.FC<{
  bookings: BookingRow[];
  onVerifyTicketQr: (qrToken: string) => Promise<string>;
}> = ({ bookings, onVerifyTicketQr }) => {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [qrInput, setQrInput] = useState("");
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);

  const filtered = bookings.filter((b) => {
    if (statusFilter !== "all" && b.status !== statusFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      b.id.toLowerCase().includes(q) ||
      (b.visitor_name || "").toLowerCase().includes(q) ||
      (b.monument_name || b.monument_id).toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold">Booking & Gate Check-In Management</h1>
          <p className="text-xs text-slate-500">Verify visitor HMAC QR passes and monitor time-slot load</p>
        </div>
        <div className="flex gap-2">
          <div className="flex items-center bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5">
            <Search size={13} className="mr-1.5 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search ID, visitor..." className="text-xs bg-transparent outline-none" />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="text-xs bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5">
            <option value="all">All Statuses</option>
            <option value="booked">Booked</option>
            <option value="checked_in">Checked In</option>
          </select>
        </div>
      </div>

      {/* Quick Gate QR Verifier */}
      <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center gap-3">
        <QrCode size={18} className="text-[#174C3C] dark:text-[#C59B52]" />
        <input
          value={qrInput}
          onChange={(e) => setQrInput(e.target.value)}
          placeholder="Paste visitor ticket QR token (HP-TKT:...) for instant gate check-in"
          className="flex-1 min-w-[220px] text-xs border border-slate-200 dark:border-slate-700 dark:bg-slate-800 rounded-lg p-2 font-mono"
        />
        <button
          onClick={async () => {
            if (!qrInput.trim()) return;
            setVerifyMsg(await onVerifyTicketQr(qrInput.trim()));
          }}
          className="px-4 py-2 rounded-lg bg-[#174C3C] text-white text-xs font-bold"
        >
          Verify & Check In
        </button>
        {verifyMsg && <span className="text-xs font-semibold text-[#174C3C] dark:text-[#C59B52]">{verifyMsg}</span>}
      </div>

      <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-[#F4F6F5] dark:bg-slate-800 text-left">
            <tr>
              <th className="p-3">Booking ID</th>
              <th className="p-3">Visitor</th>
              <th className="p-3">Destination</th>
              <th className="p-3">Date & Slot</th>
              <th className="p-3">Visitors</th>
              <th className="p-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={6} className="p-6 text-center text-slate-500">No bookings match current filters (Sign in as authority officer to load full booking ledger).</td></tr>
            ) : (
              filtered.map((b) => (
                <tr key={b.id} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="p-3 font-mono font-bold">{b.id}</td>
                  <td className="p-3">{b.visitor_name || b.user_id}</td>
                  <td className="p-3">{b.monument_name || b.monument_id}</td>
                  <td className="p-3 font-mono">{b.visit_date} · {b.time_slot}</td>
                  <td className="p-3 font-mono">{b.visitor_count}</td>
                  <td className="p-3">
                    <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${b.status === "checked_in" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"}`}>
                      {b.status}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const WeatherMonitoringPage: React.FC<{
  zones: ZoneModel[];
  weatherData: any;
  onRefreshWeather: () => void;
}> = ({ zones, weatherData, onRefreshWeather }) => {
  const cur = weatherData?.current;
  const hourly = Array.isArray(weatherData?.hourlyForecast) ? weatherData.hourlyForecast : [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">Weather & Stone Micro-Climate Monitoring</h1>
          <p className="text-xs text-slate-500">Explicitly separates local ESP32 hardware observations from external Open-Meteo forecasts</p>
        </div>
        <button onClick={onRefreshWeather} className="px-3 py-1.5 rounded-lg bg-[#174C3C] text-white text-xs font-bold">
          Refresh External Forecast
        </button>
      </div>

      {/* Explicit Source Badges */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex justify-between text-[11px] font-semibold text-slate-500">
            <span>Ambient Temp</span>
            <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[9px]">External Forecast</span>
          </div>
          <div className="mt-2 text-2xl font-bold font-mono flex items-center gap-2">
            <ThermometerSun size={20} className="text-amber-600" />
            {cur?.temperatureC ?? "--"} °C
          </div>
        </div>
        <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex justify-between text-[11px] font-semibold text-slate-500">
            <span>Humidity & Rain</span>
            <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[9px]">External Forecast</span>
          </div>
          <div className="mt-2 text-2xl font-bold font-mono flex items-center gap-2">
            <CloudRain size={20} className="text-sky-600" />
            {cur?.humidityPct ?? "--"}% · {cur?.rainfallMm ?? 0} mm
          </div>
        </div>
        <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex justify-between text-[11px] font-semibold text-slate-500">
            <span>Wind & Pressure</span>
            <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[9px]">Open-Meteo</span>
          </div>
          <div className="mt-2 text-lg font-bold font-mono">
            {cur?.windSpeedKmh ?? "--"} km/h · {cur?.pressureHpa ?? "--"} hPa
          </div>
        </div>
        <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex justify-between text-[11px] font-semibold text-slate-500">
            <span>Indoor Fresco Hall</span>
            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px]">Local Hardware</span>
          </div>
          <div className="mt-2 text-lg font-bold font-mono">
            {zones.find((z) => z.id === "fresco-hall")?.temperatureC ?? "--"}°C · {zones.find((z) => z.id === "fresco-hall")?.humidityPct ?? "--"}% RH
          </div>
        </div>
      </div>

      {weatherData?.warnings?.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 rounded-xl p-3 text-xs space-y-1">
          <div className="font-bold text-amber-800 dark:text-amber-200">Active Official & Threshold Advisories</div>
          {weatherData.warnings.map((w: any, i: number) => (
            <div key={i}>{w.title}: {w.detail}</div>
          ))}
        </div>
      )}

      <div className="bg-white dark:bg-[#17201D] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <h2 className="text-sm font-bold mb-3">12-Hour Temperature & Precipitation Probability ({weatherData?.sourceLabel || "Unavailable"})</h2>
        <div className="h-60">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={hourly}>
              <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
              <XAxis dataKey="time" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Line type="monotone" dataKey="tempC" stroke="#C59B52" strokeWidth={2} name="Temp °C" />
              <Line type="monotone" dataKey="rainProbPct" stroke="#174C3C" strokeWidth={2} name="Rain Prob %" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
