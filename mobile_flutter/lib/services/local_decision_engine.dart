import 'dart:math' as math;
import '../models/models.dart';

/// Deterministic, sensor-backed real-life decision calculator for offline/instant mobile responsiveness.
class LocalDecisionEngine {
  static double? haversineKm(double? lat1, double? lng1, double? lat2, double? lng2) {
    if (lat1 == null || lng1 == null || lat2 == null || lng2 == null) return null;
    const r = 6371.0;
    final dLat = _toRad(lat2 - lat1);
    final dLng = _toRad(lng2 - lng1);
    final a = math.sin(dLat / 2) * math.sin(dLat / 2) +
        math.cos(_toRad(lat1)) * math.cos(_toRad(lat2)) * math.sin(dLng / 2) * math.sin(dLng / 2);
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a));
  }

  static double _toRad(double deg) => deg * math.pi / 180.0;

  static Map<String, dynamic> estimateTravel(double? distanceKm) {
    if (distanceKm == null) {
      return {'distanceKm': null, 'mode': 'on_site', 'label': 'Campus Walk', 'minutes': 3, 'distanceLabel': 'On campus'};
    }
    final distLabel = distanceKm < 1 ? '${(distanceKm * 1000).round()} m' : '${distanceKm.toStringAsFixed(1)} km';
    if (distanceKm <= 0.12) {
      return {'distanceKm': double.parse(distanceKm.toStringAsFixed(2)), 'mode': 'on_site', 'label': 'Walk', 'minutes': 2, 'distanceLabel': distLabel};
    }
    if (distanceKm <= 1.8) {
      return {
        'distanceKm': double.parse(distanceKm.toStringAsFixed(2)),
        'mode': 'walk',
        'label': 'Walk',
        'minutes': math.max(2, ((distanceKm / 4.8) * 60).round()),
        'distanceLabel': distLabel,
      };
    }
    if (distanceKm <= 35) {
      return {
        'distanceKm': double.parse(distanceKm.toStringAsFixed(2)),
        'mode': 'transit',
        'label': 'Auto / Transit',
        'minutes': math.max(6, ((distanceKm / 28) * 60).round() + 4),
        'distanceLabel': distLabel,
      };
    }
    return {
      'distanceKm': double.parse(distanceKm.toStringAsFixed(1)),
      'mode': 'highway',
      'label': 'Drive / Rail',
      'minutes': math.max(45, ((distanceKm / 55) * 60).round() + 15),
      'distanceLabel': distLabel,
    };
  }

  static String formatClock(int totalMinutes) {
    final m = ((totalMinutes % 1440) + 1440) % 1440;
    final hh = (m ~/ 60).toString().padLeft(2, '0');
    final mm = (m % 60).toString().padLeft(2, '0');
    return '$hh:$mm';
  }

  static Map<String, dynamic> analyzeTimeWindow(int hour, int minute) {
    final h = hour + minute / 60.0;
    if (h < 6 || h >= 20.5) {
      return {
        'phase': 'night_closed',
        'label': 'Sanctum After Hours (Opens 06:00)',
        'labelTa': 'நடை சாத்திய நேரம் (காலை 06:00-க்கு திறக்கும்)',
        'isOpen': false,
        'solarAdvisory': 'Interior chambers closed for night conservation; schedule dining, hotel check-in, or plan 06:30 entry.',
      };
    }
    if (h < 9.5) {
      return {
        'phase': 'early_morning',
        'label': 'Cool Morning Sunrise Window',
        'labelTa': 'காலை குளிர் & அமைதியான நேரம்',
        'isOpen': true,
        'solarAdvisory': 'Cool granite surfaces & lower heat; Inner Sanctum is clearest before 09:00 AM.',
      };
    }
    if (h < 11.5) {
      return {
        'phase': 'mid_morning',
        'label': 'Peak Morning Tourism Window',
        'labelTa': 'காலை சுற்றுலா உச்ச நேரம்',
        'isOpen': true,
        'solarAdvisory': 'Sanctum footfall climbs rapidly; shaded corridors and north ramp offer smoother flow.',
      };
    }
    if (h < 15.5) {
      return {
        'phase': 'midday_heat',
        'label': 'Midday Courtyard Heat Window',
        'labelTa': 'மதிய வெயில் நேரம் — நிழல் பகுதி சிறந்தது',
        'isOpen': true,
        'solarAdvisory': 'Direct granite glare outdoors — prioritize sheltered Stepwell/Fresco halls and midday lunch or rest.',
      };
    }
    if (h < 18.5) {
      return {
        'phase': 'golden_hour',
        'label': 'Golden Hour Breezy Window',
        'labelTa': 'மாலை இளவெயில் & தென்றல் நேரம்',
        'isOpen': true,
        'solarAdvisory': 'Lower heat & long western shadows — ideal for Nandi Courtyard, Gopuram photos, and Artisan walk.',
      };
    }
    return {
      'phase': 'evening_closing',
      'label': 'Evening Closing Window',
      'labelTa': 'மாலை நிறைவு நேரம்',
      'isOpen': true,
      'solarAdvisory': 'Closing gates approach after 20:00 — prioritize quick outer stops or evening dining/artisan bazaar.',
    };
  }

  static Map<String, dynamic> evaluate({
    required List<ZoneModel> zones,
    required List<MonumentModel> monuments,
    required List<UserActivityModel> activities,
    double? lat,
    double? lng,
    String locationLabel = 'Campus Proximity',
    required int localHour,
    required int localMinute,
    int availableMinutes = 120,
    String accessibilityNeeds = 'none',
  }) {
    final startClockMin = localHour * 60 + localMinute;
    final timeCtx = analyzeTimeWindow(localHour, localMinute);
    final phase = timeCtx['phase'] as String;
    final isOpen = timeCtx['isOpen'] == true;
    final activeActs = activities.where((a) => a.status != 'completed' && a.status != 'cancelled').toList();

    final ranked = zones.map((z) {
      final dKm = haversineKm(lat, lng, z.lat, z.lng);
      final tr = estimateTravel(dKm);
      double score = z.stressScore + (z.recoveryLocked ? 200.0 : 0.0);
      if (phase == 'midday_heat') {
        score += z.sheltered ? -14 : 18;
      } else if (phase == 'early_morning' && z.id == 'inner-sanctum' && z.stressScore < 85) {
        score -= 12;
      } else if (phase == 'golden_hour' && !z.sheltered) {
        score -= 8;
      } else if (phase == 'evening_closing' && (z.id == 'main-gopuram' || z.id == 'nandi-courtyard')) {
        score -= 10;
      }
      if ((accessibilityNeeds == 'wheelchair' || accessibilityNeeds == 'senior') &&
          ((z.exitGateName ?? '').toLowerCase().contains('north') || z.sheltered)) {
        score -= 10;
      }
      if (tr['distanceKm'] != null) {
        score += math.min(25.0, (tr['minutes'] as int) * 0.6);
      }
      return {'zone': z, 'score': score, 'travel': tr};
    }).toList()
      ..sort((a, b) => (a['score'] as double).compareTo(b['score'] as double));

    final bestEntry = ranked.firstWhere((r) => !(r['zone'] as ZoneModel).recoveryLocked, orElse: () => ranked.isNotEmpty ? ranked.first : {});
    final ZoneModel? bestZone = bestEntry['zone'] as ZoneModel?;
    final bestTravel = bestEntry['travel'] as Map<String, dynamic>? ?? estimateTravel(null);
    final secondEntry = ranked.where((r) => !(r['zone'] as ZoneModel).recoveryLocked && (r['zone'] as ZoneModel).id != bestZone?.id).toList();
    final ZoneModel? secondZone = secondEntry.isNotEmpty ? secondEntry.first['zone'] as ZoneModel : null;

    final monumentChoices = monuments.map((m) {
      final dKm = haversineKm(lat, lng, m.lat, m.lng);
      final tr = estimateTravel(dKm);
      return {
        'id': m.id,
        'name': m.name,
        'city': m.city,
        'lat': m.lat,
        'lng': m.lng,
        'entryFeeInr': m.entryFeeInr,
        ...tr,
      };
    }).toList()
      ..sort((a, b) => ((a['distanceKm'] as double?) ?? 9999).compareTo((b['distanceKm'] as double?) ?? 9999));

    final schedule = <Map<String, dynamic>>[];
    int cursor = startClockMin;
    final travelMins = (bestTravel['minutes'] as int?) ?? 0;

    if (lat != null && travelMins > 2 && bestZone != null) {
      schedule.add({
        'id': 'STEP-TRANSIT',
        'kind': 'transit',
        'title': 'Travel from $locationLabel -> ${bestZone.exitGateName ?? bestZone.name}',
        'subtitle': '${bestTravel['distanceLabel']} via ${bestTravel['label']}',
        'startTime': formatClock(cursor),
        'endTime': formatClock(cursor + travelMins),
        'durationMin': travelMins,
        'zoneId': bestZone.id,
      });
      cursor += travelMins;
    }

    final beforeActs = activeActs.where((a) => a.preferredPeriod == 'before_visit').toList();
    final midActs = activeActs.where((a) => a.preferredPeriod == 'mid_break' || a.preferredPeriod == 'flexible').toList();
    final afterActs = activeActs.where((a) => a.preferredPeriod == 'after_visit').toList();

    void pushAct(UserActivityModel a, String fallbackSub) {
      final dur = a.durationMin.clamp(10, 180);
      schedule.add({
        'id': a.id,
        'kind': 'activity',
        'category': a.category,
        'title': a.title,
        'subtitle': a.locationName ?? a.notes ?? fallbackSub,
        'startTime': formatClock(cursor),
        'endTime': formatClock(cursor + dur),
        'durationMin': dur,
        'zoneId': a.zoneId,
      });
      cursor += dur;
    }

    for (final a in beforeActs) {
      pushAct(a, 'Pre-visit assigned activity');
    }

    final totalActMins = activeActs.fold<int>(0, (s, a) => s + a.durationMin.clamp(10, 180));
    final remainingForHeritage = math.max(0, availableMinutes - travelMins - totalActMins);

    if (bestZone != null && isOpen && remainingForHeritage >= 10) {
      final firstSlot = math.min(
        35,
        math.max(15, secondZone != null && remainingForHeritage >= 45 ? (remainingForHeritage * 0.55).round() : remainingForHeritage),
      );
      schedule.add({
        'id': 'STEP-ZONE-${bestZone.id}',
        'kind': 'heritage_zone',
        'title': 'Visit ${bestZone.name} (${bestZone.stressScore}% stress)',
        'subtitle': 'Enter via ${bestZone.exitGateName ?? 'Main Gate'} · ${bestZone.sheltered ? 'Shaded relief' : 'Open air'}',
        'startTime': formatClock(cursor),
        'endTime': formatClock(cursor + firstSlot),
        'durationMin': firstSlot,
        'zoneId': bestZone.id,
      });
      cursor += firstSlot;

      for (final a in midActs) {
        pushAct(a, 'Assigned itinerary activity');
      }

      final leftForSecond = startClockMin + availableMinutes - cursor;
      if (secondZone != null && leftForSecond >= 15) {
        final secSlot = math.min(30, leftForSecond);
        schedule.add({
          'id': 'STEP-ZONE-${secondZone.id}',
          'kind': 'heritage_zone',
          'title': 'Continue to ${secondZone.name} (${secondZone.stressScore}% stress)',
          'subtitle': 'Low-crowd follow-up stop · ~${math.max(1, (secondZone.stressScore / 15).round())} min wait',
          'startTime': formatClock(cursor),
          'endTime': formatClock(cursor + secSlot),
          'durationMin': secSlot,
          'zoneId': secondZone.id,
        });
        cursor += secSlot;
      }
    } else {
      for (final a in midActs) {
        pushAct(a, 'Assigned off-peak activity');
      }
    }

    for (final a in afterActs) {
      pushAct(a, 'Post-visit assigned activity');
    }

    final advisories = <Map<String, dynamic>>[];
    if (bestZone != null) {
      final distBit = bestTravel['distanceKm'] != null
          ? '${bestTravel['distanceLabel']} (~$travelMins min ${bestTravel['label']}) from your chosen point. '
          : '';
      advisories.add({
        'id': 'VIS-BEST-ZONE',
        'priority': isOpen ? 'positive' : 'warning',
        'title': isOpen
            ? 'Best Spot Right Now (${formatClock(startClockMin)}): ${bestZone.name}'
            : 'Sanctum Closed (${formatClock(startClockMin)}) — Plan ${bestZone.name} at 06:00',
        'titleTa': 'தற்போதைய சிறந்த இடம்: ${bestZone.nameTa}',
        'detail': '$distBit${bestZone.occupancy}/${bestZone.capacity} visitors (${bestZone.stressScore}% stress). ${timeCtx['solarAdvisory']}',
        'targetZoneId': bestZone.id,
      });
    }

    return {
      'generatedAt': DateTime.now().toIso8601String(),
      'analysisContext': {
        'localTime': formatClock(startClockMin),
        'timePhase': phase,
        'timeLabel': timeCtx['label'],
        'timeLabelTa': timeCtx['labelTa'],
        'isOpen': isOpen,
        'availableMinutes': availableMinutes,
        'locationLabel': locationLabel,
        'phoneLocation': lat != null && lng != null ? {'lat': lat, 'lng': lng} : null,
        'travelMode': bestTravel['mode'],
        'travelLabel': bestTravel['label'],
        'travelMinutes': travelMins,
        'distanceKm': bestTravel['distanceKm'],
        'distanceLabel': bestTravel['distanceLabel'],
        'assignedActivitiesMinutes': totalActMins,
        'heritageExplorationMinutes': remainingForHeritage,
        'feasible': remainingForHeritage >= 15 || activeActs.isNotEmpty,
        'accessibilityApplied': accessibilityNeeds != 'none' ? accessibilityNeeds : null,
      },
      'bestZoneNow': bestZone != null
          ? {
              'id': bestZone.id,
              'name': bestZone.name,
              'nameTa': bestZone.nameTa,
              'stressScore': bestZone.stressScore,
              'estimatedWaitMinutes': math.max(0, (bestZone.stressScore / 15).round()),
              'distanceKm': bestTravel['distanceKm'],
              'travelMinutes': travelMins,
              'exitGate': {'name': bestZone.exitGateName ?? 'Main Gate'},
              'coords': {'lat': bestZone.lat, 'lng': bestZone.lng},
            }
          : null,
      'monumentChoices': monumentChoices,
      'recommendedSchedule': schedule,
      'advisories': advisories,
    };
  }
}
