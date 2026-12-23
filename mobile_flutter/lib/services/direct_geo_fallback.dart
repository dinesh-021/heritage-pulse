import 'dart:convert';
import 'package:http/http.dart' as http;
import '../models/models.dart';
import 'local_decision_engine.dart';
import 'offline_seed.dart';

/// Pure real-world fallback with built-in offline dataset when backend or internet is unavailable.
class DirectGeoFallback {
  static Future<String?> reverseLabel(double lat, double lng) async {
    try {
      final res = await http
          .get(Uri.parse('https://photon.komoot.io/reverse?lon=$lng&lat=$lat'))
          .timeout(const Duration(seconds: 4));
      if (res.statusCode == 200) {
        final j = jsonDecode(res.body) as Map<String, dynamic>;
        final features = (j['features'] as List?) ?? [];
        if (features.isNotEmpty) {
          final p = Map<String, dynamic>.from((features.first as Map)['properties'] as Map? ?? {});
          final parts = [p['name'] ?? p['street'], p['district'] ?? p['suburb'], p['city'] ?? p['state']]
              .where((e) => e != null && e.toString().isNotEmpty)
              .map((e) => e.toString())
              .toSet()
              .take(3)
              .toList();
          if (parts.isNotEmpty) return parts.join(', ');
        }
      }
    } catch (_) {}
    final nearest = OfflineSeed.offlineNearbyAround(lat, lng, 50);
    if (nearest.isNotEmpty && (nearest.first.distanceKm ?? 999) < 25) {
      return '${nearest.first.address} (Offline GPS)';
    }
    return 'Nearby GPS (${lat.toStringAsFixed(3)}, ${lng.toStringAsFixed(3)})';
  }

  static Future<List<NearbyPlaceModel>> searchText(String query, {double? nearLat, double? nearLng}) async {
    final q = query.trim();
    if (q.isEmpty) return [];
    try {
      final bias = (nearLat != null && nearLng != null) ? '&lat=$nearLat&lon=$nearLng' : '';
      final res = await http
          .get(Uri.parse('https://photon.komoot.io/api/?q=${Uri.encodeQueryComponent(q)}$bias&limit=8'))
          .timeout(const Duration(seconds: 5));
      if (res.statusCode == 200) {
        final j = jsonDecode(res.body) as Map<String, dynamic>;
        final features = (j['features'] as List?) ?? [];
        final out = <NearbyPlaceModel>[];
        for (var i = 0; i < features.length; i++) {
          final f = Map<String, dynamic>.from(features[i] as Map);
          final coords = ((f['geometry'] as Map?)?['coordinates'] as List?) ?? [];
          if (coords.length < 2) continue;
          final lng = (coords[0] as num).toDouble();
          final lat = (coords[1] as num).toDouble();
          final p = Map<String, dynamic>.from((f['properties'] as Map?) ?? {});
          final dKm = LocalDecisionEngine.haversineKm(nearLat, nearLng, lat, lng);
          final tr = computeTravelForKm(dKm);
          out.add(NearbyPlaceModel(
            id: 'PH-${p['osm_id'] ?? i}',
            name: p['name']?.toString() ?? q,
            category: _inferCat(p['osm_key']?.toString(), p['osm_value']?.toString(), p['name']?.toString()),
            subcategory: (p['osm_value'] ?? 'place').toString(),
            lat: lat,
            lng: lng,
            distanceKm: dKm,
            distanceLabel: tr.$1,
            walkMinutes: tr.$2,
            autoMinutes: tr.$3,
            carMinutes: tr.$4,
            address: [p['street'], p['district'] ?? p['suburb'], p['city'], p['state']].where((x) => x != null && x.toString().isNotEmpty).join(', '),
          ));
        }
        if (out.isNotEmpty) return out;
      }
    } catch (_) {}

    // Offline search fallback over bundled places
    final low = q.toLowerCase();
    final baseLat = nearLat ?? 10.7828;
    final baseLng = nearLng ?? 79.1318;
    final pool = OfflineSeed.offlineNearbyAround(baseLat, baseLng, 800);
    final matches = pool
        .where((p) =>
            p.name.toLowerCase().contains(low) ||
            p.address.toLowerCase().contains(low) ||
            p.subcategory.toLowerCase().contains(low) ||
            p.category.toLowerCase().contains(low))
        .toList();
    return matches.isNotEmpty ? matches : pool.take(6).toList();
  }

