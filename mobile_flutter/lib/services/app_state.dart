import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:web_socket_channel/web_socket_channel.dart';
import '../core/constants/api_constants.dart';
import '../models/models.dart';
import 'api_client.dart';
import 'direct_geo_fallback.dart';
import 'local_decision_engine.dart';
import 'localization_service.dart';
import 'offline_db.dart';
import 'offline_map_service.dart';
import 'offline_seed.dart';
import 'wifi_router_service.dart';

class AppState extends ChangeNotifier {
  final ApiClient api = ApiClient();

  bool initialized = false;
  bool loading = false;
  bool demoMode = false;
  bool wsConnected = false;
  bool backendOnline = false;
  String? errorMessage;

  UserAccount? currentUser;
  String language = 'en';
  bool languageChosen = false;
  bool hasCompletedOnboarding = false;
  bool hasSeenHomeGuide = false;
  List<SupportedLanguage> supportedLanguages = HpLocalization.languages;
  List<HeritageQrRecordModel> heritageQrRecords = [];
  List<String> bookmarkedQrIds = [];
  List<HeritageQrRecordModel> cachedQrRecords = [];
  String Function(String) get tr => (String key) => HpLocalization.t(language, key);

  List<MonumentModel> monuments = [];
  List<ZoneModel> zones = [];
  List<Map<String, dynamic>> photoSpots = [];
  List<Map<String, dynamic>> sosAlerts = [];
  List<Map<String, dynamic>> damageReports = [];
  List<Map<String, dynamic>> artisans = [];
  List<Map<String, dynamic>> verifiedFacts = [];
  List<Map<String, dynamic>> hardwareNodes = [];
  List<TicketModel> tickets = [];
  List<Map<String, dynamic>> passportStamps = [];
  List<String> savedMonumentIds = [];
  int pendingOfflineSosCount = 0;
  int pendingOfflineDamageCount = 0;
  int pendingOfflineQrCount = 0;
  int get totalPendingSyncCount => pendingOfflineSosCount + pendingOfflineDamageCount + pendingOfflineQrCount;

  double get effectiveLat => phoneLat ?? (monuments.isNotEmpty ? monuments.first.lat : 10.7828);
  double get effectiveLng => phoneLng ?? (monuments.isNotEmpty ? monuments.first.lng : 79.1318);

  void clearError() {
    if (errorMessage != null) {
      errorMessage = null;
      notifyListeners();
    }
  }

  Map<String, dynamic>? visitorDecisions;
  Map<String, dynamic>? adminDecisions;
  Map<String, dynamic>? securityPosture;
  String wifiRouterGatewayUrl = ApiConstants.defaultWifiRouterUrl;
  bool wifiRouterOnline = false;
  String wifiRouterStatus = 'Not tested';
  bool googleOAuthConfigured = false;
  String? googleClientId;
  bool googleWebRedirectConfigured = false;
  bool demoGooglePreviewEnabled = false;
  bool get adminStepUpVerified => api.hasAdminStepUp || demoMode;

  // Real-Life Phone Location, Google Map Discovery, Preferences & Assigned Activities
  double? phoneLat;
  double? phoneLng;
  double? gpsAccuracyMeters;
  String phoneLocationLabel = 'Detecting your GPS location...';
  String locationSource = 'unset';
  bool customClockOverride = false;
  int decisionHour = DateTime.now().hour;
  int decisionMinute = DateTime.now().minute;
  int availableMinutes = 180;
  List<UserActivityModel> activities = [];

  LocationPreferences locationPrefs = const LocationPreferences();
  bool preferencesConfiguredForLocation = false;
  bool nearbyLoading = false;
  String? nearbyError;
  List<NearbyPlaceModel> nearbyPlaces = [];
  String? selectedPlaceId;
  List<List<double>> activeRoutePoints = [];
  Map<String, dynamic>? activeRouteSummary;
  Map<String, dynamic>? aiMapPlan;
  bool aiMapLoading = false;

  // Offline Downloaded Map Regions & Tile Cache State
  List<Map<String, dynamic>> downloadedMapRegions = [];
  bool offlineMapPreview = false;
  bool mapDownloading = false;
  int mapDownloadDone = 0;
  int mapDownloadTotal = 0;
  int offlineTileVersion = 0;
  double get mapDownloadProgress =>
      mapDownloadTotal > 0 ? (mapDownloadDone / mapDownloadTotal).clamp(0.0, 1.0) : 0.0;

  WebSocketChannel? _wsChannel;
  StreamSubscription? _wsSub;
  Timer? _wsPingTimer;
  Timer? _wsReconnectTimer;
  Timer? _livePollTimer;

  /// Fast non-blocking startup: loads local storage and bundled/cached offline assets
  /// immediately (< 150ms) so the app opens right away while syncing live cloud state in background.
  Future<void> bootstrap() async {
    await api.init();
    api.onSessionExpired = () {
      if (demoMode) return;
      currentUser = null;
      _disconnectWs();
      errorMessage = 'Your sign-in session ended. Please sign in again.';
      notifyListeners();
    };

    savedMonumentIds = await OfflineDatabase.getSavedMonumentIds();
    bookmarkedQrIds = await OfflineDatabase.getBookmarkedQrIds();
    hasCompletedOnboarding = (await OfflineDatabase.getPref('onboarding_done')) == '1';
    hasSeenHomeGuide = (await OfflineDatabase.getPref('home_guide_seen')) == '1';
    languageChosen = await api.hasChosenLanguage();
    final savedLang = await api.getSavedLanguage();
    if (savedLang != null && savedLang.isNotEmpty) {
      language = HpLocalization.meta(savedLang).code;
    } else {
      final sysCode = WidgetsBinding.instance.platformDispatcher.locale.languageCode;
      language = HpLocalization.meta(sysCode).code;
    }
    await _refreshPendingCounts();
    await _seedBuiltInOfflineData();
    wifiRouterGatewayUrl = await WifiRouterService.loadSavedRouterUrl();

    if (api.hasSession) {
      final cachedUserRaw = await OfflineDatabase.getPref('cached_user_json');
      if (cachedUserRaw != null && cachedUserRaw.isNotEmpty) {
        try {
          currentUser = UserAccount.fromJson(jsonDecode(cachedUserRaw) as Map<String, dynamic>);
        } catch (_) {}
      }
    }

    // Load local offline snapshot right away so UI renders without waiting on network
    await _loadOfflineFallback();
    initialized = true;
    notifyListeners();

    unawaited(_backgroundStartupSync(savedLang: savedLang));
  }

  Future<void> _backgroundStartupSync({String? savedLang}) async {
    unawaited(detectRealPhoneLocation(askPermission: false));
    if (api.hasSession) {
      try {
        final meRes = await api.me();
        currentUser = UserAccount.fromJson(meRes['user'] as Map<String, dynamic>);
        await OfflineDatabase.setPref('cached_user_json', jsonEncode(meRes['user']));
        if (savedLang == null || savedLang.isEmpty) {
          language = currentUser?.preferredLanguage ?? language;
        }
        backendOnline = true;
        await refreshLiveAll();
        _connectWs();
      } catch (_) {
        backendOnline = false;
      }
    } else {
      await _probeBackendAndOfflinePack();
    }
  }

  Future<void> markOnboardingComplete() async {
    hasCompletedOnboarding = true;
    await OfflineDatabase.setPref('onboarding_done', '1');
    notifyListeners();
  }

  Future<void> markHomeGuideSeen() async {
    hasSeenHomeGuide = true;
    await OfflineDatabase.setPref('home_guide_seen', '1');
    notifyListeners();
  }

  Future<void> _refreshPendingCounts() async {
    pendingOfflineSosCount = (await OfflineDatabase.pendingSosQueue()).length;
    pendingOfflineDamageCount = (await OfflineDatabase.pendingDamageQueue()).length;
    pendingOfflineQrCount = (await OfflineDatabase.pendingQrQueue()).length;
  }

  Future<void> _seedBuiltInOfflineData() async {
    for (final rec in OfflineSeed.rawHeritageQrRecords()) {
      final existing = await OfflineDatabase.findCachedHeritageQr(rec['qrCode'].toString());
      if (existing == null) {
        await OfflineDatabase.cacheHeritageQrRecord(rec);
      }
    }
    final cachedRows = await OfflineDatabase.listCachedHeritageQr();
    cachedQrRecords = cachedRows.map(HeritageQrRecordModel.fromJson).toList();
    if (heritageQrRecords.isEmpty) {
      heritageQrRecords = cachedQrRecords.isNotEmpty
          ? cachedQrRecords
          : OfflineSeed.rawHeritageQrRecords().map(HeritageQrRecordModel.fromJson).toList();
    }
  }

  Future<void> _probeBackendAndOfflinePack() async {
    try {
      await api.health();
      backendOnline = true;
      await refreshPublicCatalog();
    } catch (_) {
      backendOnline = false;
      await _loadOfflineFallback();
    }
  }

  Future<void> _loadOfflineFallback() async {
    backendOnline = false;
    final pack = await OfflineDatabase.loadOfflinePack();
    final sourcePack = pack ?? OfflineSeed.offlinePackMap();
    _applyRawMonuments((sourcePack['monuments'] as List?) ?? OfflineSeed.rawMonuments());
    _applyRawZones((sourcePack['zones'] as List?) ?? OfflineSeed.rawZones());
    artisans = List<Map<String, dynamic>>.from(sourcePack['artisans'] ?? OfflineSeed.rawArtisans());
    photoSpots = List<Map<String, dynamic>>.from(sourcePack['photoSpots'] ?? OfflineSeed.rawPhotoSpots());
    verifiedFacts = List<Map<String, dynamic>>.from(sourcePack['verifiedFacts'] ?? OfflineSeed.rawFacts());

    await _seedBuiltInOfflineData();
    await _loadLocalActivitiesIfEmpty();

    // Merge offline tickets & pending damage reports so user sees them immediately offline
    final offTickets = await OfflineDatabase.loadOfflineTickets();
    if (offTickets.isNotEmpty) {
      final existingIds = tickets.map((t) => t.id).toSet();
      for (final raw in offTickets) {
        final t = TicketModel.fromJson(raw);
        if (!existingIds.contains(t.id)) tickets.insert(0, t);
      }
    }
    final offDamage = await OfflineDatabase.pendingDamageQueue();
    if (offDamage.isNotEmpty) {
      final seenIds = damageReports.map((d) => d['id']?.toString()).toSet();
      for (final item in offDamage) {
        final id = item['id'].toString();
        if (!seenIds.contains(id)) {
          final p = Map<String, dynamic>.from(item['payload'] as Map);
          damageReports.insert(0, {
            'id': id,
            ...p,
            'status': 'saved_offline',
            'reportCount': 1,
          });
        }
      }
    }

    downloadedMapRegions = await OfflineDatabase.listOfflineMapRegions();

    if (nearbyPlaces.isEmpty) {
      final savedRegion = findSavedRegionNear(effectiveLat, effectiveLng);
      if (savedRegion != null) {
        _restorePlacesFromSavedRegion(savedRegion);
      } else {
        nearbyPlaces = OfflineSeed.offlineNearbyAround(effectiveLat, effectiveLng, locationPrefs.radiusKm);
      }
    }
    visitorDecisions = _buildDemoVisitorDecisions();
    if (currentUser?.isAuthority == true) {
      adminDecisions = _buildDemoAdminDecisions();
    }
    await _refreshPendingCounts();
    notifyListeners();
  }

