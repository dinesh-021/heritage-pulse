/**
 * HeritagePulse Real-Location Discovery, Routing & Map AI Planner
 * Zero demo locations: discovers real nearby tourist places, hotels, shops & dining
 * around arbitrary GPS coordinates via OpenStreetMap Overpass mirrors, Wikipedia
 * GeoSearch, Photon/Nominatim geocoding, and OSRM road routing, then runs
 * Cloudflare Workers AI + preference-aware itinerary planning.
 */

const UA = "HeritagePulse-Mobile/2.0 (https://heritagepulse-api.heritagepulse-ad08.workers.dev)";

export function haversineKm(lat1, lng1, lat2, lng2) {
  if (![lat1, lng1, lat2, lng2].every((v) => Number.isFinite(Number(v)))) return null;
  const R = 6371;
  const dLat = ((Number(lat2) - Number(lat1)) * Math.PI) / 180;
  const dLng = ((Number(lng2) - Number(lng1)) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((Number(lat1) * Math.PI) / 180) *
      Math.cos((Number(lat2) * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function computeTravelTimes(distanceKm, localHour = null) {
  if (!Number.isFinite(distanceKm)) {
    return { distanceKm: null, roadKm: null, walkMinutes: 0, autoMinutes: 0, carMinutes: 0, trafficPeak: false, distanceLabel: "--" };
  }
  const roadKm = Math.max(0.05, distanceKm * 1.28);
  const hour = Number.isFinite(Number(localHour)) ? Number(localHour) : new Date().getHours();
  const trafficPeak = (hour >= 8 && hour <= 11) || (hour >= 17 && hour <= 20);
  const congestionFactor = trafficPeak ? 1.25 : 1.0;

  const walkMinutes = Math.max(1, Math.round((roadKm / 4.6) * 60));
  const autoMinutes = Math.max(2, Math.round((roadKm / 24.0) * 60 * congestionFactor) + 2);
  const carMinutes = Math.max(3, Math.round((roadKm / 33.0) * 60 * congestionFactor) + 3);
  const distanceLabel = distanceKm < 1 ? `${Math.round(distanceKm * 1000)} m` : `${distanceKm.toFixed(1)} km`;

  return {
    distanceKm: Number(distanceKm.toFixed(2)),
    roadKm: Number(roadKm.toFixed(2)),
    walkMinutes,
    autoMinutes,
    carMinutes,
    trafficPeak,
    distanceLabel,
  };
}

export function formatClockMin(totalMinutes) {
  const m = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export function getTimePhaseInfo(hour = 12, minute = 0) {
  const h = Number(hour) + Number(minute) / 60;
  if (h < 6 || h >= 21) {
    return { phase: "night_closed", label: "Late Evening / Night", outdoorSuitable: false, indoorBoost: true };
  }
  if (h < 9.5) {
    return { phase: "early_morning", label: "Cool Morning Sunrise Window", outdoorSuitable: true, indoorBoost: false };
  }
  if (h < 11.5) {
    return { phase: "mid_morning", label: "Mid-Morning Sightseeing", outdoorSuitable: true, indoorBoost: false };
  }
  if (h < 15.5) {
    return { phase: "midday_heat", label: "Midday Sun — Prefer Shaded Spots, Malls, Hotels", outdoorSuitable: false, indoorBoost: true };
  }
  if (h < 18.5) {
    return { phase: "golden_hour", label: "Golden Hour Breezy Window", outdoorSuitable: true, indoorBoost: false };
  }
  return { phase: "evening_closing", label: "Evening Bazaar, Dining & Stay Window", outdoorSuitable: true, indoorBoost: true };
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 5500) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      signal: ctrl.signal,
      headers: { "User-Agent": UA, ...(options.headers || {}) },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function reverseGeocode(lat, lng) {
  const cleanLat = Number(lat);
  const cleanLng = Number(lng);
  if (!Number.isFinite(cleanLat) || !Number.isFinite(cleanLng)) {
    return { ok: false, displayName: "Unknown location" };
  }
  // 1. Try Photon reverse (fast CDN)
  try {
    const p = await fetchJsonWithTimeout(`https://photon.komoot.io/reverse?lon=${cleanLng}&lat=${cleanLat}`, {}, 3800);
    const props = p?.features?.[0]?.properties;
    if (props) {
      const parts = [props.name || props.street, props.district || props.suburb || props.locality, props.city || props.county, props.state]
        .filter(Boolean)
        .filter((v, i, a) => a.indexOf(v) === i);
      if (parts.length) {
        return {
          ok: true,
          displayName: parts.slice(0, 3).join(", "),
          area: parts[0],
          city: props.city || props.county || props.state || parts[0],
          state: props.state || "",
          country: props.country || "",
          lat: cleanLat,
          lng: cleanLng,
          source: "photon",
        };
      }
    }
  } catch (_) {}

  // 2. Fallback Nominatim reverse
  try {
    const n = await fetchJsonWithTimeout(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${cleanLat}&lon=${cleanLng}&zoom=15`,
      {},
      4200
    );
    const addr = n?.address || {};
    const area = addr.suburb || addr.neighbourhood || addr.road || addr.village || addr.town || addr.city;
    const city = addr.city || addr.town || addr.state_district || addr.county || addr.state;
    const label = [area, city, addr.state].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3).join(", ");
    return {
      ok: true,
      displayName: label || n?.display_name?.split(",").slice(0, 3).join(",") || `${cleanLat.toFixed(4)}, ${cleanLng.toFixed(4)}`,
      area: area || city || "Nearby",
      city: city || area || "",
      state: addr.state || "",
      country: addr.country || "",
      lat: cleanLat,
      lng: cleanLng,
      source: "nominatim",
    };
  } catch (_) {}

  return {
    ok: true,
    displayName: `${cleanLat.toFixed(4)}, ${cleanLng.toFixed(4)}`,
    area: "Current GPS Pin",
    city: "",
    state: "",
    lat: cleanLat,
    lng: cleanLng,
    source: "coordinates",
  };
}

export async function searchPlacesByText(query, nearLat = null, nearLng = null) {
  const q = String(query || "").trim();
  if (q.length < 2) return [];
  const bias = Number.isFinite(Number(nearLat)) && Number.isFinite(Number(nearLng)) ? `&lat=${nearLat}&lon=${nearLng}` : "";

  try {
    const data = await fetchJsonWithTimeout(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}${bias}&limit=8`, {}, 4500);
    const features = Array.isArray(data?.features) ? data.features : [];
    if (features.length) {
      return features
        .map((f, idx) => {
          const coords = f.geometry?.coordinates || [];
          const lng = Number(coords[0]);
          const lat = Number(coords[1]);
          const p = f.properties || {};
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
          const dist = Number.isFinite(Number(nearLat)) ? haversineKm(nearLat, nearLng, lat, lng) : null;
          const name = p.name || [p.street, p.city].filter(Boolean).join(", ") || q;
          const sub = [p.district || p.suburb, p.city || p.county, p.state, p.country].filter(Boolean).join(", ");
          return {
            id: `GEO-${idx}-${lat.toFixed(4)}-${lng.toFixed(4)}`,
            name,
            subtitle: sub,
            category: classifyOsmTags(p.osm_key, p.osm_value, p.name),
            lat,
            lng,
            ...computeTravelTimes(dist),
          };
        })
        .filter(Boolean);
    }
  } catch (_) {}

  try {
    const viewbox =
      Number.isFinite(Number(nearLat)) && Number.isFinite(Number(nearLng))
        ? `&viewbox=${Number(nearLng) - 0.5},${Number(nearLat) + 0.5},${Number(nearLng) + 0.5},${Number(nearLat) - 0.5}`
        : "";
    const rows = await fetchJsonWithTimeout(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&limit=8${viewbox}`,
      {},
      4500
    );
    return (Array.isArray(rows) ? rows : []).map((r, idx) => {
      const lat = Number(r.lat);
      const lng = Number(r.lon);
      const dist = Number.isFinite(Number(nearLat)) ? haversineKm(nearLat, nearLng, lat, lng) : null;
      return {
        id: `NOM-${idx}-${lat.toFixed(4)}-${lng.toFixed(4)}`,
        name: r.name || String(r.display_name || q).split(",")[0],
        subtitle: String(r.display_name || "").split(",").slice(1, 4).join(",").trim(),
        category: classifyOsmTags(r.category, r.type, r.name),
        lat,
        lng,
        ...computeTravelTimes(dist),
      };
    });
  } catch (_) {
    return [];
  }
}

function classifyOsmTags(key, val, name = "") {
  const k = String(key || "").toLowerCase();
  const v = String(val || "").toLowerCase();
  const n = String(name || "").toLowerCase();
  if (
    k === "tourism" && ["hotel", "guest_house", "hostel", "resort", "motel", "apartment", "chalet"].includes(v) ||
    /\b(hotel|residency|inn|lodge|resort|suites|palace hotel|hostel|stay)\b/.test(n)
  ) {
    return "hotel";
  }
  if (
    k === "shop" ||
    v === "marketplace" ||
    v === "mall" ||
    /\b(mall|market|bazaar|emporium|silks|jewellers|shop|store|mart|handicraft)\b/.test(n)
  ) {
    return "shop";
  }
  if (
    ["restaurant", "cafe", "fast_food", "food_court", "ice_cream", "bakery"].includes(v) ||
    /\b(restaurant|cafe|bhavan|mess|bistro|kitchen|bakery|sweets)\b/.test(n)
  ) {
    return "food";
  }
  return "tourist";
}

function normalizePlaceName(name) {
  return String(name || "").toLowerCase().replace(/[^a-z0-9\s]/g, "").replace(/\s+/g, " ").trim();
}

function mapOverpassElement(el, userLat, userLng, localHour) {
  const tags = el.tags || {};
  const name = tags["name:en"] || tags.name || tags.official_name;
  if (!name) return null;
  const lat = Number(el.lat ?? el.center?.lat);
  const lng = Number(el.lon ?? el.center?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  let category = "tourist";
  let subcategory = "Attraction";
  if (["hotel", "guest_house", "hostel", "resort", "motel", "apartment", "chalet"].includes(tags.tourism)) {
    category = "hotel";
    subcategory = tags.tourism.replace("_", " ");
  } else if (tags.shop || tags.amenity === "marketplace") {
    category = "shop";
    subcategory = (tags.shop || "market").replace("_", " ");
  } else if (["restaurant", "cafe", "fast_food", "food_court"].includes(tags.amenity)) {
    category = "food";
    subcategory = tags.cuisine ? `${tags.amenity} · ${tags.cuisine.split(";")[0]}` : tags.amenity;
  } else if (tags.tourism || tags.historic || tags.amenity === "place_of_worship" || tags.leisure === "park" || tags.leisure === "garden") {
    category = "tourist";
    subcategory = (tags.historic || tags.tourism || (tags.amenity === "place_of_worship" ? tags.religion || "temple" : tags.leisure) || "landmark").replace("_", " ");
  } else {
    category = classifyOsmTags(null, null, name);
  }

  const dKm = haversineKm(userLat, userLng, lat, lng);
  const travel = computeTravelTimes(dKm, localHour);
  const addrParts = [tags["addr:street"], tags["addr:suburb"] || tags["addr:locality"], tags["addr:city"]].filter(Boolean);
  let score = 50;
  if (tags.wikipedia || tags.wikidata) score += 25;
  if (tags.stars) score += Number(tags.stars) * 4;
  if (tags.opening_hours) score += 6;
  if (tags.website || tags.phone) score += 5;
  if (dKm != null) score -= Math.min(25, dKm * 2.5);

  return {
    id: `OSM-${el.type?.[0] || "n"}-${el.id}`,
    name: String(name).trim(),
    category,
    subcategory: subcategory[0].toUpperCase() + subcategory.slice(1),
    lat,
    lng,
    ...travel,
    address: addrParts.join(", ") || tags.description || subcategory,
    openingHours: tags.opening_hours || null,
    phone: tags.phone || tags["contact:phone"] || null,
    stars: tags.stars ? Number(tags.stars) : null,
    description: tags.description || `${subcategory} · ${travel.distanceLabel} away`,
    ratingScore: Math.round(score),
    sheltered: category === "hotel" || category === "shop" || category === "food" || tags.tourism === "museum",
    source: "openstreetmap",
  };
}

async function queryOverpass(lat, lng, radiusMeters, localHour) {
  const rTour = Math.min(20000, Math.max(1500, radiusMeters));
  const rStayShop = Math.min(10000, Math.max(1200, Math.round(radiusMeters * 0.75)));
  const q = `[out:json][timeout:8];
(
  node["tourism"~"attraction|museum|viewpoint|gallery|artwork|theme_park|zoo|heritage"](around:${rTour},${lat},${lng});
  way["tourism"~"attraction|museum|viewpoint|gallery|theme_park|zoo"](around:${rTour},${lat},${lng});
  node["historic"~"monument|temple|fort|palace|memorial|archaeological_site|ruins"](around:${rTour},${lat},${lng});
  way["historic"~"monument|temple|fort|palace|memorial|archaeological_site"](around:${rTour},${lat},${lng});
  node["amenity"="place_of_worship"]["name"](around:${Math.min(5000, rTour)},${lat},${lng});
  way["amenity"="place_of_worship"]["name"](around:${Math.min(5000, rTour)},${lat},${lng});
  node["leisure"~"park|garden"]["name"](around:${Math.min(5000, rTour)},${lat},${lng});
  node["tourism"~"hotel|guest_house|hostel|resort|motel"](around:${rStayShop},${lat},${lng});
  way["tourism"~"hotel|guest_house|hostel|resort"](around:${rStayShop},${lat},${lng});
  node["shop"~"mall|department_store|craft|gift|souvenir|clothes|supermarket|jewelry|books"](around:${rStayShop},${lat},${lng});
  way["shop"~"mall|department_store|supermarket"](around:${rStayShop},${lat},${lng});
  node["amenity"~"marketplace|restaurant|cafe"]["name"](around:${Math.min(3500, rStayShop)},${lat},${lng});
);
out center 90;`;

  const mirrors = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
  ];
  const tryMirror = (url) =>
    fetchJsonWithTimeout(
      url,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: "data=" + encodeURIComponent(q),
      },
      7000
    );

  const data = await Promise.any(mirrors.map(tryMirror));
  const elements = Array.isArray(data?.elements) ? data.elements : [];
  return elements.map((el) => mapOverpassElement(el, lat, lng, localHour)).filter(Boolean);
}

async function queryWikipediaNearby(lat, lng, radiusMeters, localHour) {
  const r = Math.min(10000, Math.max(1500, radiusMeters));
  const url = `https://en.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=${lat}|${lng}&gsradius=${r}&gslimit=25&format=json&origin=*`;
  const data = await fetchJsonWithTimeout(url, {}, 4500);
  const rows = data?.query?.geosearch || [];
  return rows.map((w) => {
    const dKm = haversineKm(lat, lng, w.lat, w.lon);
    const travel = computeTravelTimes(dKm, localHour);
    const cat = classifyOsmTags(null, null, w.title);
    return {
      id: `WIKI-${w.pageid}`,
      name: w.title,
      category: cat,
      subcategory: cat === "tourist" ? "Heritage / Landmark" : cat[0].toUpperCase() + cat.slice(1),
      lat: w.lat,
      lng: w.lon,
      ...travel,
      address: `${travel.distanceLabel} from you`,
      openingHours: null,
      phone: null,
      stars: null,
      description: `Verified landmark · ${travel.distanceLabel} away`,
      ratingScore: 70 - Math.min(20, Math.round((dKm || 0) * 2)),
      sheltered: false,
      source: "wikipedia",
    };
  });
}

async function queryPhotonCategories(lat, lng, radiusKm, localHour) {
  const queries = [
    { q: "tourist temple museum park", cat: "tourist", sub: "Visiting Place" },
    { q: "hotel residency lodge", cat: "hotel", sub: "Hotel & Stay" },
    { q: "mall market shop silks bazaar", cat: "shop", sub: "Shop / Market" },
    { q: "restaurant cafe", cat: "food", sub: "Dining" },
  ];
  const results = [];
  await Promise.all(
    queries.map(async (item) => {
      try {
        const res = await fetchJsonWithTimeout(
          `https://photon.komoot.io/api/?q=${encodeURIComponent(item.q)}&lat=${lat}&lon=${lng}&limit=10`,
          {},
          3800
        );
        for (const f of res?.features || []) {
          const coords = f.geometry?.coordinates || [];
          const pLng = Number(coords[0]);
          const pLat = Number(coords[1]);
          const props = f.properties || {};
          if (!props.name || !Number.isFinite(pLat) || !Number.isFinite(pLng)) continue;
          const dKm = haversineKm(lat, lng, pLat, pLng);
          if (dKm == null || dKm > Math.max(radiusKm * 1.4, 8)) continue;
          const travel = computeTravelTimes(dKm, localHour);
          const inferred = classifyOsmTags(props.osm_key, props.osm_value, props.name);
          results.push({
            id: `PHO-${props.osm_id || `${pLat.toFixed(4)}-${pLng.toFixed(4)}`}`,
            name: props.name,
            category: props.osm_value ? inferred : item.cat,
            subcategory: props.osm_value ? String(props.osm_value).replace("_", " ") : item.sub,
            lat: pLat,
            lng: pLng,
            ...travel,
            address: [props.street, props.district || props.suburb, props.city].filter(Boolean).join(", ") || item.sub,
            openingHours: null,
            phone: null,
            stars: null,
            description: `${item.sub} · ${travel.distanceLabel} away`,
            ratingScore: 55 - Math.min(20, Math.round(dKm * 2)),
            sheltered: item.cat !== "tourist",
            source: "photon",
          });
        }
      } catch (_) {}
    })
  );
  return results;
}

export async function discoverRealNearbyPlaces(lat, lng, opts = {}) {
  const cleanLat = Number(lat);
  const cleanLng = Number(lng);
  if (!Number.isFinite(cleanLat) || !Number.isFinite(cleanLng)) {
    throw new Error("Valid GPS latitude and longitude are required");
  }
  const radiusKm = Math.max(1, Math.min(25, Number(opts.radiusKm || 5)));
  const radiusMeters = Math.round(radiusKm * 1000);
  const localHour = Number.isFinite(Number(opts.localHour)) ? Number(opts.localHour) : null;

  const [geoRes, ovRes, wikiRes] = await Promise.allSettled([
    reverseGeocode(cleanLat, cleanLng),
    queryOverpass(cleanLat, cleanLng, radiusMeters, localHour),
    queryWikipediaNearby(cleanLat, cleanLng, radiusMeters, localHour),
  ]);

  let combined = [
    ...(ovRes.status === "fulfilled" ? ovRes.value : []),
    ...(wikiRes.status === "fulfilled" ? wikiRes.value : []),
  ];

  // Supplement with Photon category search whenever Overpass returned thin hotel/shop results
  const hotelsCount = combined.filter((p) => p.category === "hotel").length;
  const shopsCount = combined.filter((p) => p.category === "shop").length;
  if (combined.length < 12 || hotelsCount < 2 || shopsCount < 2) {
    try {
      const photonPlaces = await queryPhotonCategories(cleanLat, cleanLng, radiusKm, localHour);
      combined = [...combined, ...photonPlaces];
    } catch (_) {}
  }

  // Deduplicate by normalized name & proximity (~80m) and strictly bound to radiusKm * 1.25
  const seen = [];
  for (const place of combined) {
    if (!place || !place.name) continue;
    if ((place.distanceKm ?? 999) > radiusKm * 1.25) continue;
    const norm = normalizePlaceName(place.name);
    if (!norm || norm.length < 2) continue;
    const dup = seen.find(
      (s) =>
        normalizePlaceName(s.name) === norm ||
        (Math.abs(s.lat - place.lat) < 0.0007 && Math.abs(s.lng - place.lng) < 0.0007 && s.category === place.category)
    );
    if (!dup) {
      seen.push(place);
    } else if ((place.ratingScore || 0) > (dup.ratingScore || 0) && place.source === "openstreetmap") {
      Object.assign(dup, place);
    }
  }

  seen.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));

  const touristPlaces = seen.filter((p) => p.category === "tourist").slice(0, 18);
  const hotels = seen.filter((p) => p.category === "hotel").slice(0, 15);
  const shops = seen.filter((p) => p.category === "shop").slice(0, 15);
  const dining = seen.filter((p) => p.category === "food").slice(0, 12);

  const areaInfo = geoRes.status === "fulfilled" ? geoRes.value : { displayName: `${cleanLat.toFixed(4)}, ${cleanLng.toFixed(4)}` };

  return {
    ok: true,
    center: { lat: cleanLat, lng: cleanLng },
    areaInfo,
    radiusKm,
    counts: {
      total: touristPlaces.length + hotels.length + shops.length + dining.length,
      tourist: touristPlaces.length,
      hotel: hotels.length,
      shop: shops.length,
      food: dining.length,
    },
    touristPlaces,
    hotels,
    shops,
    dining,
    places: [...touristPlaces, ...hotels, ...shops, ...dining].sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999)),
  };
}

export async function computeRoadRoute({ fromLat, fromLng, toLat, toLng, mode = "car", localHour = null }) {
  const fLat = Number(fromLat);
  const fLng = Number(fromLng);
  const tLat = Number(toLat);
  const tLng = Number(toLng);
  if (![fLat, fLng, tLat, tLng].every(Number.isFinite)) {
    return { ok: false, message: "Invalid route coordinates" };
  }
  const dKm = haversineKm(fLat, fLng, tLat, tLng);
  const est = computeTravelTimes(dKm, localHour);
  const profile = mode === "walk" ? "foot" : "driving";

  try {
    const data = await fetchJsonWithTimeout(
      `https://router.project-osrm.org/route/v1/${profile}/${fLng},${fLat};${tLng},${tLat}?overview=full&geometries=geojson`,
      {},
      4200
    );
    const route = data?.routes?.[0];
    if (route?.geometry?.coordinates?.length >= 2) {
      const roadKm = Number((route.distance / 1000).toFixed(2));
      const osrmMins = Math.max(1, Math.round(route.duration / 60));
      const durationMinutes =
        mode === "walk"
          ? Math.max(1, Math.round((roadKm / 4.6) * 60))
          : mode === "auto"
            ? Math.max(2, Math.round(osrmMins * 1.15))
            : Math.max(2, osrmMins);
      return {
        ok: true,
        source: "osrm-road",
        mode,
        distanceKm: roadKm,
        distanceLabel: roadKm < 1 ? `${Math.round(roadKm * 1000)} m` : `${roadKm.toFixed(1)} km`,
        durationMinutes,
        walkMinutes: Math.max(1, Math.round((roadKm / 4.6) * 60)),
        autoMinutes: Math.max(2, Math.round((roadKm / 24.0) * 60) + 2),
        carMinutes: Math.max(3, osrmMins),
        coordinates: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
      };
    }
  } catch (_) {}

  const durationMinutes =
    mode === "walk" ? est.walkMinutes : mode === "auto" ? est.autoMinutes : est.carMinutes;
  return {
    ok: true,
    source: "haversine-estimated",
    mode,
    distanceKm: est.roadKm,
    distanceLabel: est.distanceLabel,
    durationMinutes,
    walkMinutes: est.walkMinutes,
    autoMinutes: est.autoMinutes,
    carMinutes: est.carMinutes,
    coordinates: [
      [fLat, fLng],
      [tLat, tLng],
    ],
  };
}

function pickTravelMins(place, mode) {
  if (!place) return 10;
  if (mode === "walk") return Number(place.walkMinutes ?? 10);
  if (mode === "auto") return Number(place.autoMinutes ?? 8);
  return Number(place.carMinutes ?? 7);
}

function scorePlaceForContext(place, prefs, timeInfo, questionLower = "") {
  const mode = prefs.travelMode || "auto";
  const travelMin = pickTravelMins(place, mode);
  let score = Number(place.ratingScore || 50);

  // Travel proximity weighting
  if (mode === "walk") {
    score -= travelMin * 1.4;
  } else {
    score -= travelMin * 0.7;
  }

  // Time window fit
  if (place.category === "tourist") {
    if (timeInfo.outdoorSuitable && (place.subcategory || "").toLowerCase().includes("park")) score += 8;
    if (timeInfo.indoorBoost && place.sheltered) score += 10;
    if (timeInfo.phase === "night_closed" && !place.sheltered) score -= 18;
  }
  if (place.category === "hotel" && (timeInfo.phase === "midday_heat" || timeInfo.phase === "evening_closing" || timeInfo.phase === "night_closed")) {
    score += 12;
  }
  if (place.category === "shop" && (timeInfo.phase === "midday_heat" || timeInfo.phase === "golden_hour" || timeInfo.phase === "evening_closing")) {
    score += 10;
  }

  // Budget & Group preferences
  const budget = prefs.budgetTier || "moderate";
  if (budget === "budget" && (place.stars || 0) >= 4) score -= 12;
  if (budget === "premium" && ((place.stars || 0) >= 4 || (place.subcategory || "").toLowerCase().includes("resort"))) score += 15;
  if (prefs.groupType === "senior" && travelMin > 25) score -= 15;

  // Natural language prompt keyword match
  if (questionLower) {
    const tokens = questionLower.split(/\s+/).filter((t) => t.length >= 3);
    const hay = `${place.name} ${place.subcategory} ${place.description || ""}`.toLowerCase();
    for (const tk of tokens) {
      if (hay.includes(tk)) score += 18;
    }
  }
  return score;
}

export async function evaluateMapAiDecision({
  env = null,
  lat,
  lng,
  locationName = "Your Location",
  localHour = 9,
  localMinute = 0,
  preferences = {},
  places = [],
  assignedActivities = [],
  userQuestion = "",
}) {
  const cleanLat = Number(lat);
  const cleanLng = Number(lng);
  const prefs = {
    categories: Array.isArray(preferences.categories) && preferences.categories.length ? preferences.categories : ["tourist", "hotel", "shop", "food"],
    travelMode: ["walk", "auto", "car"].includes(preferences.travelMode) ? preferences.travelMode : "auto",
    budgetTier: ["budget", "moderate", "premium"].includes(preferences.budgetTier) ? preferences.budgetTier : "moderate",
    pace: ["relaxed", "balanced", "packed"].includes(preferences.pace) ? preferences.pace : "balanced",
    radiusKm: Number(preferences.radiusKm || 5),
    availableMinutes: Math.max(30, Math.min(720, Number(preferences.availableMinutes || 180))),
    groupType: ["solo", "family", "senior"].includes(preferences.groupType) ? preferences.groupType : "solo",
  };
  const modeLabel = prefs.travelMode === "walk" ? "Walk" : prefs.travelMode === "car" ? "Car / Cab" : "Auto / Bike";
  const timeInfo = getTimePhaseInfo(localHour, localMinute);
  const qLower = String(userQuestion || "").toLowerCase();

  // Compute fresh travel times relative to user's actual coordinates if needed
  const enriched = (Array.isArray(places) ? places : []).map((p) => {
    const dKm = p.distanceKm != null ? Number(p.distanceKm) : haversineKm(cleanLat, cleanLng, p.lat, p.lng);
    const t = p.walkMinutes != null ? p : { ...p, ...computeTravelTimes(dKm, localHour) };
    return {
      ...t,
      selectedModeMinutes: pickTravelMins(t, prefs.travelMode),
      aiScore: Math.round(scorePlaceForContext(t, prefs, timeInfo, qLower)),
    };
  });

  const tourists = enriched.filter((p) => p.category === "tourist").sort((a, b) => b.aiScore - a.aiScore);
  const hotels = enriched.filter((p) => p.category === "hotel").sort((a, b) => b.aiScore - a.aiScore);
  const shops = enriched.filter((p) => p.category === "shop").sort((a, b) => b.aiScore - a.aiScore);
  const foods = enriched.filter((p) => p.category === "food").sort((a, b) => b.aiScore - a.aiScore);

  const bestTourist = prefs.categories.includes("tourist") ? tourists[0] || null : null;
  const bestHotel = prefs.categories.includes("hotel") ? hotels[0] || null : null;
  const bestShop = prefs.categories.includes("shop") ? shops[0] || null : null;
  const bestFood = prefs.categories.includes("food") ? foods[0] || null : null;

  // Build sequential real-location timetable starting at user's local clock
  let cursor = Number(localHour) * 60 + Number(localMinute);
  let prevLat = cleanLat;
  let prevLng = cleanLng;
  const schedule = [];
  const suggestedAssignments = [];

  const pushLegAndStop = (place, durMin, kindLabel) => {
    if (!place) return;
    const legKm = haversineKm(prevLat, prevLng, place.lat, place.lng);
    const legTimes = computeTravelTimes(legKm, Math.floor(cursor / 60));
    const travelMin = prefs.travelMode === "walk" ? legTimes.walkMinutes : prefs.travelMode === "car" ? legTimes.carMinutes : legTimes.autoMinutes;
    if (travelMin >= 2) {
      schedule.push({
        id: `LEG-${place.id}`,
        kind: "transit",
        title: `${modeLabel} -> ${place.name}`,
        subtitle: `${legTimes.distanceLabel} · ~${travelMin} min${legTimes.trafficPeak ? " (peak traffic)" : ""}`,
        startTime: formatClockMin(cursor),
        endTime: formatClockMin(cursor + travelMin),
        durationMin: travelMin,
        lat: place.lat,
        lng: place.lng,
      });
      cursor += travelMin;
    }
    schedule.push({
      id: `STOP-${place.id}`,
      kind: place.category,
      placeId: place.id,
      title: place.name,
      subtitle: `${kindLabel} · ${place.subcategory || place.category} · ${place.distanceLabel} from you`,
      startTime: formatClockMin(cursor),
      endTime: formatClockMin(cursor + durMin),
      durationMin: durMin,
      lat: place.lat,
      lng: place.lng,
    });
    suggestedAssignments.push({
      placeId: place.id,
      title: place.name,
      category: place.category,
      durationMin: durMin,
      preferredPeriod: place.category === "tourist" ? "before_visit" : place.category === "hotel" ? "after_visit" : "mid_break",
      locationName: place.address || locationName,
      lat: place.lat,
      lng: place.lng,
      travelMinutes: travelMin,
      distanceLabel: legTimes.distanceLabel,
    });
    cursor += durMin;
    prevLat = place.lat;
    prevLng = place.lng;
  };

  const sightDur = prefs.pace === "packed" ? 45 : prefs.pace === "relaxed" ? 75 : 55;
  pushLegAndStop(bestTourist, sightDur, "Top Tourist Place");
  if (prefs.pace !== "relaxed" && tourists[1] && prefs.categories.includes("tourist") && cursor - (localHour * 60 + localMinute) + 50 <= prefs.availableMinutes) {
    pushLegAndStop(tourists[1], 40, "Nearby Visiting Place");
  }
  for (const act of assignedActivities.filter((a) => a && a.status !== "completed").slice(0, 3)) {
    const dur = Math.max(15, Math.min(120, Number(act.durationMin || 30)));
    schedule.push({
      id: act.id,
      kind: "activity",
      title: act.title,
      subtitle: `Assigned (${act.category || "custom"}) · ${act.locationName || locationName}`,
      startTime: formatClockMin(cursor),
      endTime: formatClockMin(cursor + dur),
      durationMin: dur,
      lat: act.lat,
      lng: act.lng,
    });
    cursor += dur;
  }
  if (bestFood) pushLegAndStop(bestFood, 35, "Recommended Food Stop");
  if (bestShop) pushLegAndStop(bestShop, 35, "Recommended Local Shop");
  if (bestHotel) pushLegAndStop(bestHotel, 30, "Nearby Hotel / Stay");

  // Deterministic summary baseline (never empty, never fabricated names)
  let aiPowered = false;
  let aiModel = "heritagepulse-structured-geo";
  let headline = bestTourist
    ? `Best Nearby Stop (${bestTourist.selectedModeMinutes} min ${modeLabel}): ${bestTourist.name}`
    : enriched.length
      ? `${enriched.length} Real Places Around ${locationName}`
      : `Location Locked: ${locationName}`;

  let summary = enriched.length
    ? `From ${locationName} at ${formatClockMin(localHour * 60 + localMinute)} (${timeInfo.label}), ` +
      [
        bestTourist ? `visit ${bestTourist.name} (${bestTourist.distanceLabel}, ~${bestTourist.walkMinutes}m walk / ${bestTourist.autoMinutes}m auto / ${bestTourist.carMinutes}m car)` : null,
        bestShop ? `browse ${bestShop.name} (${bestShop.distanceLabel}, ${bestShop.selectedModeMinutes}m)` : null,
        bestHotel ? `stay near ${bestHotel.name} (${bestHotel.distanceLabel}, ${bestHotel.selectedModeMinutes}m)` : null,
      ]
        .filter(Boolean)
        .join("; ") +
      "."
    : `No OpenStreetMap/Wikipedia places mapped yet inside ${prefs.radiusKm} km of ${locationName}. Increase the search radius or search a nearby city/landmark in the map bar.`;

  let tips = [
    timeInfo.label,
    bestTourist ? `Fastest to ${bestTourist.name}: ${bestTourist.carMinutes}m cab · ${bestTourist.autoMinutes}m auto · ${bestTourist.walkMinutes}m walk.` : null,
    bestHotel ? `Nearest stay: ${bestHotel.name} (${bestHotel.distanceLabel}).` : null,
    bestShop ? `Nearest shopping: ${bestShop.name} (${bestShop.distanceLabel}).` : null,
  ].filter(Boolean);

  // Genuine Cloudflare Workers AI reasoning when AI binding is attached and places exist
  if (env?.AI && enriched.length > 0) {
    try {
      const compactPlaces = [
        ...tourists.slice(0, 4),
        ...hotels.slice(0, 3),
        ...shops.slice(0, 3),
        ...foods.slice(0, 2),
      ].map((p) => `${p.category.toUpperCase()}: ${p.name} (${p.distanceLabel}, walk ${p.walkMinutes}m, auto ${p.autoMinutes}m, car ${p.carMinutes}m)`);

      const sysPrompt =
        "You are the HeritagePulse Live Map AI. Recommend places ONLY from the verified REAL_PLACES list provided. " +
        "Do NOT invent any place names. Output strict JSON with keys: headline (max 90 chars), summary (2 crisp sentences mentioning exact travel minutes), tips (array of 3 short strings).";
      const userMsg =
        `Location: ${locationName} (${cleanLat.toFixed(4)}, ${cleanLng.toFixed(4)})\n` +
        `Local time: ${formatClockMin(localHour * 60 + localMinute)} (${timeInfo.label})\n` +
        `Preferences: categories=${prefs.categories.join(",")}, mode=${modeLabel}, budget=${prefs.budgetTier}, pace=${prefs.pace}, group=${prefs.groupType}, budgetTime=${prefs.availableMinutes}m\n` +
        (userQuestion ? `Visitor question: ${userQuestion}\n` : "") +
        `REAL_PLACES:\n${compactPlaces.join("\n")}`;

      const aiCall = env.AI.run("@cf/meta/llama-3.1-8b-instruct-fast", {
        messages: [
          { role: "system", content: sysPrompt },
          { role: "user", content: userMsg },
        ],
        max_tokens: 260,
        temperature: 0.2,
      });

      const aiResp = await Promise.race([
        aiCall,
        new Promise((_, reject) => setTimeout(() => reject(new Error("AI_TIMEOUT")), 8500)),
      ]);

      let parsed = null;
      if (aiResp?.response && typeof aiResp.response === "object" && !Array.isArray(aiResp.response)) {
        parsed = aiResp.response;
      }
      const rawText = String(
        aiResp?.choices?.[0]?.message?.content ??
        (typeof aiResp?.response === "string" ? aiResp.response : "")
      ).trim();

      if (!parsed && rawText) {
        const cleaned = rawText.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
        try {
          parsed = JSON.parse(cleaned);
        } catch (_) {
          const firstBrace = cleaned.indexOf("{");
          const lastBrace = cleaned.lastIndexOf("}");
          if (firstBrace >= 0 && lastBrace > firstBrace) {
            try {
              parsed = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
            } catch (_) {
              const oneLine = cleaned.match(/\{[^{}]*\}/);
              if (oneLine) parsed = JSON.parse(oneLine[0]);
            }
          }
        }
      }

      if (parsed && typeof parsed === "object") {
        if (typeof parsed.headline === "string" && parsed.headline.trim().length > 5) headline = parsed.headline.trim().slice(0, 120);
        if (typeof parsed.summary === "string" && parsed.summary.trim().length > 12) summary = parsed.summary.trim().slice(0, 420);
        if (Array.isArray(parsed.tips) && parsed.tips.length) tips = parsed.tips.map((x) => String(x)).slice(0, 4);
        aiPowered = true;
        aiModel = "@cf/meta/llama-3.1-8b-instruct-fast";
      } else if (rawText.length > 15) {
        summary = rawText.slice(0, 360);
        aiPowered = true;
        aiModel = "@cf/meta/llama-3.1-8b-instruct-fast";
      }
    } catch (_) {}
  }

  return {
    ok: true,
    generatedAt: new Date().toISOString(),
    aiPowered,
    aiModel,
    location: { lat: cleanLat, lng: cleanLng, name: locationName },
    timeContext: { localTime: formatClockMin(localHour * 60 + localMinute), ...timeInfo },
    preferences: prefs,
    headline,
    summary,
    tips,
    bestTouristPlace: bestTourist,
    bestHotel,
    bestShop,
    bestFood,
    suggestedAssignments,
    recommendedSchedule: schedule,
  };
}

function extractWorkersAiText(aiResp) {
  if (!aiResp) return "";
  if (typeof aiResp === "string") return aiResp.trim();
  const choice = aiResp?.choices?.[0]?.message?.content;
  if (typeof choice === "string" && choice.trim()) return choice.trim();
  if (typeof aiResp?.response === "string" && aiResp.response.trim()) return aiResp.response.trim();
  if (typeof aiResp?.description === "string" && aiResp.description.trim()) return aiResp.description.trim();
  if (aiResp?.response && typeof aiResp.response === "object") return JSON.stringify(aiResp.response);
  return "";
}

function parseAiJsonObject(rawText) {
  const cleaned = String(rawText || "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  if (!cleaned) return null;
  try {
    return JSON.parse(cleaned);
  } catch (_) {
    const first = cleaned.indexOf("{");
    const last = cleaned.lastIndexOf("}");
    if (first >= 0 && last > first) {
      try {
        return JSON.parse(cleaned.slice(first, last + 1));
      } catch (_) {}
    }
  }
  return null;
}

const CURATED_PLACE_GUIDES = [
  {
    id: "brihad-heritage-01",
    qrCode: "HP-QR-BRIHAD-01",
    keys: ["brihad", "thanjavur", "tanjore", "big temple", "peruvudaiyar", "rajaraja"],
    lat: 10.7828,
    lng: 79.1318,
    name: "Brihadisvara Great Temple",
    city: "Thanjavur, Tamil Nadu",
    era: "c. 1010 CE (Chola Dynasty)",
    category: "UNESCO World Heritage Temple",
    history:
      "Built by Chola Emperor Rajaraja I in 1010 CE, Brihadisvara Temple is a jewel of South Indian stone engineering crafted completely from interlocking granite blocks without mortar.",
    architecture:
      "Its hollow 216-foot Vimana tower rises over the inner sanctum and is crowned by an 80-ton octagonal stone dome surrounded by a carved cloister corridor.",
    cultural:
      "A living UNESCO Great Living Chola Temple famous for inscriptions on temple administration, bronze sculptures, and classic Bharatanatyam karana reliefs.",
    funFacts: [
      "Over 130,000 tons of granite were transported cleanly from quarries over 50 km away.",
      "The monolithic Nandi sculpture guarding the courtyard weighs about 25 tons.",
      "Ancient granite walls stay naturally cooler inside even in sunny weather.",
    ],
    tips: [
      "Visit 06:30–09:00 AM or after 04:30 PM for gentle sunlight and cool stone floors.",
      "Leave footwear at the clean shoe counter near East Gate.",
      "North Main Gate offers step-free stone access for families and wheelchairs.",
    ],
  },
  {
    id: "meenakshi-02",
    qrCode: "HP-QR-MEENAKSHI-02",
    keys: ["meenakshi", "madurai", "amman", "thousand pillar", "gopuram", "sundareshwar"],
    lat: 9.9195,
    lng: 78.1193,
    name: "Meenakshi Amman Temple",
    city: "Madurai, Tamil Nadu",
    era: "12th–17th Century CE (Pandya & Nayak)",
    category: "Historic Dravidian Temple",
    history:
      "At the spiritual heart of 2,500-year-old Madurai, Meenakshi Amman Temple was expanded across the Pandya and Nayak eras as an active cultural and civic center.",
    architecture:
      "Fourteen vibrant painted gopuram towers rise above concentric prakaram halls, the sacred Golden Lotus Tank, and the sculpted 985-pillar hall.",
    cultural:
      "Celebrated for Sangam literature heritage, musical stone pillars that chime distinct notes when lightly tapped, and the annual Chithirai festival.",
    funFacts: [
      "The tallest Southern Gopuram stands nearly 170 feet high with over 1,500 painted sculptures.",
      "Musical pillars in the outer hall produce different classical notes from solid stone.",
      "The Golden Lotus Tank was historically used by Tamil Sangam poets to judge literature.",
    ],
    tips: [
      "Morning (06:00–11:00 AM) is peaceful and cool across the inner corridors.",
      "Cameras and phones may need cloakroom deposit depending on inner shrine rules.",
      "Dress modestly covering shoulders and knees.",
    ],
  },
  {
    id: "mahabalipuram-shore-02",
    qrCode: "HP-QR-SHORE-03",
    keys: ["shore temple", "mahabalipuram", "mamallapuram", "pallava", "pancha ratha"],
    lat: 12.6165,
    lng: 80.1993,
    name: "Shore Temple, Mahabalipuram",
    city: "Mamallapuram, Tamil Nadu",
    era: "c. 700–728 CE (Pallava Dynasty)",
    category: "UNESCO Coastal Stone Temple",
    history:
      "Commissioned under Pallava King Narasimhavarman II (Rajasimha), this twin-spired structural temple stood beside ancient Bay of Bengal port trade routes.",
    architecture:
      "Carved directly from coastal charnockite granite blocks, it features twin stepped shrines aligned to catch the rising sea sun and a boundary wall lined with seated Nandi sculptures.",
    cultural:
      "One of the earliest free-standing structural stone temples in South India, bridging rock-cut cave art and monumental structural temple architecture.",
    funFacts: [
      "Its eastern shrine was aligned so morning ocean sunlight shines straight into the sanctum.",
      "Ancient Pallava stone bund walls helped shield the shrine from salt winds for 1,300 years.",
      "Nearby Arjuna's Penance is one of the largest open-air rock reliefs in the world.",
    ],
    tips: [
      "Early sunrise (06:00 AM) offers ocean breezes and golden light for photos.",
      "Carry drinking water and sun hats when walking coastal granite paths.",
      "Stay on marked sand/stone walkways to protect soft carved lions.",
    ],
  },
  {
    id: "hampi-chariot-03",
    qrCode: "HP-QR-HAMPI-04",
    keys: ["hampi", "chariot", "vittala", "vittala", "vijayanagara", "musical pillar"],
    lat: 15.3422,
    lng: 76.4754,
    name: "Vittala Stone Chariot, Hampi",
    city: "Hampi, Karnataka",
    era: "16th Century CE (Vijayanagara Empire)",
    category: "UNESCO Heritage Monument",
    history:
      "Carved during Emperor Krishnadevaraya's reign in the Vijayanagara capital, this ornamental shrine replicates a ceremonial wooden temple chariot in solid granite.",
    architecture:
      "Though appearing carved from a single boulder, it is assembled cleanly from fitted granite blocks with stone wheels and sculpted elephants guarding its front stairs.",
    cultural:
      "Featured on India's currency and celebrated worldwide alongside Hampi's 56 resonant musical pillars in the Maha Mantapa hall.",
    funFacts: [
      "The stone chariot's finely carved granite wheels look ready to roll across the courtyard.",
      "Originally two proud horses stood at the front before sculpted elephants replaced them.",
      "Sunrise paints the surrounding boulder hills bright amber-gold.",
    ],
    tips: [
      "Use quiet battery buggies along the Vittala Bazaar road if walking with kids or elders.",
      "Early morning before 09:30 AM keeps the open courtyard comfortable.",
      "Do not lean on or tap protected musical pillars.",
    ],
  },
  {
    id: "rameswaram-05",
    qrCode: "HP-QR-RAMESWARAM-05",
    keys: ["rameswaram", "ramanathaswamy", "corridor", "pillar corridor", "theertham"],
    lat: 9.2881,
    lng: 79.3174,
    name: "Ramanathaswamy Temple Corridor",
    city: "Rameswaram, Tamil Nadu",
    era: "12th–17th Century CE (Pandya & Setupati)",
    category: "Sacred Island Heritage Temple",
    history:
      "Located on Pamban Island, Ramanathaswamy Temple was shaped across centuries by Pandya, Chola, and Ramnad Setupati rulers into an engineering marvel of perspective corridors.",
    architecture:
      "Holds one of the longest temple corridors in the world—over 1,200 carved sandstone and granite pillars repeating in exact visual symmetry.",
    cultural:
      "Famous for its 22 sacred freshwater wells inside the coastal temple campus and serene geometric colonnades.",
    funFacts: [
      "Its third corridor stretches roughly 197 meters long on both north and south sides.",
      "Columns align so precisely you can look straight down dozens of arches at once.",
      "Each pillar bears distinct lotus brackets and yali motifs carved centuries ago.",
    ],
    tips: [
      "Walk barefoot slowly along cool stone corridors; morning hours are tranquil.",
      "Keep valuables dry if participating in temple tank rituals.",
      "Pair your visit with a daylight view of the Pamban Bridge.",
    ],
  },
  {
    id: "gangaikonda-06",
    qrCode: "HP-QR-GANGAI-06",
    keys: ["gangaikonda", "cholapuram", "rajendra chola", "simhakeni"],
    lat: 11.2057,
    lng: 79.4494,
    name: "Gangaikonda Cholapuram Temple",
    city: "Jayankondam, Tamil Nadu",
    era: "c. 1035 CE (Rajendra Chola I)",
    category: "UNESCO Great Living Chola Temple",
    history:
      "Founded by Emperor Rajendra Chola I after his northern expedition to the Ganga river, serving as the imperial Chola capital for over two centuries.",
    architecture:
      "Its curved 180-foot granite Vimana tapers inward gracefully—unlike Thanjavur's straight-edged pyramid—flanked by majestic Chola stone sculptures of Chandikesvara and Nataraja.",
    cultural:
      "Houses the iconic Simhakeni lion-guarded stepwell and peaceful green courtyards celebrating high Chola stone artistry.",
    funFacts: [
      "The gently curved vimana profile gives the tower a softer silhouette against the sky.",
      "A giant carved lion stands guard over the Simhakeni stepwell.",
      "Much quieter than city temples—ideal for calm sketches and relaxed walks.",
    ],
    tips: [
      "Open lawns make afternoon photography bright from 04:00–05:45 PM.",
      "Combine cleanly with Airavatesvara Temple at Darasuram on a day trip.",
      "Bring a hat for sunny outdoor lawns.",
    ],
  },
];

export async function answerQuestionStrictly({
  env = null,
  message = "",
  language = "en",
  monuments = [],
  zones = [],
  facts = [],
  geminiApiKey = "",
} = {}) {
  const q = String(message || "").trim();
  const lower = q.toLowerCase();
  const lang = String(language || "en").toLowerCase().slice(0, 5) || "en";
  const isTa = lang === "ta";

  if (!q) {
    return {
      reply: isTa
        ? "நான் ஹெரிட்டேஜ்பல்ஸ் வழிகாட்டி! எந்தக் கோயில், வரலாறு, நேரம் அல்லது உதவி பற்றி கேட்க விரும்புகிறீர்கள்?"
        : "Hi! Ask me any question about a monument, history, architecture, visiting hours, food, or travel tips.",
      source: "grounded_assistant",
      confidence: 1.0,
    };
  }

  if (/^(hi|hello|hey|vanakkam|namaste|good morning|good evening)\b/i.test(lower) && lower.length < 24) {
    return {
      reply: isTa
        ? "வணக்கம்! எந்த இடத்தின் வரலாறு, கட்டிடக்கலை அல்லது பயணத் தகவலை அறிய விரும்புகிறீர்கள்?"
        : "Hello! Ask me about any temple, monument, history fact, crowd level, or best time to visit.",
      source: "grounded_assistant",
      confidence: 0.99,
    };
  }

  // Try Cloudflare Workers AI first when deployed on Cloudflare — answers ANY question clearly
  if (env?.AI) {
    const quietZone = [...(zones || [])].filter((z) => !z.recoveryLocked).sort((a, b) => (a.stressScore || 0) - (b.stressScore || 0))[0];
    const lockedNames = (zones || []).filter((z) => z.recoveryLocked).map((z) => z.name);

    const sysPrompt =
      `You are HeritagePulse AI Guide — a warm, smart, kid-friendly assistant. Language code: "${lang}". ` +
      `Answer ANY question the user asks clearly, accurately, and politely in 2 to 4 concise sentences (monuments, Indian & world history, travel, hotels, food, science, math, festivals, safety, or general knowledge). Never refuse general questions. ` +
      `Do NOT volunteer unrelated Stepwell crowd stress or ticket prices unless the user asks about crowds, quiet zones, tickets, or closures. ` +
      `If asked about crowds right now, quietest monitored zone is ${quietZone?.name || "Stepwell Pavilion"} (${quietZone?.stressScore ?? 28}% stress; locked zones: ${lockedNames.join(", ") || "none"}).`;

    for (const modelId of [
      "@cf/meta/llama-3.1-8b-instruct-fast",
      "@cf/meta/llama-3.2-3b-instruct",
      "@cf/meta/llama-3.1-8b-instruct",
    ]) {
      try {
        const aiResp = await Promise.race([
          env.AI.run(modelId, {
            messages: [
              { role: "system", content: sysPrompt },
              { role: "user", content: q.slice(0, 600) },
            ],
            max_tokens: 260,
            temperature: 0.35,
          }),
          new Promise((_, reject) => setTimeout(() => reject(new Error("AI_TIMEOUT")), 8000)),
        ]);
        const aiText = extractWorkersAiText(aiResp);
        if (aiText.length > 8) {
          return { reply: aiText, source: "workers-ai", model: modelId, confidence: 0.94 };
        }
      } catch (_) {}
    }
  }

  // Optional Gemini API when running on Node with GEMINI_API_KEY
  if (geminiApiKey) {
    try {
      const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiApiKey}`;
      const res = await fetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Answer ONLY the exact question below in 2-4 simple, friendly sentences in language '${lang}'. Never add unrelated ticket fees or crowd telemetry unless asked. Question: ${q}`,
                },
              ],
            },
          ],
        }),
        signal: AbortSignal.timeout(5500),
      });
      if (res.ok) {
        const json = await res.json();
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text && String(text).trim().length > 8) {
          return { reply: String(text).trim(), source: "gemini", confidence: 0.9 };
        }
      }
    } catch (_) {}
  }

  // Strict topic-matched deterministic engine (NEVER leaks unasked boilerplate)
  const matchedFact = (facts || []).find((f) => Array.isArray(f.keywords) && f.keywords.some((kw) => lower.includes(kw)));
  if (matchedFact) {
    return {
      reply: `${matchedFact.verdict}: ${isTa && matchedFact.officialFactTa ? matchedFact.officialFactTa : matchedFact.officialFact} (${matchedFact.source})`,
      source: matchedFact.source || "verified_facts",
      confidence: 0.96,
    };
  }

  // Match any specific monument mentioned in the question
  const guide = CURATED_PLACE_GUIDES.find((g) => g.keys.some((k) => lower.includes(k)));
  if (guide) {
    if (lower.includes("arch") || lower.includes("build") || lower.includes("built") || lower.includes("height") || lower.includes("tower") || lower.includes("stone")) {
      return { reply: `${guide.name} (${guide.era}): ${guide.architecture}`, source: "curated_architecture", confidence: 0.94 };
    }
    if (lower.includes("tip") || lower.includes("time") || lower.includes("open") || lower.includes("visit") || lower.includes("hour")) {
      return { reply: `${guide.name} visitor tips: ${guide.tips.join(" ")}`, source: "curated_visitor_guide", confidence: 0.94 };
    }
    if (lower.includes("fact") || lower.includes("fun") || lower.includes("unique") || lower.includes("special")) {
      return { reply: `${guide.name}: ${guide.funFacts.slice(0, 2).join(" ")}`, source: "curated_facts", confidence: 0.94 };
    }
    return { reply: `${guide.name} (${guide.city}, ${guide.era}): ${guide.history} ${guide.cultural}`, source: "curated_heritage", confidence: 0.95 };
  }

  // Crowds / Quiet zone — ONLY when asked!
  if (/(quiet|crowd|busy|rush|wait|queue|stress|lock|safe zone|அமைதி|கூட்டம்)/i.test(lower)) {
    const quiet = [...(zones || [])].filter((z) => !z.recoveryLocked).sort((a, b) => (a.stressScore || 0) - (b.stressScore || 0))[0];
    const locked = (zones || []).filter((z) => z.recoveryLocked);
    if (quiet) {
      return {
        reply: isTa
          ? `தற்போது ${quiet.nameTa || quiet.name} அமைதியாக உள்ளது (${quiet.stressScore}% அழுத்தம், ${quiet.occupancy}/${quiet.capacity} பார்வையாளர்கள்).`
          : `${quiet.name} is currently the quietest area (${quiet.stressScore}% stress, ${quiet.occupancy}/${quiet.capacity} visitors).${locked.length ? ` Rest lock active on: ${locked.map((z) => z.name).join(", ")}.` : ""}`,
        source: "live_zone_telemetry",
        confidence: 0.92,
      };
    }
  }

  // Tickets / Price / Timings — ONLY when asked!
  if (/(ticket|price|fee|cost|entry|pass|book|timing|open|close|hour|கட்டணம்|டிக்கெட்)/i.test(lower)) {
    const m = monuments?.[0];
    return {
      reply: isTa
        ? `அதிகாரப்பூர்வ நுழைவுக் கட்டணம் ₹${m?.entry_fee_inr || 40} (கோயில் வளாகம் 06:00 AM–08:30 PM). செயலியின் Plan பகுதியில் QR நுழைவுச் சீட்டைப் பதிவு செய்யலாம்.`
        : `Official monument entry fee is ₹${m?.entry_fee_inr || 40} (most temples allow free courtyard entry between 06:00 AM – 08:30 PM). Book official QR passes cleanly inside the Plan tab.`,
      source: "official_site_tariff",
      confidence: 0.96,
    };
  }

  // Accessibility — ONLY when asked!
  if (/(wheelchair|ramp|access|elder|senior|step-free|water|toilet|restroom)/i.test(lower)) {
    const m = monuments?.[0];
    return {
      reply: m?.accessibility_en || "Step-free stone ramps are at North Main Gate and Nandi Courtyard, with shaded rest seating and clean drinking water nearby.",
      source: "site_accessibility_guide",
      confidence: 0.95,
    };
  }

  // SOS / Emergency — ONLY when asked!
  if (/(sos|emergency|help me|ambulance|police|lost|danger|hurt|அவசர)/i.test(lower)) {
    return {
      reply: isTa
        ? "உடனடி உதவிக்கு கீழே உள்ள SOS தாவலில் உள்ள சிவப்பு SOS பொத்தானை அழுத்தவும்; அருகிலுள்ள வடக்கு மற்றும் கிழக்கு பாதுகாப்பு மையங்கள் உடனே எச்சரிக்கப்படும்."
        : "For immediate help, open the SOS tab and tap the red Emergency SOS button to alert nearby security teams, or follow signs to North & East Exit Gates.",
      source: "emergency_safety_guide",
      confidence: 0.98,
    };
  }

  // Heritage terms FAQ
  if (/(gopuram|vimana|mandapa|nandi|chola|pallava|granite|unesco|chariot|musical pillar)/i.test(lower)) {
    if (lower.includes("gopuram")) {
      return { reply: "A Gopuram is a monumental ornate entrance gateway tower of South Indian Dravidian temples, sculpted with mythological stories and painted carvings.", source: "heritage_glossary", confidence: 0.92 };
    }
    if (lower.includes("vimana")) {
      return { reply: "A Vimana is the stepped pyramid tower rising directly above a temple's inner sanctum (Garbhagriha), crowned by a stone kalasha finial.", source: "heritage_glossary", confidence: 0.92 };
    }
    if (lower.includes("nandi")) {
      return { reply: "Nandi is the sacred bull Guardian facing Lord Shiva in temple courtyards. At Thanjavur, the Nandi pavilion holds a 25-ton monolithic granite sculpture.", source: "heritage_glossary", confidence: 0.92 };
    }
  }

  // Live Wikipedia OpenSearch + Summary fallback so ANY general topic answers cleanly even without Workers AI / Gemini
  const isNodeTest = typeof process !== "undefined" && process.env?.NODE_ENV === "test";
  if (!isNodeTest) {
    try {
      const cleanTerm = q.replace(/^(who|what|where|when|why|how|tell me about|explain|define)\s+(is|was|are|were|built|made|the|a|an)?\s*/i, "").replace(/[?!.]+$/, "").trim();
      const searchQ = cleanTerm.length >= 2 ? cleanTerm : q;
      const osRes = await fetch(
        `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(searchQ)}&limit=1&namespace=0&format=json`,
        { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(2600) }
      );
      if (osRes.ok) {
        const osJson = await osRes.json();
        const title = Array.isArray(osJson) && Array.isArray(osJson[1]) ? osJson[1][0] : null;
        if (title) {
          const sumRes = await fetch(
            `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/\s+/g, "_"))}`,
            { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(2600) }
          );
          if (sumRes.ok) {
            const sumJson = await sumRes.json();
            if (typeof sumJson?.extract === "string" && sumJson.extract.trim().length > 20) {
              const shortExtract = sumJson.extract.trim().split(/(?<=[.!?])\s+/).slice(0, 3).join(" ");
              return { reply: shortExtract, source: "wikipedia_summary", confidence: 0.88 };
            }
          }
        }
      }
    } catch (_) {}
  }

  return {
    reply: isTa
      ? `"${q}" பற்றிய தகவலை உடனடியாகப் பெற இணைய இணைப்பைச் சரிபார்க்கவும். கோயில் வரலாறு, நுழைவுச் சீட்டு, அல்லது அமைதியான பகுதி குறித்தும் கேட்கலாம்.`
      : `I can answer questions about any monument, history, travel plan, or general topic when connected. Ask about temples like Brihadisvara, Meenakshi, Shore Temple, Hampi, tickets, quiet zones, or try again once online.`,
    source: "grounded_topic_router",
    confidence: 0.78,
  };
}