  static Future<List<NearbyPlaceModel>> discoverWikipediaNearby(double lat, double lng, double radiusKm) async {
    try {
      final radiusM = (radiusKm * 1000).clamp(1500, 10000).round();
      final url =
          'https://en.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=$lat|$lng&gsradius=$radiusM&gslimit=20&format=json&origin=*';
      final res = await http.get(Uri.parse(url)).timeout(const Duration(seconds: 5));
      if (res.statusCode == 200) {
        final j = jsonDecode(res.body) as Map<String, dynamic>;
        final list = (((j['query'] as Map?)?['geosearch']) as List?) ?? [];
        if (list.isNotEmpty) {
          return list.map((raw) {
            final w = Map<String, dynamic>.from(raw as Map);
            final pLat = (w['lat'] as num).toDouble();
            final pLng = (w['lon'] as num).toDouble();
            final dKm = LocalDecisionEngine.haversineKm(lat, lng, pLat, pLng);
            final tr = computeTravelForKm(dKm);
            final title = w['title']?.toString() ?? 'Landmark';
            return NearbyPlaceModel(
              id: 'WIKI-${w['pageid']}',
              name: title,
              category: _inferCat(null, null, title),
              subcategory: 'Visiting Place',
              lat: pLat,
              lng: pLng,
              distanceKm: dKm,
              distanceLabel: tr.$1,
              walkMinutes: tr.$2,
              autoMinutes: tr.$3,
              carMinutes: tr.$4,
              address: '${tr.$1} away',
              description: 'Nearby spot (${tr.$1})',
              ratingScore: 72,
              source: 'wikipedia',
            );
          }).toList();
        }
      }
    } catch (_) {}
    return OfflineSeed.offlineNearbyAround(lat, lng, radiusKm);
  }

  static (String, int, int, int) computeTravelForKm(double? dKm) {
    if (dKm == null) return ('--', 5, 4, 4);
    final road = dKm * 1.28;
    final label = dKm < 1 ? '${(dKm * 1000).round()} m' : '${dKm.toStringAsFixed(1)} km';
    final walk = ((road / 4.6) * 60).round().clamp(1, 300);
    final auto = (((road / 24.0) * 60).round() + 2).clamp(2, 240);
    final car = (((road / 33.0) * 60).round() + 3).clamp(3, 240);
    return (label, walk, auto, car);
  }

  static String _inferCat(String? key, String? val, String? name) {
    final k = (key ?? '').toLowerCase();
    final v = (val ?? '').toLowerCase();
    final n = (name ?? '').toLowerCase();
    if ((k == 'tourism' && ['hotel', 'guest_house', 'hostel', 'resort', 'motel'].contains(v)) ||
        RegExp(r'\b(hotel|residency|inn|lodge|resort|suites)\b').hasMatch(n)) {
      return 'hotel';
    }
    if (k == 'shop' || v == 'marketplace' || v == 'mall' || RegExp(r'\b(mall|market|bazaar|silks|jewellers|shop|store)\b').hasMatch(n)) {
      return 'shop';
    }
    if (['restaurant', 'cafe', 'fast_food'].contains(v) || RegExp(r'\b(restaurant|cafe|bhavan|mess|bakery)\b').hasMatch(n)) {
      return 'food';
    }
    return 'tourist';
  }