  void _applyRawMonuments(List raw) {
    monuments = raw.map((e) => MonumentModel.fromJson(Map<String, dynamic>.from(e as Map))).toList();
  }

  void _applyRawZones(List raw) {
    zones = raw.map((e) => ZoneModel.fromJson(Map<String, dynamic>.from(e as Map))).toList();
  }

  void applyStateSnapshot(Map<String, dynamic> state) {
    if (state['zones'] is List) _applyRawZones(state['zones'] as List);
    if (state['photoSpots'] is List) {
      photoSpots = (state['photoSpots'] as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
    }
    if (state['sosAlerts'] is List) {
      sosAlerts = (state['sosAlerts'] as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
    }
    if (state['damageReports'] is List) {
      damageReports = (state['damageReports'] as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
    }
    if (state['artisans'] is List) {
      artisans = (state['artisans'] as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
    }
    if (state['verifiedFacts'] is List) {
      verifiedFacts = (state['verifiedFacts'] as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
    }
    if (state['nodes'] is List) {
      hardwareNodes = (state['nodes'] as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
    }
    notifyListeners();
  }

  Future<void> refreshPublicCatalog() async {
    try {
      final results = await Future.wait([
        api.getMonuments(),
        api.getState(),
        api.authProviders().catchError((_) => <String, dynamic>{}),
        refreshHeritageQrCatalog().catchError((_) {}),
      ]);
      final monRes = results[0] as Map<String, dynamic>;
      final stateRes = results[1] as Map<String, dynamic>;
      final prov = results[2] as Map<String, dynamic>;

      _applyRawMonuments((monRes['monuments'] as List?) ?? []);
      applyStateSnapshot(stateRes);
      if (prov.isNotEmpty) {
        googleOAuthConfigured = prov['googleOAuthConfigured'] == true;
        googleClientId = prov['googleClientId']?.toString();
        googleWebRedirectConfigured = prov['googleWebRedirectConfigured'] == true;
        demoGooglePreviewEnabled = false;
      }
      await _loadLocalActivitiesIfEmpty();
      unawaited(refreshVisitorDecisions());
      backendOnline = true;
      notifyListeners();
    } catch (_) {
      backendOnline = false;
    }
  }

  Future<void> refreshLiveAll() async {
    await refreshPublicCatalog();
    if (!backendOnline) {
      await _loadOfflineFallback();
      return;
    }
    if (currentUser != null && backendOnline && !demoMode) {
      try {
        final tktRes = await api.request('GET', '/api/tickets', auth: true);
        tickets = ((tktRes['tickets'] as List?) ?? [])
            .map((e) => TicketModel.fromJson(Map<String, dynamic>.from(e as Map)))
            .toList();
        final offTickets = await OfflineDatabase.loadOfflineTickets();
        final seenTkt = tickets.map((t) => t.id).toSet();
        for (final raw in offTickets) {
          final t = TicketModel.fromJson(raw);
          if (!seenTkt.contains(t.id)) tickets.add(t);
        }
        final passRes = await api.request('GET', '/api/passport', auth: true);
        passportStamps = ((passRes['stamps'] as List?) ?? [])
            .map((e) => Map<String, dynamic>.from(e as Map))
            .toList();
        try {
          final actRes = await api.getActivities(all: currentUser?.isAuthority == true);
          activities = ((actRes['activities'] as List?) ?? [])
              .map((e) => UserActivityModel.fromJson(Map<String, dynamic>.from(e as Map)))
              .toList();
          await refreshVisitorDecisions();
        } catch (_) {}
        if (currentUser?.isAuthority == true) {
          adminDecisions = await api.getAdminDecisions();
          if (currentUser?.role == 'admin') {
            try {
              final posRes = await api.getSecurityPosture();
              securityPosture = Map<String, dynamic>.from(posRes['posture'] ?? {});
            } catch (_) {}
          }
        }
      } catch (_) {}
      await syncAllOfflineQueues();
    } else if (demoMode) {
      await _loadOfflineFallback();
      visitorDecisions = _buildDemoVisitorDecisions();
      if (currentUser?.isAuthority == true) {
        adminDecisions = _buildDemoAdminDecisions();
      }
    }
    // Persist fresh pack for future offline use
    if (monuments.isNotEmpty && zones.isNotEmpty) {
      unawaited(OfflineDatabase.saveOfflinePack('brihad-heritage-01', 'v4', {
        'monuments': monuments.map((m) => {'id': m.id, 'name': m.name, 'nameTa': m.nameTa, 'city': m.city, 'region': m.region, 'descriptionEn': m.descriptionEn, 'descriptionTa': m.descriptionTa, 'historyEn': m.historyEn, 'historyTa': m.historyTa, 'architectureEn': m.architectureEn, 'architectureTa': m.architectureTa, 'accessibilityEn': m.accessibilityEn, 'weather': m.weather, 'recommendedTimes': m.recommendedTimes, 'festivals': m.festivals, 'entryFeeInr': m.entryFeeInr, 'lat': m.lat, 'lng': m.lng, 'imageKey': m.imageKey, 'emergencyPhone': m.emergencyPhone}).toList(),
        'zones': zones.map((z) => {'id': z.id, 'monumentId': z.monumentId, 'name': z.name, 'nameTa': z.nameTa, 'nodeId': z.nodeId, 'capacity': z.capacity, 'occupancy': z.occupancy, 'temperatureC': z.temperatureC, 'humidityPct': z.humidityPct, 'co2Ppm': z.co2Ppm, 'noiseDb': z.noiseDb, 'vibrationG': z.vibrationG, 'stressScore': z.stressScore, 'recoveryLocked': z.recoveryLocked, 'bleMinor': z.bleMinor, 'sheltered': z.sheltered, 'coordX': z.coordX, 'coordY': z.coordY, 'lat': z.lat, 'lng': z.lng, 'exitGateName': z.exitGateName, 'ancientScience': z.ancientScience}).toList(),
        'artisans': artisans,
        'photoSpots': photoSpots,
        'verifiedFacts': verifiedFacts,
      }));
    }
    notifyListeners();
  }

  int get effectiveHour => customClockOverride ? decisionHour : DateTime.now().hour;
  int get effectiveMinute => customClockOverride ? decisionMinute : DateTime.now().minute;

  Future<void> _loadLocalActivitiesIfEmpty() async {
    if (activities.isNotEmpty) return;
    try {
      final rows = await OfflineDatabase.loadLocalActivities();
      if (rows.isNotEmpty) {
        activities = rows.map(UserActivityModel.fromJson).toList();
      }
    } catch (_) {}
  }

  Map<String, dynamic> _buildDemoVisitorDecisions() {
    return LocalDecisionEngine.evaluate(
      zones: zones,
      monuments: monuments,
      activities: activities,
      lat: phoneLat,
      lng: phoneLng,
      locationLabel: phoneLocationLabel,
      localHour: effectiveHour,
      localMinute: effectiveMinute,
      availableMinutes: availableMinutes,
      accessibilityNeeds: currentUser?.accessibilityNeeds ?? 'none',
    );
  }

  Future<void> refreshVisitorDecisions() async {
    visitorDecisions = _buildDemoVisitorDecisions();
    notifyListeners();
    if (!demoMode && backendOnline) {
      try {
        visitorDecisions = await api.getVisitorDecisions(
          lat: phoneLat,
          lng: phoneLng,
          localHour: effectiveHour,
          localMinute: effectiveMinute,
          availableMinutes: availableMinutes,
          locationLabel: phoneLocationLabel,
          activities: activities.map((a) => a.toJson()).toList(),
        );
        notifyListeners();
      } catch (_) {}
    }
  }

  NearbyPlaceModel? get selectedPlace {
    if (selectedPlaceId == null || nearbyPlaces.isEmpty) return null;
    for (final p in nearbyPlaces) {
      if (p.id == selectedPlaceId) return p;
    }
    return nearbyPlaces.first;
  }

  Future<({bool ok, String message})> detectRealPhoneLocation({bool askPermission = true}) async {
    try {
      final enabled = await Geolocator.isLocationServiceEnabled();
      if (!enabled) {
        if (phoneLat == null) {
          phoneLocationLabel = 'Offline Heritage Hub (GPS Off)';
          await discoverRealNearbyPlacesForLocation(runAi: true);
        }
        notifyListeners();
        return (ok: false, message: 'Phone GPS is off. Showing saved offline places — turn on GPS or search a city.');
      }
      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied && askPermission) {
        perm = await Geolocator.requestPermission();
      }
      if (perm == LocationPermission.denied || perm == LocationPermission.deniedForever) {
        if (phoneLat == null) {
          phoneLocationLabel = 'Saved Offline Hub (Allow GPS for live)';
          await discoverRealNearbyPlacesForLocation(runAi: true);
        }
        notifyListeners();
        return (ok: false, message: 'Allow Location anytime for live GPS, or browse saved offline places.');
      }

      Position? pos;
      if (!askPermission) {
        pos = await Geolocator.getLastKnownPosition();
      }
      pos ??= await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 9)),
      );

      final prevLat = phoneLat;
      final prevLng = phoneLng;
      phoneLat = pos.latitude;
      phoneLng = pos.longitude;
      gpsAccuracyMeters = pos.accuracy;
      locationSource = 'gps_live';
      phoneLocationLabel = 'GPS (${pos.latitude.toStringAsFixed(4)}, ${pos.longitude.toStringAsFixed(4)})';
      activeRoutePoints = [];
      activeRouteSummary = null;
      notifyListeners();

      final movedFar = prevLat == null ||
          prevLng == null ||
          (LocalDecisionEngine.haversineKm(prevLat, prevLng, pos.latitude, pos.longitude) ?? 99) > 1.0;
      if (movedFar) preferencesConfiguredForLocation = false;

      unawaited(_resolveAreaAndDiscoverNearby(pos.latitude, pos.longitude));
      return (ok: true, message: 'Live GPS locked (${pos.accuracy.round()}m accuracy)');
    } catch (e) {
      if (phoneLat == null) phoneLocationLabel = 'Search Location or Enable GPS';
      notifyListeners();
      return (ok: false, message: 'Could not read GPS ($e). Search any city/area or tap on the Google Map.');
    }
  }

  Future<void> _resolveAreaAndDiscoverNearby(double lat, double lng) async {
    try {
      String? areaLabel;
      try {
        final rev = await api.reverseGeocode(lat, lng);
        if (rev['displayName'] != null && rev['displayName'].toString().trim().isNotEmpty) {
          areaLabel = rev['displayName'].toString().trim();
        }
      } catch (_) {
        areaLabel = await DirectGeoFallback.reverseLabel(lat, lng);
      }
      if (areaLabel != null && phoneLat == lat && phoneLng == lng) {
        phoneLocationLabel = areaLabel;
        notifyListeners();
      }
    } catch (_) {}
    await Future.wait([
      discoverRealNearbyPlacesForLocation(runAi: true),
      refreshVisitorDecisions(),
    ]);
  }

  Future<void> setChosenPhoneLocation(double lat, double lng, String label, {String source = 'map_pin'}) async {
    phoneLat = lat;
    phoneLng = lng;
    gpsAccuracyMeters = null;
    phoneLocationLabel = label;
    locationSource = source;
    preferencesConfiguredForLocation = false;
    activeRoutePoints = [];
    activeRouteSummary = null;
    selectedPlaceId = null;
    notifyListeners();
    await _resolveAreaAndDiscoverNearby(lat, lng);
  }

  Future<List<NearbyPlaceModel>> searchRealLocations(String query) async {
    final q = query.trim();
    if (q.length < 2) return [];
    final qLower = q.toLowerCase();
    final savedHits = downloadedMapRegions
        .where((r) => (r['name']?.toString().toLowerCase() ?? '').contains(qLower))
        .map((r) => NearbyPlaceModel(
              id: 'offline_reg_${r['regionId']}',
              name: r['name']?.toString() ?? 'Saved Offline Map',
              category: 'tourist',
              subcategory: 'Downloaded Offline Map',
              lat: (r['centerLat'] as num).toDouble(),
              lng: (r['centerLng'] as num).toDouble(),
              address: '${r['tileCount']} tiles saved for offline view',
              source: 'offline_region',
            ))
        .toList();
    try {
      final res = await api.searchPlaceText(q, lat: phoneLat, lng: phoneLng);
      final raw = (res['results'] as List?) ?? [];
      final remote = raw.map((e) => NearbyPlaceModel.fromJson(Map<String, dynamic>.from(e as Map))).toList();
      if (remote.isNotEmpty) return [...savedHits, ...remote];
      return [...savedHits, ...await DirectGeoFallback.searchText(q, nearLat: phoneLat, nearLng: phoneLng)];
    } catch (_) {
      final direct = await DirectGeoFallback.searchText(q, nearLat: phoneLat, nearLng: phoneLng);
      if (direct.isNotEmpty || savedHits.isNotEmpty) return [...savedHits, ...direct];
      return monuments
          .where((m) => m.name.toLowerCase().contains(qLower) || m.city.toLowerCase().contains(qLower))
          .map((m) => NearbyPlaceModel(
                id: 'mon_${m.id}',
                name: m.name,
                category: 'tourist',
                subcategory: 'Offline Monument Pack',
                lat: m.lat,
                lng: m.lng,
                address: '${m.city}, ${m.region}',
                source: 'offline_monument',
              ))
          .toList();
    }
  }

  Map<String, dynamic>? findSavedRegionNear(double lat, double lng, {double? maxDistanceKm}) {
    Map<String, dynamic>? best;
    var bestDist = double.infinity;
    for (final reg in downloadedMapRegions) {
      final rLat = (reg['centerLat'] as num).toDouble();
      final rLng = (reg['centerLng'] as num).toDouble();
      final rKm = maxDistanceKm ?? (((reg['radiusKm'] as num?)?.toDouble() ?? 5.0) + 1.5);
      final d = LocalDecisionEngine.haversineKm(lat, lng, rLat, rLng) ?? 9999;
      if (d <= rKm && d < bestDist) {
        bestDist = d;
        best = reg;
      }
    }
    return best;
  }

  bool get isCurrentLocationDownloaded => findSavedRegionNear(effectiveLat, effectiveLng, maxDistanceKm: 2.2) != null;

  void setOfflineMapPreview(bool enabled) {
    offlineMapPreview = enabled;
    notifyListeners();
  }

  void _restorePlacesFromSavedRegion(Map<String, dynamic> reg) {
    final rawList = (reg['nearbyPlaces'] as List?) ?? [];
    final parsed = rawList.map((e) => NearbyPlaceModel.fromJson(Map<String, dynamic>.from(e as Map))).toList();
    if (parsed.isNotEmpty) {
      nearbyPlaces = parsed;
    }
    if (reg['aiPlan'] is Map<String, dynamic>) {
      aiMapPlan = Map<String, dynamic>.from(reg['aiPlan'] as Map);
    }
  }

  Future<({bool ok, int tilesSaved, int bytesSaved, String message})> downloadOfflineMapForCurrentLocation() async {
    if (mapDownloading) {
      return (ok: false, tilesSaved: 0, bytesSaved: 0, message: 'Map download is already in progress.');
    }
    final targetLat = effectiveLat;
    final targetLng = effectiveLng;
    var label = phoneLocationLabel.trim();
    if (label.isEmpty || label.startsWith('Detecting') || label.startsWith('Saved Offline')) {
      label = 'Area (${targetLat.toStringAsFixed(3)}, ${targetLng.toStringAsFixed(3)})';
    }

    mapDownloading = true;
    mapDownloadDone = 0;
    mapDownloadTotal = 0;
    notifyListeners();

    try {
      if (nearbyPlaces.isEmpty && backendOnline && !demoMode) {
        await discoverRealNearbyPlacesForLocation(runAi: false);
      }
      final regionId = 'reg_${targetLat.toStringAsFixed(2)}_${targetLng.toStringAsFixed(2)}';
      final res = await OfflineMapService.downloadRegionTiles(
        regionId: regionId,
        centerLat: targetLat,
        centerLng: targetLng,
        radiusKm: locationPrefs.radiusKm,
        onProgress: (done, total) {
          mapDownloadDone = done;
          mapDownloadTotal = total;
          notifyListeners();
        },
      );

      final availableTiles = res.savedTiles + res.skippedCached;
      if (availableTiles <= 0) {
        return (
          ok: false,
          tilesSaved: 0,
          bytesSaved: 0,
          message: 'No map tiles could be downloaded right now. Connect to the internet once to save "$label" offline.',
        );
      }

      await OfflineDatabase.saveOfflineMapRegion(
        regionId: regionId,
        name: label,
        centerLat: targetLat,
        centerLng: targetLng,
        radiusKm: locationPrefs.radiusKm,
        zoomMin: 12,
        zoomMax: 16,
        tileCount: availableTiles,
        byteSize: res.bytesAdded,
        nearbyPlaces: nearbyPlaces.map((p) => p.toJson()).toList(),
        aiPlan: aiMapPlan,
      );
      offlineTileVersion++;
      downloadedMapRegions = await OfflineDatabase.listOfflineMapRegions();
      final mb = (res.bytesAdded / (1024 * 1024)).toStringAsFixed(1);
      return (
        ok: true,
        tilesSaved: availableTiles,
        bytesSaved: res.bytesAdded,
        message: 'Saved "$label" ($availableTiles tiles · $mb MB) for offline viewing!',
      );
    } finally {
      mapDownloading = false;
      notifyListeners();
    }
  }

  Future<void> activateOfflineMapRegion(Map<String, dynamic> reg, {bool openOfflineView = true}) async {
    phoneLat = (reg['centerLat'] as num).toDouble();
    phoneLng = (reg['centerLng'] as num).toDouble();
    gpsAccuracyMeters = null;
    phoneLocationLabel = reg['name']?.toString() ?? 'Saved Offline Area';
    locationSource = 'offline_region';
    activeRoutePoints = [];
    activeRouteSummary = null;
    selectedPlaceId = null;
    if (openOfflineView) offlineMapPreview = true;
    _restorePlacesFromSavedRegion(reg);
    notifyListeners();
  }

  Future<void> deleteOfflineMapRegion(String regionId) async {
    await OfflineDatabase.deleteOfflineMapRegion(regionId);
    offlineTileVersion++;
    downloadedMapRegions = await OfflineDatabase.listOfflineMapRegions();
    notifyListeners();
  }

  Future<bool> searchAndSetLocation(String query) async {
    final hits = await searchRealLocations(query);
    if (hits.isEmpty) return false;
    final top = hits.first;
    final label = top.address.isNotEmpty ? '${top.name}, ${top.address}' : top.name;
    await setChosenPhoneLocation(top.lat, top.lng, label, source: 'search');
    return true;
  }

  Future<void> discoverRealNearbyPlacesForLocation({bool runAi = true}) async {
    final targetLat = effectiveLat;
    final targetLng = effectiveLng;
    nearbyLoading = true;
    nearbyError = null;
    notifyListeners();
    try {
      if (backendOnline && !demoMode) {
        final res = await api.discoverNearbyPlaces(
          lat: targetLat,
          lng: targetLng,
          radiusKm: locationPrefs.radiusKm,
          localHour: effectiveHour,
        );
        final areaName = res['areaInfo']?['displayName']?.toString();
        if (areaName != null && areaName.isNotEmpty && phoneLocationLabel.startsWith('GPS (')) {
          phoneLocationLabel = areaName;
        }
        final list = ((res['places'] as List?) ?? [])
            .map((e) => NearbyPlaceModel.fromJson(Map<String, dynamic>.from(e as Map)))
            .toList();
        if (list.isNotEmpty) {
          nearbyPlaces = list;
        } else {
          nearbyPlaces = OfflineSeed.offlineNearbyAround(targetLat, targetLng, locationPrefs.radiusKm);
        }
      } else {
        throw Exception('offline');
      }
    } catch (_) {
      final savedMatch = findSavedRegionNear(targetLat, targetLng, maxDistanceKm: locationPrefs.radiusKm + 2.0);
      if (savedMatch != null) {
        _restorePlacesFromSavedRegion(savedMatch);
      } else {
        try {
          final fallbackList = await DirectGeoFallback.discoverWikipediaNearby(targetLat, targetLng, locationPrefs.radiusKm);
          nearbyPlaces = fallbackList.isNotEmpty
              ? fallbackList
              : OfflineSeed.offlineNearbyAround(targetLat, targetLng, locationPrefs.radiusKm);
        } catch (_) {
          nearbyPlaces = OfflineSeed.offlineNearbyAround(targetLat, targetLng, locationPrefs.radiusKm);
        }
      }
    } finally {
      nearbyLoading = false;
      notifyListeners();
    }

    if (runAi) {
      await runAiOnMap();
    }
  }

  Future<void> selectNearbyPlace(NearbyPlaceModel place) async {
    selectedPlaceId = place.id;
    activeRoutePoints = phoneLat != null && phoneLng != null
        ? [
            [phoneLat!, phoneLng!],
            [place.lat, place.lng],
          ]
        : [];
    activeRouteSummary = {
      'placeName': place.name,
      'distanceLabel': place.distanceLabel,
      'durationMinutes': place.travelMinutesForMode(locationPrefs.travelMode),
      'walkMinutes': place.walkMinutes,
      'autoMinutes': place.autoMinutes,
      'carMinutes': place.carMinutes,
    };
    notifyListeners();

    if (phoneLat != null && phoneLng != null) {
      try {
        final route = await api.getRoadRoute(
          fromLat: phoneLat!,
          fromLng: phoneLng!,
          toLat: place.lat,
          toLng: place.lng,
          mode: locationPrefs.travelMode,
          localHour: effectiveHour,
        );
        final coords = ((route['coordinates'] as List?) ?? [])
            .whereType<List>()
            .map((pair) => [(pair[0] as num).toDouble(), (pair[1] as num).toDouble()])
            .toList();
        if (coords.length >= 2 && selectedPlaceId == place.id) {
          activeRoutePoints = coords;
          activeRouteSummary = {
            'placeName': place.name,
            'distanceLabel': route['distanceLabel'] ?? place.distanceLabel,
            'durationMinutes': route['durationMinutes'] ?? place.travelMinutesForMode(locationPrefs.travelMode),
            'walkMinutes': route['walkMinutes'] ?? place.walkMinutes,
            'autoMinutes': route['autoMinutes'] ?? place.autoMinutes,
            'carMinutes': route['carMinutes'] ?? place.carMinutes,
            'source': route['source'] ?? 'osrm-road',
          };
          notifyListeners();
        }
      } catch (_) {}
    }
  }

  Future<void> updateLocationPreferences(LocationPreferences prefs, {bool rediscoverIfRadiusIncreased = true}) async {
    final prevRadius = locationPrefs.radiusKm;
    locationPrefs = prefs;
    availableMinutes = prefs.availableMinutes;
    preferencesConfiguredForLocation = true;
    notifyListeners();
    if ((rediscoverIfRadiusIncreased && prefs.radiusKm > prevRadius) || nearbyPlaces.isEmpty) {
      await discoverRealNearbyPlacesForLocation(runAi: true);
    } else {
      await runAiOnMap();
    }
  }

  Future<void> runAiOnMap({String? userQuestion}) async {
    final targetLat = effectiveLat;
    final targetLng = effectiveLng;
    aiMapLoading = true;
    notifyListeners();
    try {
      if (backendOnline && !demoMode) {
        final res = await api.runAiMapDecision(
          lat: targetLat,
          lng: targetLng,
          locationName: phoneLocationLabel,
          localHour: effectiveHour,
          localMinute: effectiveMinute,
          preferences: locationPrefs.toJson(),
          places: nearbyPlaces.map((p) => p.toJson()).toList(),
          activities: activities.map((a) => a.toJson()).toList(),
          userQuestion: userQuestion,
        );
        aiMapPlan = res;
      } else {
        throw Exception('offline');
      }
    } catch (_) {
      aiMapPlan = DirectGeoFallback.buildLocalMapAiPlan(
        lat: targetLat,
        lng: targetLng,
        locationName: phoneLocationLabel,
        localHour: effectiveHour,
        localMinute: effectiveMinute,
        prefs: locationPrefs,
        places: nearbyPlaces,
        activities: activities,
      );
    } finally {
      aiMapLoading = false;
      notifyListeners();
    }
  }

  Future<void> assignPlaceToSchedule(
    NearbyPlaceModel place, {
    String? preferredPeriod,
    int? durationMin,
  }) async {
    final period = preferredPeriod ??
        (place.category == 'tourist'
            ? 'before_visit'
            : place.category == 'hotel'
                ? 'after_visit'
                : 'mid_break');
    final dur = durationMin ??
        (place.category == 'tourist'
            ? 55
            : place.category == 'hotel'
                ? 30
                : 35);
    await addActivity(
      title: place.name,
      category: place.category,
      durationMin: dur,
      preferredPeriod: period,
      locationName: place.address.isNotEmpty ? place.address : '${place.subcategory} · ${place.distanceLabel}',
      customLat: place.lat,
      customLng: place.lng,
      notes: 'Travel ${place.travelMinutesForMode(locationPrefs.travelMode)}m (${locationPrefs.travelMode}) · ${place.distanceLabel}',
    );
    await runAiOnMap();
  }

  Future<int> autoAssignSuggestedPlan() async {
    final items = List<Map<String, dynamic>>.from(aiMapPlan?['suggestedAssignments'] ?? []);
    if (items.isEmpty) return 0;
    var added = 0;
    for (final s in items) {
      final title = s['title']?.toString() ?? '';
      if (title.isEmpty || activities.any((a) => a.title.toLowerCase() == title.toLowerCase())) continue;
      await addActivity(
        title: title,
        category: s['category']?.toString() ?? 'tourist',
        durationMin: (s['durationMin'] as num?)?.toInt() ?? 40,
        preferredPeriod: s['preferredPeriod']?.toString() ?? 'mid_break',
        locationName: s['locationName']?.toString() ?? phoneLocationLabel,
        customLat: (s['lat'] as num?)?.toDouble(),
        customLng: (s['lng'] as num?)?.toDouble(),
        notes: 'AI Plan · ${s['distanceLabel'] ?? ''} (${s['travelMinutes'] ?? 5}m)',
      );
      added++;
    }
    await runAiOnMap();
    return added;
  }

  Future<void> setDecisionTimeAndWindow({int? hour, int? minute, int? windowMinutes, bool useCurrentClock = false}) async {
    if (useCurrentClock) {
      customClockOverride = false;
      decisionHour = DateTime.now().hour;
      decisionMinute = DateTime.now().minute;
    } else if (hour != null && minute != null) {
      customClockOverride = true;
      decisionHour = hour.clamp(0, 23);
      decisionMinute = minute.clamp(0, 59);
    }
    if (windowMinutes != null) {
      availableMinutes = windowMinutes.clamp(20, 720);
      locationPrefs = locationPrefs.copyWith(availableMinutes: availableMinutes);
    }
    await Future.wait([
      refreshVisitorDecisions(),
      if (phoneLat != null && phoneLng != null) runAiOnMap(),
    ]);
  }

  Future<String> updateProfile({
    required String name,
    String? phone,
    String? preferredLanguage,
    bool? privacyPublicPassport,
    String? emergencyContact,
    String? homeCity,
    String? accessibilityNeeds,
  }) async {
    final trimmedName = name.trim();
    if (trimmedName.length < 2) {
      throw const FormatException('Name must be at least 2 characters');
    }
    if (!demoMode && api.hasSession) {
      final res = await api.updateProfile(
        name: trimmedName,
        phone: phone,
        preferredLanguage: preferredLanguage,
        privacyPublicPassport: privacyPublicPassport,
        emergencyContact: emergencyContact,
        homeCity: homeCity,
        accessibilityNeeds: accessibilityNeeds,
      );
      if (res['user'] is Map<String, dynamic>) {
        currentUser = UserAccount.fromJson(Map<String, dynamic>.from(res['user'] as Map));
        language = currentUser?.preferredLanguage ?? language;
      }
      await refreshVisitorDecisions();
      return 'Profile saved to cloud account';
    }
    currentUser = currentUser?.copyWith(
      name: trimmedName,
      phone: phone?.trim(),
      preferredLanguage: preferredLanguage,
      privacyPublicPassport: privacyPublicPassport,
      emergencyContact: emergencyContact?.trim(),
      homeCity: homeCity?.trim(),
      accessibilityNeeds: accessibilityNeeds,
    );
    if (preferredLanguage != null) language = preferredLanguage;
    await refreshVisitorDecisions();
    return 'Profile updated (Demo Mode)';
  }

  Future<void> addActivity({
    required String title,
    String category = 'custom',
    int durationMin = 30,
    String preferredPeriod = 'mid_break',
    String? locationName,
    double? customLat,
    double? customLng,
    String? zoneId,
    String? assignedTo,
    String? notes,
  }) async {
    final pLat = customLat ?? phoneLat;
    final pLng = customLng ?? phoneLng;
    final draft = {
      'title': title.trim(),
      'category': category,
      'durationMin': durationMin,
      'preferredPeriod': preferredPeriod,
      if (locationName != null && locationName.trim().isNotEmpty) 'locationName': locationName.trim(),
      if (pLat != null) 'lat': pLat,
      if (pLng != null) 'lng': pLng,
      if (zoneId != null && zoneId.isNotEmpty) 'zoneId': zoneId,
      if (assignedTo != null && assignedTo.trim().isNotEmpty) 'assignedTo': assignedTo.trim(),
      if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
    };
    if (!demoMode && api.hasSession) {
      final res = await api.createActivity(draft);
      if (res['activity'] is Map<String, dynamic>) {
        final created = UserActivityModel.fromJson(Map<String, dynamic>.from(res['activity'] as Map));
        activities = [created, ...activities];
        await OfflineDatabase.upsertLocalActivity(created.toJson());
        await refreshVisitorDecisions();
        return;
      }
    }
    final localAct = UserActivityModel(
      id: 'ACT-LOC-${DateTime.now().millisecondsSinceEpoch}',
      title: title.trim(),
      category: category,
      durationMin: durationMin,
      preferredPeriod: preferredPeriod,
      locationName: locationName?.trim(),
      lat: pLat,
      lng: pLng,
      zoneId: zoneId,
      assignedTo: assignedTo?.trim(),
      notes: notes?.trim(),
    );
    activities = [localAct, ...activities];
    await OfflineDatabase.upsertLocalActivity(localAct.toJson());
    await refreshVisitorDecisions();
  }

  Future<void> toggleActivityCompleted(UserActivityModel act) async {
    final nextStatus = act.status == 'completed' ? 'planned' : 'completed';
    if (!demoMode && api.hasSession && !act.id.startsWith('ACT-LOC-')) {
      try {
        await api.updateActivity(act.id, {'status': nextStatus});
      } catch (_) {}
    }
    activities = activities.map((a) => a.id == act.id ? a.copyWith(status: nextStatus) : a).toList();
    await OfflineDatabase.upsertLocalActivity(act.copyWith(status: nextStatus).toJson());
    await refreshVisitorDecisions();
  }

  Future<void> removeActivity(String id) async {
    if (!demoMode && api.hasSession && !id.startsWith('ACT-LOC-')) {
      try {
        await api.deleteActivity(id);
      } catch (_) {}
    }
    activities = activities.where((a) => a.id != id).toList();
    await OfflineDatabase.deleteLocalActivity(id);
    await refreshVisitorDecisions();
  }

  Map<String, dynamic> _buildDemoAdminDecisions() {
    final hot = zones.where((z) => z.stressScore >= 75 && !z.recoveryLocked).toList();
    return {
      'overallStatus': hot.isNotEmpty ? 'elevated' : 'optimal',
      'confidencePct': 92,
      'decisions': [
        if (hot.isNotEmpty)
          {
            'id': 'DEMO-DEC-1',
            'urgency': 'high',
            'category': 'crowd_flow',
            'title': 'Divert Queue from ${hot.first.name}',
            'summary': 'Demo simulation: stress at ${hot.first.stressScore}%. Shift visitors to Stepwell Pavilion.',
            'actionType': 'activate_dispersal_diversion',
            'actionLabel': 'Apply Demo Diversion',
            'requiresStepUp': true,
            'actionPayload': {'fromZoneId': hot.first.id, 'toZoneId': 'stepwell-pavilion'},
          }
        else
          {
            'id': 'DEMO-DEC-OK',
            'urgency': 'normal',
            'category': 'crowd_flow',
            'title': 'All Micro-Zones Within Safe Threshold',
            'summary': 'No emergency lock or diversion needed right now.',
            'actionType': 'log_status_check',
            'actionLabel': 'Verify Hourly Status',
            'requiresStepUp': false,
            'actionPayload': {'verified': true},
          },
      ],
    };
  }

  List<Map<String, dynamic>> get visitorNotifications {
    final items = <Map<String, dynamic>>[];
    for (final s in sosAlerts.where((a) => a['status'] != 'resolved').take(3)) {
      items.add({
        'id': 'noti-sos-${s['id']}',
        'kind': 'sos',
        'title': 'SOS Alert Active (${s['zoneId'] ?? 'Site'})',
        'body': '${s['message'] ?? 'Emergency response dispatched'} · Exit: ${s['assignedExit'] ?? 'North Main Gate'}',
        'time': s['createdAt']?.toString() ?? 'Now',
      });
    }
    for (final z in zones.where((z) => z.recoveryLocked || z.stressScore >= 75)) {
      items.add({
        'id': 'noti-zone-${z.id}',
        'kind': z.recoveryLocked ? 'warning' : 'crowd',
        'title': z.recoveryLocked ? '${z.name} Recovery Lock' : '${z.name} Busy (${z.stressScore}%)',
        'body': z.recoveryLocked
            ? 'Temporarily resting for stone conservation. Use ${(z.exitGateName ?? '').isNotEmpty ? z.exitGateName : 'alternative quiet route'}.'
            : 'Moderate/high crowd stress. Quieter paths are available on Explore map.',
        'time': 'Live',
      });
    }
    for (final t in tickets.take(2)) {
      items.add({
        'id': 'noti-tkt-${t.id}',
        'kind': 'ticket',
        'title': 'Visit Pass Ready · ${t.monumentName}',
        'body': '${t.visitDate} · ${t.timeSlot} (${t.status.toUpperCase()})',
        'time': t.visitDate,
      });
    }
    items.add({
      'id': 'noti-fest-2026',
      'kind': 'event',
      'title': 'Tamil Heritage Festival · Dec 26–28',
      'body': 'Evening classical performances & guided illuminated walks at Brihadisvara Courtyard.',
      'time': 'Dec 26',
    });
    return items;
  }

  String _nearestExitGateName(String zoneId, double lat, double lng) {
    final match = zones.where((z) => z.id == zoneId).firstOrNull;
    if (match?.exitGateName != null && match!.exitGateName!.isNotEmpty) {
      return match.exitGateName!;
    }
    final withExit = zones.where((z) => (z.exitGateName ?? '').isNotEmpty).toList();
    if (withExit.isNotEmpty) {
      withExit.sort((a, b) => (LocalDecisionEngine.haversineKm(lat, lng, a.lat, a.lng) ?? 99)
          .compareTo(LocalDecisionEngine.haversineKm(lat, lng, b.lat, b.lng) ?? 99));
      return withExit.first.exitGateName!;
    }
    return 'North Main Gate';
  }

  Future<({bool ok, String message, String? activeUrl})> testWifiRouterConnection({
    String? customUrl,
    bool autoScanCommon = true,
  }) async {
    if (customUrl != null && customUrl.trim().isNotEmpty) {
      wifiRouterGatewayUrl = WifiRouterService.normalizeRouterUrl(customUrl);
      await WifiRouterService.saveRouterUrl(wifiRouterGatewayUrl);
    }
    wifiRouterStatus = 'Checking Wi-Fi router LAN ($wifiRouterGatewayUrl)...';
    notifyListeners();
    final res = await WifiRouterService.probeRouterGateway(
      preferredUrl: wifiRouterGatewayUrl,
      autoScanCommon: autoScanCommon,
    );
    wifiRouterOnline = res.online;
    if (res.activeUrl != null) {
      wifiRouterGatewayUrl = res.activeUrl!;
    }
    wifiRouterStatus = res.message;
    notifyListeners();
    return (ok: res.online, message: res.message, activeUrl: res.activeUrl);
  }

  /// Pure-software 3-tier SOS dispatch:
  /// 1) Live Cloud API -> 2) Offline Wi-Fi Router LAN Relay (no internet needed) -> 3) SQLite + SMS/112.
  Future<({bool delivered, String alertId, String statusMessage, String smsWire, String safeExit})> triggerQuickSos({
    String? zoneId,
    String source = 'flutter_mobile_sos',
    String message = 'Emergency help needed from Heritage Pulse App',
  }) async {
    double lat = phoneLat ?? 10.7831;
    double lng = phoneLng ?? 79.1326;
    bool gotLiveGps = phoneLat != null && phoneLng != null;
    try {
      final perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.always || perm == LocationPermission.whileInUse) {
        final pos = await Geolocator.getCurrentPosition(
          locationSettings: const LocationSettings(timeLimit: Duration(seconds: 3)),
        );
        lat = pos.latitude;
        lng = pos.longitude;
        phoneLat = lat;
        phoneLng = lng;
        gotLiveGps = true;
      }
    } catch (_) {}

    var locationLabel = phoneLocationLabel.trim();
    final needsLabelResolve = locationLabel.isEmpty ||
        locationLabel.startsWith('Detecting') ||
        locationLabel.startsWith('Search Location') ||
        locationLabel.startsWith('Saved Offline') ||
        locationLabel.startsWith('Offline Heritage Hub');
    if (needsLabelResolve && gotLiveGps && backendOnline && !demoMode) {
      try {
        final rev = await DirectGeoFallback.reverseLabel(lat, lng).timeout(const Duration(seconds: 2));
        if (rev != null && rev.trim().isNotEmpty) {
          locationLabel = rev.trim();
          phoneLocationLabel = locationLabel;
        }
      } catch (_) {}
    }
    if (locationLabel.isEmpty ||
        locationLabel.startsWith('Detecting') ||
        locationLabel.startsWith('Search Location') ||
        locationLabel.startsWith('Saved Offline') ||
        locationLabel.startsWith('Offline Heritage Hub')) {
      locationLabel = 'Live GPS (${lat.toStringAsFixed(4)}, ${lng.toStringAsFixed(4)})';
    }

    final kmFromCampus = LocalDecisionEngine.haversineKm(lat, lng, 10.7828, 79.1318) ?? 9999;
    final explicitSiteZone = (zoneId != null && zoneId.trim().isNotEmpty) ? zoneId.trim() : null;
    final useCampusZone = explicitSiteZone != null && kmFromCampus <= 2.5;
    final finalLocationOrZone = useCampusZone ? explicitSiteZone : locationLabel;
    final safeGuidance = useCampusZone
        ? _nearestExitGateName(explicitSiteZone, lat, lng)
        : 'Nearby Help / 112 ($locationLabel)';
    final wire =
        'HP1|SOS|$finalLocationOrZone|$source|${lat.toStringAsFixed(4)},${lng.toStringAsFixed(4)}|${currentUser?.name ?? 'Visitor'}';

    final sosPayload = {
      'zoneId': finalLocationOrZone,
      'locationName': locationLabel,
      'source': source,
      'visitorName': currentUser?.name ?? 'Visitor',
      'message': '$message @ $locationLabel',
      'coords': {'lat': lat, 'lng': lng},
    };

    if (!demoMode) {
      // Tier 1: Live Cloud API
      try {
        final res = await api.request(
          'POST',
          '/api/sos',
          auth: api.hasSession,
          timeout: const Duration(seconds: 6),
          body: sosPayload,
        );
        backendOnline = true;
        final alert = (res['alert'] as Map?)?.cast<String, dynamic>();
        final alertId = alert?['id']?.toString() ?? '';
        if (alert != null) {
          sosAlerts.removeWhere((a) => a['id'] == alert['id']);
          sosAlerts.insert(0, alert);
          notifyListeners();
        }
        final exitName = res['evacuationRoute']?['assignedExitName']?.toString() ??
            alert?['assignedExit']?.toString() ??
            safeGuidance;
        final delivered = res['deliveryConfirmed'] == true || alert?['deliveryConfirmed'] == true;
        unawaited(refreshLiveAll());
        return (
          delivered: delivered,
          alertId: alertId,
          statusMessage: delivered
              ? '${tr('sos_sent_online')} $locationLabel · $exitName'
              : 'SOS sent for $locationLabel · $exitName',
          smsWire: wire,
          safeExit: exitName,
        );
      } catch (_) {}

      // Tier 2: Offline Wi-Fi Router LAN Relay (no internet required!)
      final lanRes = await WifiRouterService.relayPost(
        path: '/api/sos',
        preferredUrl: wifiRouterGatewayUrl,
        accessToken: api.accessToken,
        body: {
          ...sosPayload,
          'source': 'wifi_router_lan_offline',
        },
      );
      if (lanRes.delivered) {
        wifiRouterOnline = true;
        if (lanRes.routerUrl != null) wifiRouterGatewayUrl = lanRes.routerUrl!;
        wifiRouterStatus = 'Offline Wi-Fi Router Relay active at $wifiRouterGatewayUrl';
        final alert = (lanRes.response?['alert'] as Map?)?.cast<String, dynamic>();
        final alertId = alert?['id']?.toString() ?? '';
        if (alert != null) {
          sosAlerts.removeWhere((a) => a['id'] == alert['id']);
          sosAlerts.insert(0, alert);
        }
        notifyListeners();
        return (
          delivered: true,
          alertId: alertId,
          statusMessage: 'Offline SOS delivered via Wi-Fi Router ($wifiRouterGatewayUrl) · $safeGuidance',
          smsWire: wire,
          safeExit: safeGuidance,
        );
      }
    }

    // Tier 3: Standalone offline SQLite queue + SMS/112
    final id = 'OFF-SOS-${DateTime.now().millisecondsSinceEpoch % 100000}';
    await OfflineDatabase.enqueueOfflineSos(id, {
      'rawSms': wire,
      ...sosPayload,
    });
    sosAlerts.insert(0, {
      'id': id,
      'zoneId': finalLocationOrZone,
      'locationName': locationLabel,
      'userId': currentUser?.id,
      'source': 'offline_saved',
      'visitorName': currentUser?.name ?? 'Visitor',
      'message': '$message @ $locationLabel',
      'status': 'saved_offline',
      'assignedExit': safeGuidance,
      'coords': {'lat': lat, 'lng': lng},
      'createdAt': DateTime.now().toIso8601String(),
    });
    pendingOfflineSosCount = (await OfflineDatabase.pendingSosQueue()).length;
    notifyListeners();
    return (
      delivered: false,
      alertId: id,
      statusMessage: '${tr('sos_sent_offline')} ($locationLabel · $safeGuidance)',
      smsWire: wire,
      safeExit: safeGuidance,
    );
  }

  bool canDeleteSos(Map<String, dynamic> alert) {
    if (currentUser?.isAuthority == true) return true;
    final id = alert['id']?.toString() ?? '';
    if (id.startsWith('OFF-SOS-') || alert['status'] == 'saved_offline' || alert['source'] == 'offline_saved') {
      return true;
    }
    if (currentUser == null) return false;
    final ownerId = alert['userId']?.toString();
    if (ownerId != null && ownerId.isNotEmpty) {
      return ownerId == currentUser!.id;
    }
    final vName = alert['visitorName']?.toString().trim().toLowerCase() ?? '';
    return vName.isNotEmpty && vName == currentUser!.name.trim().toLowerCase();
  }

  Future<({bool ok, String message})> deleteSosAlert(String sosId) async {
    final idx = sosAlerts.indexWhere((a) => a['id']?.toString() == sosId);
    final existing = idx >= 0 ? sosAlerts[idx] : null;
    final isLocalOnly = sosId.startsWith('OFF-SOS-') ||
        existing?['status'] == 'saved_offline' ||
        existing?['source'] == 'offline_saved';

    if (isLocalOnly || demoMode || !backendOnline) {
      if (!isLocalOnly && !demoMode && !backendOnline) {
        return (ok: false, message: 'Connect to the internet to delete server SOS request $sosId.');
      }
      await OfflineDatabase.markSosSynced(sosId);
      sosAlerts.removeWhere((a) => a['id']?.toString() == sosId);
      await _refreshPendingCounts();
      notifyListeners();
      return (ok: true, message: 'SOS request $sosId deleted.');
    }

    try {
      await api.request('DELETE', '/api/sos/$sosId', auth: true, timeout: const Duration(seconds: 7));
      await OfflineDatabase.markSosSynced(sosId);
      sosAlerts.removeWhere((a) => a['id']?.toString() == sosId);
      await _refreshPendingCounts();
      notifyListeners();
      unawaited(refreshPublicCatalog());
      return (ok: true, message: 'SOS request $sosId deleted.');
    } catch (e) {
      return (ok: false, message: 'Could not delete SOS: $e');
    }
  }

  Future<({bool savedOffline, String message})> submitDamageReportOfflineAware({
    required String zoneId,
    required String category,
    required String severity,
    required String description,
    String? photoBase64,
    String? qrCode,
  }) async {
    final cleanDesc = description.trim().isEmpty
        ? 'Issue reported via ${qrCode != null ? 'QR $qrCode' : 'Mobile App'}'
        : description.trim();
    final trimmedPhoto = photoBase64?.trim();
    final normalizedPhoto = (trimmedPhoto != null && trimmedPhoto.isNotEmpty)
        ? (trimmedPhoto.startsWith('data:image/') ? trimmedPhoto : 'data:image/jpeg;base64,$trimmedPhoto')
        : null;
    final body = {
      'zoneId': zoneId,
      'category': category,
      'severity': severity,
      'description': qrCode != null ? '[QR $qrCode] $cleanDesc' : cleanDesc,
      if (normalizedPhoto != null) ...{
        'photoDataUrl': normalizedPhoto,
        'photoBase64': normalizedPhoto,
      },
    };

    if (!demoMode) {
      try {
        final res = await api.request(
          'POST',
          '/api/damage-reports',
          body: body,
          auth: api.hasSession,
          timeout: const Duration(seconds: 15),
        );
        backendOnline = true;
        final ticket = (res['ticket'] as Map?)?.cast<String, dynamic>();
        if (ticket != null) {
          damageReports.removeWhere((d) => d['id'] == ticket['id']);
          damageReports.insert(0, ticket);
          notifyListeners();
        }
        unawaited(refreshLiveAll());
        return (savedOffline: false, message: tr('report_sent_online'));
      } catch (_) {}

      // Tier 2: Offline Wi-Fi Router LAN Relay (no internet required)
      final lanRes = await WifiRouterService.relayPost(
        path: '/api/damage-reports',
        preferredUrl: wifiRouterGatewayUrl,
        accessToken: api.accessToken,
        body: {
          ...body,
          'source': 'wifi_router_lan_offline',
        },
      );
      if (lanRes.delivered) {
        wifiRouterOnline = true;
        if (lanRes.routerUrl != null) wifiRouterGatewayUrl = lanRes.routerUrl!;
        wifiRouterStatus = 'Offline Wi-Fi Router Relay active at $wifiRouterGatewayUrl';
        final ticket = (lanRes.response?['ticket'] as Map?)?.cast<String, dynamic>();
        if (ticket != null) {
          damageReports.removeWhere((d) => d['id'] == ticket['id']);
          damageReports.insert(0, ticket);
          notifyListeners();
        }
        return (
          savedOffline: false,
          message: 'Report delivered via local Wi-Fi Router ($wifiRouterGatewayUrl)!',
        );
      }
    }

    final id = 'OFF-DMG-${DateTime.now().millisecondsSinceEpoch % 100000}';
    await OfflineDatabase.enqueueOfflineDamageReport(id, body);
    damageReports.insert(0, {
      'id': id,
      ...body,
      'userId': currentUser?.id,
      'reporterName': currentUser?.name,
      'status': 'saved_offline',
      'reportCount': 1,
      'createdAt': DateTime.now().toIso8601String(),
    });
    pendingOfflineDamageCount = (await OfflineDatabase.pendingDamageQueue()).length;
    notifyListeners();
    return (savedOffline: true, message: tr('report_saved_offline'));
  }

  bool canDeleteDamageReport(Map<String, dynamic> report) {
    if (currentUser?.isAuthority == true) return true;
    final id = report['id']?.toString() ?? '';
    if (id.startsWith('OFF-DMG-') || report['status'] == 'saved_offline') return true;
    if (currentUser == null) return false;
    final ownerId = report['userId']?.toString();
    if (ownerId != null && ownerId.isNotEmpty) {
      return ownerId == currentUser!.id;
    }
    final repName = report['reporterName']?.toString().trim().toLowerCase() ?? '';
    return repName.isNotEmpty && repName == currentUser!.name.trim().toLowerCase();
  }

  Future<({bool ok, String message})> deleteDamageReport(String reportId) async {
    final idx = damageReports.indexWhere((d) => d['id']?.toString() == reportId);
    final existing = idx >= 0 ? damageReports[idx] : null;
    final isLocalOnly = reportId.startsWith('OFF-DMG-') || existing?['status'] == 'saved_offline';

    if (isLocalOnly || demoMode || !backendOnline) {
      if (!isLocalOnly && !demoMode && !backendOnline) {
        return (ok: false, message: 'Connect to the internet to delete server report $reportId.');
      }
      await OfflineDatabase.markDamageSynced(reportId);
      damageReports.removeWhere((d) => d['id']?.toString() == reportId);
      await _refreshPendingCounts();
      notifyListeners();
      return (ok: true, message: 'Damage report $reportId deleted.');
    }

    try {
      await api.request('DELETE', '/api/damage-reports/$reportId', auth: true, timeout: const Duration(seconds: 7));
      await OfflineDatabase.markDamageSynced(reportId);
      damageReports.removeWhere((d) => d['id']?.toString() == reportId);
      await _refreshPendingCounts();
      notifyListeners();
      unawaited(refreshPublicCatalog());
      return (ok: true, message: 'Damage report $reportId deleted.');
    } catch (e) {
      return (ok: false, message: 'Could not delete report: $e');
    }
  }

  Future<({bool savedOffline, TicketModel ticket})> bookVisitPassOfflineAware({
    required String monumentId,
    required String monumentName,
    required String visitDate,
    required String timeSlot,
    required int guests,
  }) async {
    if (backendOnline && !demoMode && api.hasSession) {
      try {
        final res = await api.request('POST', '/api/tickets', auth: true, body: {
          'monumentId': monumentId,
          'visitDate': visitDate,
          'timeSlot': timeSlot,
          'guests': guests,
        });
        await refreshLiveAll();
        final tJson = Map<String, dynamic>.from((res['ticket'] as Map?) ?? {});
        return (
          savedOffline: false,
          ticket: tJson.isNotEmpty
              ? TicketModel.fromJson(tJson)
              : tickets.first,
        );
      } catch (_) {}
    }

    final offId = 'PASS-OFF-${DateTime.now().millisecondsSinceEpoch % 100000}';
    final passJson = {
      'id': offId,
      'monumentId': monumentId,
      'monumentName': monumentName,
      'visitDate': visitDate,
      'timeSlot': timeSlot,
      'guests': guests,
      'totalInr': guests * 40,
      'status': 'offline_pass',
      'qrPayload': 'HP-PASS|$offId|$monumentId|$visitDate|$timeSlot|G$guests',
    };
    await OfflineDatabase.saveOfflineTicket(passJson);
    final t = TicketModel.fromJson(passJson);
    tickets.insert(0, t);
    notifyListeners();
    return (savedOffline: true, ticket: t);
  }

  Future<String> askChatbotOfflineAware(String query) async {
    final clean = query.trim();
    if (clean.isEmpty) return '';
    if (!demoMode) {
      try {
        final res = await api.request(
          'POST',
          '/api/ai/chat',
          timeout: const Duration(seconds: 10),
          body: {'message': clean, 'language': language},
        );
        backendOnline = true;
        final reply = (res['reply'] ?? res['answer'])?.toString();
        if (reply != null && reply.isNotEmpty) return reply;
      } catch (_) {}
    }
    return OfflineSeed.answerOfflineQuestion(
      clean,
      lang: language,
      zones: zones,
      monuments: monuments,
      qrRecords: heritageQrRecords,
    );
  }

  Future<void> syncOfflineSosQueue() async {
    final pending = await OfflineDatabase.pendingSosQueue();
    for (final item in pending) {
      final payload = item['payload'] as Map<String, dynamic>;
      try {
        await api.request('POST', '/api/sos', body: payload, auth: api.hasSession);
        await OfflineDatabase.markSosSynced(item['id'] as String);
        continue;
      } catch (_) {}
      final lanRes = await WifiRouterService.relayPost(
        path: '/api/sos',
        preferredUrl: wifiRouterGatewayUrl,
        accessToken: api.accessToken,
        body: {...payload, 'source': 'wifi_router_lan_offline'},
        tryAutoScan: false,
      );
      if (lanRes.delivered) {
        await OfflineDatabase.markSosSynced(item['id'] as String);
      } else {
        break;
      }
    }
    pendingOfflineSosCount = (await OfflineDatabase.pendingSosQueue()).length;
  }

  Future<void> syncOfflineDamageQueue() async {
    final pending = await OfflineDatabase.pendingDamageQueue();
    for (final item in pending) {
      final payload = item['payload'] as Map<String, dynamic>;
      try {
        await api.request(
          'POST',
          '/api/damage-reports',
          body: payload,
          auth: api.hasSession,
          timeout: const Duration(seconds: 15),
        );
        await OfflineDatabase.markDamageSynced(item['id'] as String);
        continue;
      } catch (_) {}
      final lanRes = await WifiRouterService.relayPost(
        path: '/api/damage-reports',
        preferredUrl: wifiRouterGatewayUrl,
        accessToken: api.accessToken,
        body: payload,
        tryAutoScan: false,
      );
      if (lanRes.delivered) {
        await OfflineDatabase.markDamageSynced(item['id'] as String);
      } else {
        break;
      }
    }
    pendingOfflineDamageCount = (await OfflineDatabase.pendingDamageQueue()).length;
  }

  Future<void> syncOfflineQrQueue() async {
    if (!api.hasSession) return;
    final pending = await OfflineDatabase.pendingQrQueue();
    for (final item in pending) {
      try {
        await api.createHeritageQr(item['payload'] as Map<String, dynamic>);
        await OfflineDatabase.markQrSynced(item['id'] as String);
      } catch (_) {
        break;
      }
    }
    pendingOfflineQrCount = (await OfflineDatabase.pendingQrQueue()).length;
  }

  Future<void> syncAllOfflineQueues() async {
    await syncOfflineSosQueue();
    await syncOfflineDamageQueue();
    await syncOfflineQrQueue();
    await _refreshPendingCounts();
    notifyListeners();
  }

  void _connectWs() {
    if (demoMode) return;
    _wsReconnectTimer?.cancel();
    _disconnectWs(keepPoll: true);
    _startLivePollTimer();
    try {
      final channel = WebSocketChannel.connect(Uri.parse(api.wsUri()));
      _wsChannel = channel;
      wsConnected = true;
      _wsSub = channel.stream.listen(
        (raw) {
          try {
            final msg = jsonDecode(raw.toString()) as Map<String, dynamic>;
            final payload = msg['payload'];
            if (payload is Map && payload['alert'] is Map) {
              final incoming = Map<String, dynamic>.from(payload['alert'] as Map);
              sosAlerts.removeWhere((a) => a['id'] == incoming['id']);
              sosAlerts.insert(0, incoming);
              notifyListeners();
            }
            if (payload is Map && payload['ticket'] is Map) {
              final incomingTicket = Map<String, dynamic>.from(payload['ticket'] as Map);
              damageReports.removeWhere((d) => d['id'] == incomingTicket['id']);
              damageReports.insert(0, incomingTicket);
              notifyListeners();
            }
            if (msg['event'] == 'sos_deleted' && payload is Map && payload['alertId'] != null) {
              final delId = payload['alertId'].toString();
              sosAlerts.removeWhere((a) => a['id']?.toString() == delId);
              notifyListeners();
            }
            if (msg['event'] == 'damage_deleted' && payload is Map && payload['reportId'] != null) {
              final delDmgId = payload['reportId'].toString();
              damageReports.removeWhere((d) => d['id']?.toString() == delDmgId);
              notifyListeners();
            }
            if (msg['state'] is Map<String, dynamic>) {
              applyStateSnapshot(msg['state'] as Map<String, dynamic>);
            } else if (msg['event'] == 'sos' ||
                msg['event'] == 'sos_update' ||
                msg['event'] == 'sos_deleted' ||
                msg['event'] == 'damage_report' ||
                msg['event'] == 'damage_deleted') {
              unawaited(refreshPublicCatalog());
            }
            wsConnected = true;
          } catch (_) {}
        },
        onError: (_) {
          wsConnected = false;
          notifyListeners();
          _scheduleWsReconnect();
        },
        onDone: () {
          wsConnected = false;
          notifyListeners();
          _scheduleWsReconnect();
        },
      );
      _wsPingTimer = Timer.periodic(const Duration(seconds: 15), (_) {
        try {
          _wsChannel?.sink.add(jsonEncode({'type': 'ping', 'clientTime': DateTime.now().millisecondsSinceEpoch}));
        } catch (_) {}
      });
    } catch (_) {
      wsConnected = false;
      _scheduleWsReconnect();
    }
  }

  void _scheduleWsReconnect() {
    if (demoMode || currentUser == null) return;
    _wsReconnectTimer?.cancel();
    _wsReconnectTimer = Timer(const Duration(seconds: 4), () {
      if (currentUser != null && !demoMode) _connectWs();
    });
  }

  void _startLivePollTimer() {
    _livePollTimer?.cancel();
    if (demoMode || currentUser == null) return;
    final secs = (currentUser?.isAuthority ?? false) ? 4 : 15;
    _livePollTimer = Timer.periodic(Duration(seconds: secs), (_) async {
      if (demoMode || currentUser == null) return;
      try {
        final st = await api.getState();
        applyStateSnapshot(st);
        backendOnline = true;
        if (currentUser?.isAuthority == true) {
          adminDecisions = await api.getAdminDecisions();
          notifyListeners();
        }
      } catch (_) {}
    });
  }

  void _disconnectWs({bool keepPoll = false}) {
    _wsPingTimer?.cancel();
    _wsReconnectTimer?.cancel();
    if (!keepPoll) _livePollTimer?.cancel();
    _wsSub?.cancel();
    _wsChannel?.sink.close();
    wsConnected = false;
  }

  Future<void> signInWithCredentials(String identifier, String password, {String portal = 'visitor'}) async {
    loading = true;
    errorMessage = null;
    notifyListeners();
    try {
      final res = await api.login(identifier, password, portal: portal);
      await api.saveTokens(res['accessToken'] as String, res['refreshToken'] as String);
      api.setAdminStepUpToken(null);
      currentUser = UserAccount.fromJson(res['user'] as Map<String, dynamic>);
      await OfflineDatabase.setPref('cached_user_json', jsonEncode(res['user']));
      if (!languageChosen) {
        language = currentUser?.preferredLanguage ?? language;
      }
      demoMode = false;
      backendOnline = true;
      await refreshLiveAll();
      _connectWs();
    } finally {
      loading = false;
      notifyListeners();
    }
  }

  Future<void> signInWithGoogleCredential({
    String? idToken,
    String? accessToken,
    String portal = 'visitor',
    String? demoGoogleEmail,
    String? demoGoogleName,
  }) async {
    loading = true;
    errorMessage = null;
    notifyListeners();
    try {
      final res = await api.loginWithGoogle(
        idToken: idToken,
        accessToken: accessToken,
        portal: portal,
        demoGoogleEmail: demoGoogleEmail,
        demoGoogleName: demoGoogleName,
      );
      await api.saveTokens(res['accessToken'] as String, res['refreshToken'] as String);
      api.setAdminStepUpToken(null);
      currentUser = UserAccount.fromJson(res['user'] as Map<String, dynamic>);
      await OfflineDatabase.setPref('cached_user_json', jsonEncode(res['user']));
      if (!languageChosen) {
        language = currentUser?.preferredLanguage ?? language;
      }
      demoMode = false;
      backendOnline = true;
      await refreshLiveAll();
      _connectWs();
    } finally {
      loading = false;
      notifyListeners();
    }
  }

  Future<void> verifyAdminClearance({String? otpCode, String? securityPin}) async {
    await api.verifyAdminStepUp(otpCode: otpCode, securityPin: securityPin);
    notifyListeners();
  }

  Future<String> executeAdminDecision(Map<String, dynamic> decision) async {
    if (demoMode) {
      if (decision['actionType'] == 'activate_dispersal_diversion') {
        final fromId = decision['actionPayload']?['fromZoneId'];
        final toId = decision['actionPayload']?['toZoneId'];
        zones = zones.map((z) {
          if (z.id == fromId) {
            return ZoneModel(
              id: z.id, monumentId: z.monumentId, name: z.name, nameTa: z.nameTa, nodeId: z.nodeId,
              capacity: z.capacity, occupancy: (z.occupancy - 6).clamp(0, z.capacity),
              temperatureC: z.temperatureC, humidityPct: z.humidityPct, co2Ppm: z.co2Ppm,
              noiseDb: z.noiseDb, vibrationG: z.vibrationG,
              stressScore: (z.stressScore - 10).clamp(15, 100), recoveryLocked: z.recoveryLocked,
              bleMinor: z.bleMinor, sheltered: z.sheltered, coordX: z.coordX, coordY: z.coordY,
              lat: z.lat, lng: z.lng, exitGateName: z.exitGateName, ancientScience: z.ancientScience,
            );
          }
          if (z.id == toId) {
            return ZoneModel(
              id: z.id, monumentId: z.monumentId, name: z.name, nameTa: z.nameTa, nodeId: z.nodeId,
              capacity: z.capacity, occupancy: z.occupancy + 6,
              temperatureC: z.temperatureC, humidityPct: z.humidityPct, co2Ppm: z.co2Ppm,
              noiseDb: z.noiseDb, vibrationG: z.vibrationG,
              stressScore: (z.stressScore + 5).clamp(15, 100), recoveryLocked: z.recoveryLocked,
              bleMinor: z.bleMinor, sheltered: z.sheltered, coordX: z.coordX, coordY: z.coordY,
              lat: z.lat, lng: z.lng, exitGateName: z.exitGateName, ancientScience: z.ancientScience,
            );
          }
          return z;
        }).toList();
        adminDecisions = _buildDemoAdminDecisions();
        visitorDecisions = _buildDemoVisitorDecisions();
        notifyListeners();
      }
      return 'Demo decision executed cleanly';
    }
    final res = await api.applyAdminDecision(decision);
    if (res['state'] is Map<String, dynamic>) {
      applyStateSnapshot(res['state'] as Map<String, dynamic>);
    }
    if (res['updatedDecisions'] is Map<String, dynamic>) {
      adminDecisions = Map<String, dynamic>.from(res['updatedDecisions'] as Map);
    }
    notifyListeners();
    return res['summary']?.toString() ?? 'Decision executed';
  }

  /// Full built-in Offline Mode for Visitors or Staff/Admin (works completely without internet).
  Future<void> enterOfflineDemoMode({bool asAdmin = false}) async {
    demoMode = true;
    backendOnline = false;
    wsConnected = false;
    errorMessage = null;
    currentUser = UserAccount(
      id: asAdmin ? 'offline-admin' : 'offline-visitor',
      name: asAdmin ? 'Site Staff / Admin' : 'Offline Visitor',
      email: asAdmin ? 'staff@offline.local' : 'visitor@offline.local',
      role: asAdmin ? 'admin' : 'visitor',
      otpVerified: true,
    );
    await _loadOfflineFallback();
    if (sosAlerts.isEmpty) {
      sosAlerts = [
        {
          'id': 'OFF-READY-1',
          'zoneId': 'stepwell-pavilion',
          'source': 'offline_ready',
          'visitorName': 'Help Desk',
          'message': 'Safety team ready. Nearest shaded exit: South Stepwell Gate.',
          'status': 'ready',
          'assignedExit': 'South Stepwell Gate',
        },
      ];
    }
    if (damageReports.isEmpty) {
      damageReports = [
        {
          'id': 'SAMPLE-DMG-1',
          'zoneId': 'fresco-hall',
          'category': 'water_seepage',
          'severity': 'medium',
          'description': 'Damp mark near east wall pillar',
          'reportCount': 1,
          'status': 'open',
        },
      ];
    }
    visitorDecisions = _buildDemoVisitorDecisions();
    if (asAdmin) {
      adminDecisions = _buildDemoAdminDecisions();
    }
    notifyListeners();
  }

  Future<void> setLanguage(String lang, {bool markChosen = true}) async {
    language = HpLocalization.meta(lang).code;
    if (markChosen) languageChosen = true;
    await api.savePreferredLanguage(language, markChosen: markChosen);
    notifyListeners();
    if (currentUser != null && !demoMode) {
      try {
        await api.updatePreferences(preferredLanguage: language);
      } catch (_) {}
    }
    unawaited(refreshHeritageQrCatalog());
  }

  Future<void> autoDetectDeviceLanguage() async {
    final sysCode = WidgetsBinding.instance.platformDispatcher.locale.languageCode;
    await setLanguage(HpLocalization.meta(sysCode).code, markChosen: false);
  }

  Future<void> refreshHeritageQrCatalog({String q = '', String category = 'all'}) async {
    try {
      final res = await api.listHeritageQr(lang: language, q: q, category: category);
      heritageQrRecords = ((res['records'] as List?) ?? [])
          .map((e) => HeritageQrRecordModel.fromJson(Map<String, dynamic>.from(e as Map)))
          .toList();
      for (final rec in heritageQrRecords.take(8)) {
        await OfflineDatabase.cacheHeritageQrRecord(rec.toJson());
      }
      final cachedRows = await OfflineDatabase.listCachedHeritageQr();
      cachedQrRecords = cachedRows.map(HeritageQrRecordModel.fromJson).toList();
    } catch (_) {
      final cachedRows = await OfflineDatabase.listCachedHeritageQr();
      cachedQrRecords = cachedRows.map(HeritageQrRecordModel.fromJson).toList();
      if (heritageQrRecords.isEmpty) {
        heritageQrRecords = cachedQrRecords;
      }
    }
    try {
      final langRes = await api.getLanguages();
      final list = (langRes['languages'] as List?) ?? [];
      if (list.isNotEmpty) {
        supportedLanguages = list.map((e) => SupportedLanguage.fromJson(Map<String, dynamic>.from(e as Map))).toList();
      }
    } catch (_) {}
    notifyListeners();
  }

  Future<HeritageQrRecordModel> scanHeritageQr(String rawCode, {String source = 'camera'}) async {
    final trimmed = rawCode.trim();
    if (trimmed.isEmpty) throw Exception(tr('invalid_qr'));
    if (backendOnline && !demoMode) {
      try {
        final res = await api.scanHeritageQr(trimmed, lang: language, source: source);
        final recJson = Map<String, dynamic>.from(res['record'] as Map);
        await OfflineDatabase.cacheHeritageQrRecord(recJson);
        final model = HeritageQrRecordModel.fromJson(recJson);
        final cachedRows = await OfflineDatabase.listCachedHeritageQr();
        cachedQrRecords = cachedRows.map(HeritageQrRecordModel.fromJson).toList();
        notifyListeners();
        return model;
      } catch (_) {}
    }

    // Offline lookup across SQLite cache, in-memory catalog, and bundled seed
    final cached = await OfflineDatabase.findCachedHeritageQr(trimmed);
    if (cached != null) return HeritageQrRecordModel.fromJson(cached);

    final norm = trimmed.toUpperCase();
    final combined = [
      ...heritageQrRecords,
      ...OfflineSeed.rawHeritageQrRecords().map(HeritageQrRecordModel.fromJson),
    ];
    for (final r in combined) {
      if (r.qrCode.toUpperCase() == norm ||
          r.id.toUpperCase() == norm ||
          norm.contains(r.qrCode.toUpperCase()) ||
          r.qrCode.toUpperCase().contains(norm)) {
        return r;
      }
    }
    throw Exception(tr('invalid_qr'));
  }

  Future<({bool savedOffline, HeritageQrRecordModel record})> createHeritageQrOfflineAware(
      Map<String, dynamic> payload) async {
    final qrCode = (payload['qrCode']?.toString() ?? 'HP-QR-NEW-${DateTime.now().millisecondsSinceEpoch % 10000}')
        .trim()
        .toUpperCase();
    final titleText = payload['title']?.toString().trim().isNotEmpty == true
        ? payload['title'].toString().trim()
        : (payload['titleEn']?.toString().trim() ?? 'Heritage Plaque');
    final cityText = payload['city']?.toString().trim().isNotEmpty == true
        ? payload['city'].toString().trim()
        : 'Thanjavur';
    final regionText = payload['region']?.toString().trim().isNotEmpty == true
        ? payload['region'].toString().trim()
        : 'Tamil Nadu';
    final descText = payload['originHistory']?.toString().trim().isNotEmpty == true
        ? payload['originHistory'].toString().trim()
        : (payload['shortDescriptionEn']?.toString().trim().isNotEmpty == true
            ? payload['shortDescriptionEn'].toString().trim()
            : 'Saved offline heritage guide plaque for $titleText ($cityText).');
    final targetLang = payload['lang']?.toString().trim().isNotEmpty == true
        ? payload['lang'].toString().trim()
        : 'en';

    final cleanPayload = {
      ...payload,
      'qrCode': qrCode,
      'title': titleText,
      'city': cityText,
      'region': regionText,
      'lang': targetLang,
    };

    if (backendOnline && !demoMode && api.hasSession) {
      try {
        final res = await api.createHeritageQr(cleanPayload);
        final recJson = Map<String, dynamic>.from(res['record'] as Map);
        await OfflineDatabase.cacheHeritageQrRecord(recJson);
        await refreshHeritageQrCatalog();
        return (savedOffline: false, record: HeritageQrRecordModel.fromJson(recJson));
      } catch (_) {}
    }

    final id = 'HQ-OFF-${DateTime.now().millisecondsSinceEpoch % 100000}';
    final siteId = payload['siteId']?.toString() ?? (monuments.isNotEmpty ? monuments.first.id : 'brihad-heritage-01');
    final enTr = {
      'id': '$id:en',
      'recordId': id,
      'lang': 'en',
      'title': titleText,
      'subtitle': '$cityText · $regionText',
      'originHistory': descText,
      'timeline': [],
      'architecturalSignificance': payload['architecturalSignificance']?.toString() ?? '',
      'culturalImportance': '',
      'interestingFacts': <String>[],
      'audioScript': payload['audioScript']?.toString().isNotEmpty == true ? payload['audioScript'] : '$titleText. $descText',
      'preservedTerms': <String>[titleText, cityText],
      'status': 'approved',
    };
    final translationsList = <Map<String, dynamic>>[enTr];
    if (targetLang != 'en') {
      translationsList.add({
        ...enTr,
        'id': '$id:$targetLang',
        'lang': targetLang,
      });
    }

    final recMap = <String, dynamic>{
      'id': id,
      'qrCode': qrCode,
      'siteId': siteId,
      'category': payload['category']?.toString() ?? 'temples',
      'city': cityText,
      'region': regionText,
      'era': 'Saved Offline Plaque',
      'lat': double.tryParse(payload['lat']?.toString() ?? '') ?? effectiveLat,
      'lng': double.tryParse(payload['lng']?.toString() ?? '') ?? effectiveLng,
      'imageUrls': ['assets/monuments/brihadisvara.jpg'],
      'scanCount': 0,
      'translation': enTr,
      'originalTranslation': enTr,
      'translations': translationsList,
      'relatedSites': <Map<String, dynamic>>[],
    };

    await OfflineDatabase.cacheHeritageQrRecord(recMap);
    await OfflineDatabase.enqueueOfflineQr(id, qrCode, cleanPayload);
    final model = HeritageQrRecordModel.fromJson(recMap);
    heritageQrRecords = [model, ...heritageQrRecords.where((r) => r.qrCode != qrCode)];
    final cachedRows = await OfflineDatabase.listCachedHeritageQr();
    cachedQrRecords = cachedRows.map(HeritageQrRecordModel.fromJson).toList();
    pendingOfflineQrCount = (await OfflineDatabase.pendingQrQueue()).length;
    notifyListeners();
    return (savedOffline: true, record: model);
  }

  Future<bool> saveHeritageTranslationOfflineAware(
    String recordId,
    String targetLang,
    Map<String, dynamic> payload,
  ) async {
    if (backendOnline && !demoMode && api.hasSession) {
      try {
        await api.upsertHeritageTranslation(recordId, targetLang, payload);
        await refreshHeritageQrCatalog();
        return false; // synced online
      } catch (_) {}
    }

    final idx = heritageQrRecords.indexWhere((r) => r.id == recordId || r.qrCode == recordId);
    if (idx != -1) {
      final old = heritageQrRecords[idx];
      final updatedMap = old.toJson();
      final list = List<Map<String, dynamic>>.from(
        ((updatedMap['translations'] as List?) ?? []).map((e) => Map<String, dynamic>.from(e as Map)),
      );
      final newEntry = <String, dynamic>{
        'id': '${old.id}:$targetLang',
        'recordId': old.id,
        'lang': targetLang,
        'title': payload['title']?.toString() ?? '',
        'subtitle': payload['subtitle']?.toString() ?? '',
        'originHistory': payload['originHistory']?.toString() ?? '',
        'timeline': <Map<String, dynamic>>[],
        'architecturalSignificance': payload['architecturalSignificance']?.toString() ?? '',
        'culturalImportance': '',
        'interestingFacts': <String>[],
        'audioScript': payload['audioScript']?.toString() ?? '',
        'preservedTerms': <String>[],
        'status': payload['status']?.toString() ?? 'approved',
      };
      final existingIdx = list.indexWhere((e) => e['lang']?.toString() == targetLang);
      if (existingIdx != -1) {
        list[existingIdx] = newEntry;
      } else {
        list.add(newEntry);
      }
      updatedMap['translations'] = list;
      if (updatedMap['translation'] == null || targetLang == language) {
        updatedMap['translation'] = newEntry;
      }
      await OfflineDatabase.cacheHeritageQrRecord(updatedMap);
      heritageQrRecords[idx] = HeritageQrRecordModel.fromJson(updatedMap);
      final cachedRows = await OfflineDatabase.listCachedHeritageQr();
      cachedQrRecords = cachedRows.map(HeritageQrRecordModel.fromJson).toList();
      notifyListeners();
    }
    return true;
  }

  Future<HeritageTranslationModel?> translateHeritageRecord(String recordId, String targetLang) async {
    if (backendOnline && !demoMode) {
      try {
        final res = await api.translateHeritageQr(recordId, targetLang);
        if (res['translation'] is Map) {
          return HeritageTranslationModel.fromJson(Map<String, dynamic>.from(res['translation'] as Map));
        }
      } catch (_) {}
    }
    final local = heritageQrRecords.where((r) => r.id == recordId || r.qrCode == recordId).firstOrNull;
    return local?.translationFor(targetLang);
  }

  Future<void> toggleQrBookmark(String recordId) async {
    await OfflineDatabase.toggleBookmarkedQr(recordId);
    bookmarkedQrIds = await OfflineDatabase.getBookmarkedQrIds();
    notifyListeners();
  }

  Future<void> toggleSaveMonument(String monumentId) async {
    await OfflineDatabase.toggleSavedMonument(monumentId);
    savedMonumentIds = await OfflineDatabase.getSavedMonumentIds();
    notifyListeners();
  }

  Future<void> signOut() async {
    _disconnectWs();
    if (!demoMode) await api.logout();
    await OfflineDatabase.setPref('cached_user_json', '');
    demoMode = false;
    currentUser = null;
    tickets = [];
    passportStamps = [];
    activities = [];
    notifyListeners();
  }
}
