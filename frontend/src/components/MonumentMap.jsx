import React from "react";

function zoneTone(zone) {
  if (zone?.recoveryLocked || (zone?.stressScore || 0) >= 85) return "#BE123C";
  if ((zone?.stressScore || 0) >= 60) return "#B45309";
  return "#15803D";
}

export default function MonumentMap({
  zones = [],
  selectedZoneId,
  blePinnedZoneId = null,
  onSelectZone,
  offline = false,
}) {
  return (
    <div className="relative rounded-2xl border border-stone-200/90 bg-[#FAF8F3] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-stone-200/70 bg-white/80">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-600">
          Interactive Monument Map
        </span>
        <div className="flex items-center gap-2.5 text-[10px] text-stone-500">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-700" /> Safe
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-amber-700" /> Busy
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-rose-700" /> Locked
          </span>
        </div>
      </div>

      <svg viewBox="0 0 100 100" className="w-full h-56 sm:h-64 touch-manipulation select-none">
        <defs>
          <pattern id="heritageMapGrid" width="10" height="10" patternUnits="userSpaceOnUse">
            <path d="M 10 0 L 0 0 0 10" fill="none" stroke="#EAE6DD" strokeWidth="0.4" />
          </pattern>
        </defs>
        <rect width="100" height="100" fill="url(#heritageMapGrid)" />
        <rect
          x="7"
          y="12"
          width="86"
          height="80"
          rx="2"
          fill="none"
          stroke="#D6D3CD"
          strokeWidth="0.9"
          strokeDasharray="2 1"
        />

        {/* Corridors */}
        <line x1="18" y1="50" x2="46" y2="50" stroke="#A8A29E" strokeWidth="1.4" />
        <line x1="46" y1="50" x2="76" y2="34" stroke="#A8A29E" strokeWidth="1.4" />
        <line x1="46" y1="50" x2="74" y2="74" stroke="#A8A29E" strokeWidth="1.4" />
        <line x1="46" y1="50" x2="46" y2="82" stroke="#A8A29E" strokeWidth="1.4" />
        <line x1="46" y1="82" x2="74" y2="74" stroke="#A8A29E" strokeWidth="1.4" />

        {/* Exit gate markers */}
        <text x="10" y="42" fontSize="2.8" fill="#57534E" fontFamily="monospace">
          GATE N
        </text>
        <text x="80" y="83" fontSize="2.8" fill="#57534E" fontFamily="monospace">
          GATE E
        </text>
        <text x="41" y="95" fontSize="2.8" fill="#57534E" fontFamily="monospace">
          GATE S
        </text>

        {zones.map((z) => {
          const color = offline ? "#57534E" : zoneTone(z);
          const isSelected = z.id === selectedZoneId;
          const isBlePinned = z.id === blePinnedZoneId;
          return (
            <g
              key={z.id}
              onClick={() => onSelectZone?.(z.id)}
              className="cursor-pointer"
            >
              {isSelected && (
                <circle
                  cx={z.coords.x}
                  cy={z.coords.y}
                  r="11.8"
                  fill="none"
                  stroke="#1C1917"
                  strokeWidth="1.0"
                  strokeDasharray="1.8 1"
                />
              )}
              <circle
                cx={z.coords.x}
                cy={z.coords.y}
                r="8.4"
                fill={isSelected ? "#1C1917" : "#FFFFFF"}
                stroke={color}
                strokeWidth="2.1"
              />
              <text
                x={z.coords.x}
                y={z.coords.y + 1.2}
                textAnchor="middle"
                fontSize="3.6"
                fill={isSelected ? "#FCD34D" : color}
                fontWeight="700"
                fontFamily="monospace"
              >
                {offline ? `M${z.bleMinor}` : `${z.stressScore ?? 0}%`}
              </text>
              <text
                x={z.coords.x}
                y={z.coords.y - 10.6}
                textAnchor="middle"
                fontSize="3.2"
                fill="#44403C"
                fontWeight="600"
              >
                {z.name.split(" ").slice(0, 2).join(" ")}
              </text>
              {isBlePinned && (
                <circle cx={z.coords.x + 7} cy={z.coords.y - 7} r="2.2" fill="#0284C7" stroke="#FFFFFF" strokeWidth="0.6" />
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
