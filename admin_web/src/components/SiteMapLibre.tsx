import React, { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import type { HardwareNodeModel, MonumentModel, SosAlertModel, ZoneModel } from "../types/heritage";

export interface MapLayerFlags {
  boundaries: boolean;
  zones: boolean;
  entrancesExits: boolean;
  emergencyStations: boolean;
  sensors: boolean;
  weatherStations: boolean;
  securityPoints: boolean;
  assemblyPoints: boolean;
  evacRoutes: boolean;
  blockedRoutes: boolean;
  sosMarkers: boolean;
}

export const DEFAULT_LAYER_FLAGS: MapLayerFlags = {
  boundaries: true,
  zones: true,
  entrancesExits: true,
  emergencyStations: true,
  sensors: true,
  weatherStations: true,
  securityPoints: true,
  assemblyPoints: true,
  evacRoutes: true,
  blockedRoutes: true,
  sosMarkers: true,
};

function zoneStatusColor(z: ZoneModel, nodeOffline: boolean): string {
  if (nodeOffline && z.occupancy === 0) return "#6B7280"; // Unavailable Grey
  if (z.recoveryLocked || z.stressScore >= 85) return "#DC2626"; // Critical Red
  if (z.stressScore >= 75) return "#EA580C"; // High Risk Orange
  if (z.stressScore >= 55) return "#D97706"; // Busy Amber
  return "#16A34A"; // Normal Green
}

interface Props {
  dark: boolean;
  monument?: MonumentModel | null;
  zones: ZoneModel[];
  nodes: HardwareNodeModel[];
  sosAlerts: SosAlertModel[];
  selectedZoneId: string | null;
  onSelectZone: (zoneId: string) => void;
  blockedExits?: string[];
  layers?: MapLayerFlags;
  heightClass?: string;
}

export const SiteMapLibre: React.FC<Props> = ({
  dark,
  monument,
  zones,
  nodes,
  sosAlerts,
  selectedZoneId,
  onSelectZone,
  blockedExits = [],
  layers = DEFAULT_LAYER_FLAGS,
  heightClass = "h-[480px]",
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const [mapReady, setMapReady] = useState(false);

  const centerLng = monument?.lng ?? zones[0]?.coords?.lng ?? 79.1318;
  const centerLat = monument?.lat ?? zones[0]?.coords?.lat ?? 10.7828;

  useEffect(() => {
    if (!containerRef.current) return;
    const styleUrl: maplibregl.StyleSpecification = {
      version: 8,
      sources: {
        basemap: {
          type: "raster",
          tiles: [
            dark
              ? "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png"
              : "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
          ],
          tileSize: 256,
          maxzoom: 19,
          attribution: "© OpenStreetMap contributors",
        },
      },
      layers: [{ id: "basemap", type: "raster", source: "basemap" }],
    };

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: styleUrl,
      center: [centerLng, centerLat],
      zoom: 17.2,
      pitch: 25,
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), "bottom-right");
    map.on("load", () => setMapReady(true));
    mapRef.current = map;
    return () => {
      setMapReady(false);
      map.remove();
      mapRef.current = null;
    };
  }, [dark, centerLat, centerLng]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    // Clear previous markers
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    // Update GeoJSON sources for Heritage Site Boundaries & Evacuation Routes
    const boundaryGeo: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: layers.boundaries
        ? [
            {
              type: "Feature",
              properties: { name: monument?.name || "Heritage Precinct" },
              geometry: {
                type: "Polygon",
                coordinates: [
                  [
                    [centerLng - 0.0019, centerLat - 0.0014],
                    [centerLng + 0.0021, centerLat - 0.0014],
                    [centerLng + 0.0021, centerLat + 0.0015],
                    [centerLng - 0.0019, centerLat + 0.0015],
                    [centerLng - 0.0019, centerLat - 0.0014],
                  ],
                ],
              },
            },
          ]
        : [],
    };

    const exitCoords: Record<string, [number, number]> = {
      "EXIT-NORTH": [centerLng - 0.0001, centerLat + 0.0012],
      "EXIT-EAST": [centerLng + 0.0018, centerLat + 0.0002],
      "EXIT-SOUTH": [centerLng + 0.0002, centerLat - 0.0012],
    };

    const evacFeatures: GeoJSON.Feature[] = [];
    const blockedFeatures: GeoJSON.Feature[] = [];

    zones.forEach((z) => {
      if (!z.coords?.lat || !z.coords?.lng) return;
      const exId = z.exitGate?.id || "EXIT-NORTH";
      const exPt = exitCoords[exId] || exitCoords["EXIT-NORTH"];
      const isBlocked = blockedExits.includes(exId);
      const feat: GeoJSON.Feature = {
        type: "Feature",
        properties: { zoneId: z.id, exitId: exId },
        geometry: { type: "LineString", coordinates: [[z.coords.lng, z.coords.lat], exPt] },
      };
      if (isBlocked && layers.blockedRoutes) blockedFeatures.push(feat);
      else if (!isBlocked && layers.evacRoutes) evacFeatures.push(feat);
    });

    const upsertPoly = (id: string, data: GeoJSON.FeatureCollection, paint: any, type: "fill" | "line") => {
      const existing = map.getSource(id) as maplibregl.GeoJSONSource | undefined;
      if (existing) {
        existing.setData(data);
      } else {
        map.addSource(id, { type: "geojson", data });
        if (type === "fill") {
          map.addLayer({ id: `${id}-fill`, type: "fill", source: id, paint: { "fill-color": "#174C3C", "fill-opacity": 0.1 } });
          map.addLayer({ id: `${id}-line`, type: "line", source: id, paint: { "line-color": "#C59B52", "line-width": 2, "line-dasharray": [3, 2] } });
        } else {
          map.addLayer({ id: `${id}-line`, type: "line", source: id, paint });
        }
      }
    };

    upsertPoly("hp-boundary", boundaryGeo, {}, "fill");
    upsertPoly(
      "hp-evac-ok",
      { type: "FeatureCollection", features: evacFeatures },
      { "line-color": "#16A34A", "line-width": 3, "line-dasharray": [2, 1.5] },
      "line"
    );
    upsertPoly(
      "hp-evac-blocked",
      { type: "FeatureCollection", features: blockedFeatures },
      { "line-color": "#DC2626", "line-width": 3.5, "line-dasharray": [1, 1] },
      "line"
    );

    // Render Visitor Zones + Sensors
    zones.forEach((z) => {
      if (!z.coords?.lat || !z.coords?.lng) return;
      const node = nodes.find((n) => n.zoneId === z.id || n.nodeId === z.nodeId);
      const offline = node ? node.status === "offline" : false;
      const col = zoneStatusColor(z, offline);
      const selected = z.id === selectedZoneId;

      if (layers.zones) {
        const el = document.createElement("button");
        el.type = "button";
        el.title = `${z.name} · ${z.occupancy}/${z.capacity} · Stress ${z.stressScore}%`;
        el.className = "flex flex-col items-center cursor-pointer group focus:outline-none";
        el.innerHTML = `
          <div style="background:${col}; border:${selected ? "3px solid #C59B52" : "2px solid #FFFFFF"}; box-shadow:0 3px 10px rgba(0,0,0,0.3)" class="w-9 h-9 rounded-full flex items-center justify-center text-white text-[11px] font-bold transition-transform group-hover:scale-110">
            ${z.stressScore}%
          </div>
          <span style="background:rgba(19,41,75,0.88)" class="mt-1 px-1.5 py-0.5 rounded text-[10px] font-semibold text-white whitespace-nowrap shadow">
            ${z.name.split(" ")[0]} (${z.occupancy}/${z.capacity})
          </span>
        `;
        el.addEventListener("click", () => onSelectZone(z.id));
        markersRef.current.push(new maplibregl.Marker({ element: el }).setLngLat([z.coords.lng, z.coords.lat]).addTo(map));
      }

      if (layers.sensors) {
        const sEl = document.createElement("div");
        sEl.className = "px-1.5 py-0.5 rounded bg-slate-900/90 text-[9px] font-mono text-emerald-300 border border-emerald-500/40 shadow";
        sEl.textContent = `${z.nodeId} · ${node?.status === "online" ? "ON" : "SIM"}`;
        markersRef.current.push(
          new maplibregl.Marker({ element: sEl, offset: [24, -18] }).setLngLat([z.coords.lng, z.coords.lat]).addTo(map)
        );
      }
    });

    // Infrastructure pins: Entrances/Exits, Emergency Stations, Weather, Security, Assembly
    const addPin = (lng: number, lat: number, label: string, bg: string, tag: string) => {
      const el = document.createElement("div");
      el.className = "px-2 py-0.5 rounded-full text-[9.5px] font-bold text-white shadow-md border border-white/80 whitespace-nowrap";
      el.style.backgroundColor = bg;
      el.textContent = `${tag} · ${label}`;
      markersRef.current.push(new maplibregl.Marker({ element: el }).setLngLat([lng, lat]).addTo(map));
    };

    if (layers.entrancesExits) {
      Object.entries(exitCoords).forEach(([id, [lng, lat]]) => {
        const blocked = blockedExits.includes(id);
        addPin(lng, lat, id.replace("EXIT-", "") + (blocked ? " BLOCKED" : ""), blocked ? "#DC2626" : "#174C3C", blocked ? "✕" : "EXIT");
      });
    }
    if (layers.emergencyStations) addPin(centerLng - 0.0014, centerLat + 0.001, "Med & Emergency Bay", "#B91C1C", "EMS");
    if (layers.weatherStations) addPin(centerLng + 0.0013, centerLat - 0.0011, "WX Station M1", "#0369A1", "WX");
    if (layers.securityPoints) addPin(centerLng - 0.0012, centerLat - 0.0008, "Security Gate Desk", "#4338CA", "SEC");
    if (layers.assemblyPoints) addPin(centerLng + 0.0017, centerLat - 0.0013, "Assembly Lawn A", "#15803D", "ASM");

    if (layers.sosMarkers) {
      sosAlerts
        .filter((s) => s.status !== "resolved" && s.status !== "cancelled")
        .forEach((s) => {
          const z = zones.find((zz) => zz.id === s.zoneId);
          const lat = s.coords?.lat || z?.coords?.lat || centerLat;
          const lng = s.coords?.lng || z?.coords?.lng || centerLng;
          const el = document.createElement("div");
          el.className = "px-2 py-1 rounded-md bg-red-600 text-white text-[10px] font-extrabold border-2 border-amber-300 shadow-lg animate-pulse";
          el.textContent = `SOS ${s.id}`;
          markersRef.current.push(new maplibregl.Marker({ element: el, offset: [-26, -24] }).setLngLat([lng, lat]).addTo(map));
        });
    }
  }, [mapReady, zones, nodes, sosAlerts, selectedZoneId, blockedExits, layers, monument, centerLat, centerLng, onSelectZone]);

  return (
    <div className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700`}>
      <div ref={containerRef} className="w-full h-full" />
      <div className="absolute bottom-3 left-3 bg-white/95 dark:bg-slate-900/95 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[10.5px] flex items-center gap-3 shadow-sm">
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[#16A34A]" /> Normal</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[#D97706]" /> Busy</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[#EA580C]" /> High</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[#DC2626]" /> Critical</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[#6B7280]" /> Offline</span>
      </div>
    </div>
  );
};