export async function analyzeGeoTaggedPlace({
  env = null,
  imageBase64 = "",
  lat = null,
  lng = null,
  locationHint = "",
  language = "en",
  monuments = [],
  zones = [],
  geminiApiKey = "",
} = {}) {
  const cleanLat = Number.isFinite(Number(lat)) ? Number(lat) : null;
  const cleanLng = Number.isFinite(Number(lng)) ? Number(lng) : null;
  const lang = String(language || "en").toLowerCase().slice(0, 5) || "en";
  const nowIso = new Date().toISOString();

  // 1. Reverse-geocode GPS & discover nearby real places
  let rev = { displayName: locationHint || "Location attached", city: "", neighbourhood: "", road: "" };
  let nearby = [];
  if (cleanLat != null && cleanLng != null) {
    const [revRes, discRes] = await Promise.allSettled([
      reverseGeocode(cleanLat, cleanLng),
      discoverRealNearbyPlaces(cleanLat, cleanLng, { radiusKm: 1.5 }),
    ]);
    if (revRes.status === "fulfilled" && revRes.value) rev = revRes.value;
    if (discRes.status === "fulfilled" && Array.isArray(discRes.value?.places)) {
      nearby = discRes.value.places.slice(0, 8);
    }
  }

  // 2. Match curated heritage monument if close (within 8 km) or mentioned in hint
  let matchedCurated = null;
  let bestCuratedDist = 9999;
  for (const g of CURATED_PLACE_GUIDES) {
    const d = cleanLat != null && cleanLng != null ? haversineKm(cleanLat, cleanLng, g.lat, g.lng) : null;
    if (d != null && d < 8.0 && d < bestCuratedDist) {
      bestCuratedDist = d;
      matchedCurated = g;
    } else if (!matchedCurated && locationHint && g.keys.some((k) => locationHint.toLowerCase().includes(k))) {
      matchedCurated = g;
    }
  }

  // Prefer nearest verified tourist/historic/temple place from Overpass/Wiki if curated isn't right next to user
  const closestTourist = nearby.find((p) => p.category === "tourist" && (p.distanceKm ?? 9) <= 1.2) || nearby[0] || null;

  let placeName =
    (matchedCurated && bestCuratedDist <= 2.5 ? matchedCurated.name : "") ||
    closestTourist?.name ||
    matchedCurated?.name ||
    (rev.road && rev.city ? `${rev.road}, ${rev.city}` : "") ||
    rev.displayName ||
    locationHint ||
    "Geo-Tagged Landmark";
  let subtitle = closestTourist?.subtitle || matchedCurated?.category || rev.city || "Live GPS Heritage Scan";
  let city = matchedCurated?.city || [rev.city, rev.state].filter(Boolean).join(", ") || rev.displayName || "India";
  let era = matchedCurated?.era || "Verified Geo-Tagged Place";
  let category = matchedCurated?.category || closestTourist?.subtitle || "Cultural & Local Landmark";
  let visualSummary = "Analyzed from live camera capture and GPS geo-tag.";
  let history =
    matchedCurated?.history ||
    (closestTourist
      ? `${placeName} is situated in ${city}, captured at ${cleanLat?.toFixed(4) ?? "--"}, ${cleanLng?.toFixed(4) ?? "--"}. Nearby points on record include ${nearby.slice(0, 3).map((x) => x.name).join(", ") || "local streets and shrines"}.`
      : `Captured at ${rev.displayName || `${cleanLat?.toFixed(4) ?? "--"}, ${cleanLng?.toFixed(4) ?? "--"}`}. HeritagePulse combined your live GPS geo-tag with local OpenStreetMap and Wikipedia records.`);
  let architecture =
    matchedCurated?.architecture ||
    `Located along ${rev.road || rev.neighbourhood || city}. Explore surrounding historic markers, stonework, or public signage around this spot.`;
  let culturalSignificance =
    matchedCurated?.cultural ||
    `Part of the local heritage landscape in ${city}. Open nearby places below to see walking times and directions.`;
  let funFacts = matchedCurated?.funFacts || [
    `GPS Geo-Tag: ${cleanLat != null ? `${cleanLat.toFixed(5)}° N, ${cleanLng.toFixed(5)}° E` : "Location tagged"}.`,
    nearby.length ? `Nearest discovered landmark: ${nearby[0].name} (${nearby[0].distanceLabel || "nearby"}).` : "Capture a clear view of a monument or plaque for richer visual notes.",
  ];
  let visitorTips = matchedCurated?.tips || [
    "Stay hydrated and look for official ASI or state tourism info boards.",
    "Save or bookmark your photo report cleanly if you notice missing signage.",
  ];
  let aiPowered = false;
  let aiModel = "geo-grounded";
  let visionAnalyzed = false;

  // 3. Parse image bytes cleanly if supplied (supports "data:image/...;base64,..." or raw base64)
  const rawB64 = String(imageBase64 || "").replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, "").trim();
  const hasImage = rawB64.length > 64;
  let visionNotes = "";

  if (env?.AI && hasImage) {
    try {
      const bin = atob(rawB64.slice(0, 1_400_000));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
      const imageArray = Array.from(bytes);

      const visionPrompt =
        `You are a friendly heritage & travel expert looking at a traveler's live geo-tagged camera photo.\n` +
        `GPS Geo-Tag: ${cleanLat != null ? `${cleanLat.toFixed(5)}, ${cleanLng.toFixed(5)}` : "unknown"} (${rev.displayName || locationHint}).\n` +
        `Nearby OSM/Wikipedia places: ${nearby.slice(0, 5).map((p) => `${p.name} (${p.subtitle}, ${p.distanceLabel})`).join("; ") || "none"}.\n` +
        `Describe concisely what you see in the photo and identify the monument, temple, architecture, signboard, or place.`;

      try {
        const visRes = await Promise.race([
          env.AI.run("@cf/meta/llama-3.2-11b-vision-instruct", {
            messages: [{ role: "user", content: visionPrompt }],
            image: imageArray,
            max_tokens: 260,
          }),
          new Promise((_, reject) => setTimeout(() => reject(new Error("VISION_TIMEOUT")), 12000)),
        ]);
        const txt = extractWorkersAiText(visRes);
        if (txt.length > 15) {
          visionNotes = txt;
          visionAnalyzed = true;
          aiModel = "@cf/meta/llama-3.2-11b-vision-instruct";
        }
      } catch (_) {
        try {
          const llavaRes = await Promise.race([
            env.AI.run("@cf/llava-hf/llava-1.5-7b-hf", {
              image: imageArray,
              prompt: visionPrompt,
              max_tokens: 220,
            }),
            new Promise((_, reject) => setTimeout(() => reject(new Error("LLAVA_TIMEOUT")), 10000)),
          ]);
          const txt = extractWorkersAiText(llavaRes);
          if (txt.length > 15) {
            visionNotes = txt;
            visionAnalyzed = true;
            aiModel = "@cf/llava-hf/llava-1.5-7b-hf";
          }
        } catch (_) {}
      }
    } catch (_) {}
  }

  // 4. Synthesize complete structured place details with Workers AI LLM (or Gemini)
  if (env?.AI) {
    try {
      const synthSys =
        `You are HeritagePulse Geo-Camera Guide writing in language "${lang}" cleanly so even a child can understand. ` +
        `Return STRICT JSON only with keys: placeName, subtitle, era, category, visualSummary (2 sentences), history (3 crisp sentences), architecture (2 sentences), culturalSignificance (2 sentences), funFacts (array of 3 short strings), visitorTips (array of 3 short strings). Do NOT fabricate imaginary places not matching the geo-tag or visual description.`;
      const synthUser =
        `Geo-Tag: ${cleanLat != null ? `${cleanLat.toFixed(5)}, ${cleanLng.toFixed(5)}` : "none"} (${rev.displayName || locationHint}).\n` +
        `Nearby Verified Places: ${nearby.slice(0, 6).map((p) => `${p.name} [${p.subtitle}, ${p.distanceLabel}]`).join("; ") || "None"}.\n` +
        (matchedCurated ? `Matched Curated Guide: ${matchedCurated.name} - ${matchedCurated.history}\n` : "") +
        (visionNotes ? `Visual Camera Observation: ${visionNotes}\n` : "Visual Camera Observation: Photo captured on site; prioritize visual framing + exact geo-tag landmarks.\n");

      const synthResp = await Promise.race([
        env.AI.run("@cf/meta/llama-3.1-8b-instruct-fast", {
          messages: [
            { role: "system", content: synthSys },
            { role: "user", content: synthUser },
          ],
          max_tokens: 520,
          temperature: 0.25,
        }),
        new Promise((_, reject) => setTimeout(() => reject(new Error("AI_TIMEOUT")), 9000)),
      ]);
      const parsed = parseAiJsonObject(extractWorkersAiText(synthResp));
      if (parsed && typeof parsed === "object") {
        if (typeof parsed.placeName === "string" && parsed.placeName.trim().length > 2) placeName = parsed.placeName.trim();
        if (typeof parsed.subtitle === "string" && parsed.subtitle.trim().length > 2) subtitle = parsed.subtitle.trim();
        if (typeof parsed.era === "string" && parsed.era.trim().length > 2) era = parsed.era.trim();
        if (typeof parsed.category === "string" && parsed.category.trim().length > 2) category = parsed.category.trim();
        if (typeof parsed.visualSummary === "string" && parsed.visualSummary.trim().length > 6) visualSummary = parsed.visualSummary.trim();
        if (typeof parsed.history === "string" && parsed.history.trim().length > 10) history = parsed.history.trim();
        if (typeof parsed.architecture === "string" && parsed.architecture.trim().length > 8) architecture = parsed.architecture.trim();
        if (typeof parsed.culturalSignificance === "string" && parsed.culturalSignificance.trim().length > 8) culturalSignificance = parsed.culturalSignificance.trim();
        if (Array.isArray(parsed.funFacts) && parsed.funFacts.length) funFacts = parsed.funFacts.map(String).slice(0, 4);
        if (Array.isArray(parsed.visitorTips) && parsed.visitorTips.length) visitorTips = parsed.visitorTips.map(String).slice(0, 4);
        aiPowered = true;
        if (!visionAnalyzed) aiModel = "@cf/meta/llama-3.1-8b-instruct-fast";
      } else if (visionNotes) {
        visualSummary = visionNotes;
        aiPowered = true;
      }
    } catch (_) {
      if (visionNotes) {
        visualSummary = visionNotes;
        aiPowered = true;
      }
    }
  } else if (geminiApiKey && hasImage) {
    try {
      const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiApiKey}`;
      const res = await fetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Analyze this geo-tagged heritage photo in language '${lang}'. Geo-tag: ${rev.displayName || locationHint} (${cleanLat}, ${cleanLng}). Return strict JSON keys: placeName, subtitle, era, category, visualSummary, history, architecture, culturalSignificance, funFacts (3 items), visitorTips (3 items).`,
                },
                { inlineData: { mimeType: "image/jpeg", data: rawB64.slice(0, 1_400_000) } },
              ],
            },
          ],
        }),
        signal: AbortSignal.timeout(9000),
      });
      if (res.ok) {
        const j = await res.json();
        const parsed = parseAiJsonObject(j?.candidates?.[0]?.content?.parts?.[0]?.text || "");
        if (parsed) {
          placeName = parsed.placeName || placeName;
          subtitle = parsed.subtitle || subtitle;
          era = parsed.era || era;
          category = parsed.category || category;
          visualSummary = parsed.visualSummary || visualSummary;
          history = parsed.history || history;
          architecture = parsed.architecture || architecture;
          culturalSignificance = parsed.culturalSignificance || culturalSignificance;
          if (Array.isArray(parsed.funFacts) && parsed.funFacts.length) funFacts = parsed.funFacts.map(String).slice(0, 4);
          if (Array.isArray(parsed.visitorTips) && parsed.visitorTips.length) visitorTips = parsed.visitorTips.map(String).slice(0, 4);
          aiPowered = true;
          visionAnalyzed = true;
          aiModel = "gemini-2.0-flash";
        }
      }
    } catch (_) {}
  }

  const audioScript = `${placeName}, ${city}. ${visualSummary} ${history} Architecture note: ${architecture}`;

  return {
    ok: true,
    placeName,
    subtitle,
    category,
    era,
    city,
    geoTag: {
      lat: cleanLat,
      lng: cleanLng,
      formattedCoords: cleanLat != null && cleanLng != null ? `${cleanLat.toFixed(5)}°, ${cleanLng.toFixed(5)}°` : "GPS unavailable",
      address: rev.displayName || locationHint || city,
      capturedAt: nowIso,
    },
    visualSummary,
    history,
    architecture,
    culturalSignificance,
    funFacts,
    visitorTips,
    nearbyLandmarks: nearby.slice(0, 5),
    matchedQrCode: matchedCurated?.qrCode || null,
    matchedMonumentId: matchedCurated?.id || monuments?.[0]?.id || null,
    audioScript,
    aiPowered,
    aiModel,
    visionAnalyzed,
    source: visionAnalyzed ? "vision_geo_ai" : aiPowered ? "geo_ai" : "geo_osm_grounded",
    language: lang,
  };
}