  static Map<String, dynamic> buildLocalMapAiPlan({
    required double lat,
    required double lng,
    required String locationName,
    required int localHour,
    required int localMinute,
    required LocationPreferences prefs,
    required List<NearbyPlaceModel> places,
    required List<UserActivityModel> activities,
  }) {
    final mode = prefs.travelMode;
    final modeLabel = mode == 'walk' ? 'Walk' : mode == 'car' ? 'Car' : 'Auto';
    final filtered = places.where((p) => prefs.categories.contains(p.category)).toList();
    final tourists = filtered.where((p) => p.category == 'tourist').toList();
    final hotels = filtered.where((p) => p.category == 'hotel').toList();
    final shops = filtered.where((p) => p.category == 'shop').toList();
    final foods = filtered.where((p) => p.category == 'food').toList();

    final bestT = tourists.isNotEmpty ? tourists.first : null;
    final bestH = hotels.isNotEmpty ? hotels.first : null;
    final bestS = shops.isNotEmpty ? shops.first : null;
    final bestF = foods.isNotEmpty ? foods.first : null;

    var cursor = localHour * 60 + localMinute;
    final schedule = <Map<String, dynamic>>[];
    final suggested = <Map<String, dynamic>>[];

    void addStop(NearbyPlaceModel? p, int durMin, String kindLabel, String period) {
      if (p == null) return;
      final tMin = p.travelMinutesForMode(mode);
      if (tMin >= 2) {
        schedule.add({
          'id': 'LEG-${p.id}',
          'kind': 'transit',
          'title': '$modeLabel -> ${p.name}',
          'subtitle': '${p.distanceLabel} · ~$tMin min',
          'startTime': LocalDecisionEngine.formatClock(cursor),
          'endTime': LocalDecisionEngine.formatClock(cursor + tMin),
          'durationMin': tMin,
          'lat': p.lat,
          'lng': p.lng,
        });
        cursor += tMin;
      }
      schedule.add({
        'id': 'STOP-${p.id}',
        'kind': p.category,
        'placeId': p.id,
        'title': p.name,
        'subtitle': '$kindLabel · ${p.distanceLabel}',
        'startTime': LocalDecisionEngine.formatClock(cursor),
        'endTime': LocalDecisionEngine.formatClock(cursor + durMin),
        'durationMin': durMin,
        'lat': p.lat,
        'lng': p.lng,
      });
      suggested.add({
        'placeId': p.id,
        'title': p.name,
        'category': p.category,
        'durationMin': durMin,
        'preferredPeriod': period,
        'locationName': p.address.isEmpty ? locationName : p.address,
        'lat': p.lat,
        'lng': p.lng,
        'travelMinutes': tMin,
        'distanceLabel': p.distanceLabel,
      });
      cursor += durMin;
    }

    addStop(bestT, 55, 'Top Visiting Place', 'before_visit');
    for (final act in activities.where((a) => a.status != 'completed')) {
      schedule.add({
        'id': act.id,
        'kind': 'activity',
        'title': act.title,
        'subtitle': 'Assigned (${act.category})',
        'startTime': LocalDecisionEngine.formatClock(cursor),
        'endTime': LocalDecisionEngine.formatClock(cursor + act.durationMin),
        'durationMin': act.durationMin,
      });
      cursor += act.durationMin;
    }
    addStop(bestF, 35, 'Dining Stop', 'mid_break');
    addStop(bestS, 35, 'Nearby Shop / Bazaar', 'mid_break');
    addStop(bestH, 30, 'Nearby Hotel / Stay', 'after_visit');

    return {
      'ok': true,
      'aiPowered': false,
      'aiModel': 'on-device-geo-engine',
      'location': {'lat': lat, 'lng': lng, 'name': locationName},
      'headline': bestT != null
          ? 'Best Near You (${bestT.travelMinutesForMode(mode)}m $modeLabel): ${bestT.name}'
          : 'Live Map Around $locationName',
      'summary': filtered.isEmpty
          ? 'No places mapped inside ${prefs.radiusKm.round()} km yet. Expand radius or search another nearby area.'
          : [
              if (bestT != null) 'Visit ${bestT.name} (${bestT.distanceLabel}, ${bestT.travelMinutesForMode(mode)}m $modeLabel)',
              if (bestS != null) 'browse ${bestS.name} (${bestS.distanceLabel})',
              if (bestH != null) 'stay near ${bestH.name} (${bestH.distanceLabel})',
            ].join(', '),
      'bestTouristPlace': bestT?.toJson(),
      'bestHotel': bestH?.toJson(),
      'bestShop': bestS?.toJson(),
      'bestFood': bestF?.toJson(),
      'suggestedAssignments': suggested,
      'recommendedSchedule': schedule,
      'tips': [
        if (bestT != null) '${bestT.name}: ${bestT.walkMinutes}m walk · ${bestT.autoMinutes}m auto · ${bestT.carMinutes}m car',
        if (bestH != null) 'Stay option: ${bestH.name} (${bestH.distanceLabel})',
        if (bestS != null) 'Shopping option: ${bestS.name} (${bestS.distanceLabel})',
      ],
    };
  }
}
