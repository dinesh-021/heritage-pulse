class UserAccount {
  final String id;
  final String name;
  final String? email;
  final String? phone;
  final String role;
  final String preferredLanguage;
  final bool otpVerified;
  final bool privacyPublicPassport;
  final String authProvider;
  final String? emergencyContact;
  final String? homeCity;
  final String accessibilityNeeds;

  const UserAccount({
    required this.id,
    required this.name,
    this.email,
    this.phone,
    required this.role,
    this.preferredLanguage = 'en',
    this.otpVerified = false,
    this.privacyPublicPassport = false,
    this.authProvider = 'password',
    this.emergencyContact,
    this.homeCity,
    this.accessibilityNeeds = 'none',
  });

  bool get isAuthority =>
      role == 'admin' ||
      role == 'security_officer' ||
      role == 'conservation_officer' ||
      role == 'maintenance_officer';

  UserAccount copyWith({
    String? name,
    String? phone,
    String? preferredLanguage,
    bool? privacyPublicPassport,
    String? emergencyContact,
    String? homeCity,
    String? accessibilityNeeds,
  }) =>
      UserAccount(
        id: id,
        name: name ?? this.name,
        email: email,
        phone: phone ?? this.phone,
        role: role,
        preferredLanguage: preferredLanguage ?? this.preferredLanguage,
        otpVerified: otpVerified,
        privacyPublicPassport: privacyPublicPassport ?? this.privacyPublicPassport,
        authProvider: authProvider,
        emergencyContact: emergencyContact ?? this.emergencyContact,
        homeCity: homeCity ?? this.homeCity,
        accessibilityNeeds: accessibilityNeeds ?? this.accessibilityNeeds,
      );

  factory UserAccount.fromJson(Map<String, dynamic> json) => UserAccount(
        id: json['id']?.toString() ?? '',
        name: json['name']?.toString() ?? 'Visitor',
        email: json['email']?.toString(),
        phone: json['phone']?.toString(),
        role: json['role']?.toString() ?? 'visitor',
        preferredLanguage: json['preferredLanguage']?.toString() ?? 'en',
        otpVerified: json['otpVerified'] == true,
        privacyPublicPassport: json['privacyPublicPassport'] == true,
        authProvider: json['authProvider']?.toString() ?? 'password',
        emergencyContact: json['emergencyContact']?.toString(),
        homeCity: json['homeCity']?.toString(),
        accessibilityNeeds: json['accessibilityNeeds']?.toString() ?? 'none',
      );
}

class UserActivityModel {
  final String id;
  final String title;
  final String category;
  final int durationMin;
  final String preferredPeriod;
  final String? scheduledTime;
  final String? locationName;
  final double? lat;
  final double? lng;
  final String? zoneId;
  final String? assignedTo;
  final String? notes;
  final String status;

  const UserActivityModel({
    required this.id,
    required this.title,
    this.category = 'custom',
    this.durationMin = 30,
    this.preferredPeriod = 'mid_break',
    this.scheduledTime,
    this.locationName,
    this.lat,
    this.lng,
    this.zoneId,
    this.assignedTo,
    this.notes,
    this.status = 'planned',
  });

  UserActivityModel copyWith({String? status, String? title, int? durationMin, String? preferredPeriod}) =>
      UserActivityModel(
        id: id,
        title: title ?? this.title,
        category: category,
        durationMin: durationMin ?? this.durationMin,
        preferredPeriod: preferredPeriod ?? this.preferredPeriod,
        scheduledTime: scheduledTime,
        locationName: locationName,
        lat: lat,
        lng: lng,
        zoneId: zoneId,
        assignedTo: assignedTo,
        notes: notes,
        status: status ?? this.status,
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'title': title,
        'category': category,
        'durationMin': durationMin,
        'preferredPeriod': preferredPeriod,
        if (scheduledTime != null) 'scheduledTime': scheduledTime,
        if (locationName != null) 'locationName': locationName,
        if (lat != null) 'lat': lat,
        if (lng != null) 'lng': lng,
        if (zoneId != null) 'zoneId': zoneId,
        if (assignedTo != null) 'assignedTo': assignedTo,
        if (notes != null) 'notes': notes,
        'status': status,
      };

  factory UserActivityModel.fromJson(Map<String, dynamic> j) => UserActivityModel(
        id: j['id']?.toString() ?? '',
        title: j['title']?.toString() ?? 'Activity',
        category: j['category']?.toString() ?? 'custom',
        durationMin: (j['durationMin'] as num?)?.toInt() ?? 30,
        preferredPeriod: j['preferredPeriod']?.toString() ?? 'mid_break',
        scheduledTime: j['scheduledTime']?.toString(),
        locationName: j['locationName']?.toString(),
        lat: (j['lat'] as num?)?.toDouble(),
        lng: (j['lng'] as num?)?.toDouble(),
        zoneId: j['zoneId']?.toString(),
        assignedTo: j['assignedTo']?.toString(),
        notes: j['notes']?.toString(),
        status: j['status']?.toString() ?? 'planned',
      );
}

class MonumentModel {
  final String id;
  final String name;
  final String nameTa;
  final String city;
  final String region;
  final String descriptionEn;
  final String descriptionTa;
  final String historyEn;
  final String historyTa;
  final String architectureEn;
  final String architectureTa;
  final String accessibilityEn;
  final Map<String, dynamic> weather;
  final List<String> recommendedTimes;
  final List<Map<String, dynamic>> festivals;
  final int entryFeeInr;
  final double lat;
  final double lng;
  final String imageKey;
  final String emergencyPhone;

  const MonumentModel({
    required this.id,
    required this.name,
    required this.nameTa,
    required this.city,
    required this.region,
    required this.descriptionEn,
    required this.descriptionTa,
    required this.historyEn,
    required this.historyTa,
    required this.architectureEn,
    required this.architectureTa,
    required this.accessibilityEn,
    required this.weather,
    required this.recommendedTimes,
    required this.festivals,
    required this.entryFeeInr,
    required this.lat,
    required this.lng,
    required this.imageKey,
    required this.emergencyPhone,
  });

  factory MonumentModel.fromJson(Map<String, dynamic> j) => MonumentModel(
        id: j['id']?.toString() ?? '',
        name: j['name']?.toString() ?? '',
        nameTa: j['nameTa']?.toString() ?? j['name']?.toString() ?? '',
        city: j['city']?.toString() ?? '',
        region: j['region']?.toString() ?? '',
        descriptionEn: j['descriptionEn']?.toString() ?? '',
        descriptionTa: j['descriptionTa']?.toString() ?? '',
        historyEn: j['historyEn']?.toString() ?? '',
        historyTa: j['historyTa']?.toString() ?? '',
        architectureEn: j['architectureEn']?.toString() ?? '',
        architectureTa: j['architectureTa']?.toString() ?? '',
        accessibilityEn: j['accessibilityEn']?.toString() ?? '',
        weather: (j['weather'] as Map?)?.cast<String, dynamic>() ?? {},
        recommendedTimes: (j['recommendedTimes'] as List?)?.map((e) => e.toString()).toList() ?? [],
        festivals: (j['festivals'] as List?)?.map((e) => Map<String, dynamic>.from(e as Map)).toList() ?? [],
        entryFeeInr: (j['entryFeeInr'] as num?)?.toInt() ?? 40,
        lat: (j['lat'] as num?)?.toDouble() ?? 10.7828,
        lng: (j['lng'] as num?)?.toDouble() ?? 79.1318,
        imageKey: j['imageKey']?.toString() ?? 'brihadisvara',
        emergencyPhone: j['emergencyPhone']?.toString() ?? '+911800112202',
      );
}

class ZoneModel {
  final String id;
  final String monumentId;
  final String name;
  final String nameTa;
  final String nodeId;
  final int capacity;
  final int occupancy;
  final double temperatureC;
  final double humidityPct;
  final int co2Ppm;
  final double noiseDb;
  final double vibrationG;
  final int stressScore;
  final int warningThreshold;
  final int criticalThreshold;
  final bool recoveryLocked;
  final int bleMinor;
  final bool sheltered;
  final double coordX;
  final double coordY;
  final double lat;
  final double lng;
  final String? exitGateName;
  final Map<String, dynamic> ancientScience;

  const ZoneModel({
    required this.id,
    required this.monumentId,
    required this.name,
    required this.nameTa,
    required this.nodeId,
    required this.capacity,
    required this.occupancy,
    required this.temperatureC,
    required this.humidityPct,
    required this.co2Ppm,
    required this.noiseDb,
    required this.vibrationG,
    required this.stressScore,
    this.warningThreshold = 75,
    this.criticalThreshold = 85,
    required this.recoveryLocked,
    required this.bleMinor,
    required this.sheltered,
    required this.coordX,
    required this.coordY,
    required this.lat,
    required this.lng,
    this.exitGateName,
    required this.ancientScience,
  });

  String localizedName(String langCode) =>
      langCode == 'ta' && nameTa.isNotEmpty ? nameTa : name;

  factory ZoneModel.fromJson(Map<String, dynamic> j) {
    final coords = (j['coords'] as Map?) ?? {};
    final exit = j['exitGate'] as Map?;
    return ZoneModel(
      id: j['id']?.toString() ?? '',
      monumentId: j['monumentId']?.toString() ?? 'brihad-heritage-01',
      name: j['name']?.toString() ?? '',
      nameTa: j['nameTa']?.toString() ?? j['name']?.toString() ?? '',
      nodeId: j['nodeId']?.toString() ?? '',
      capacity: (j['capacity'] as num?)?.toInt() ?? 50,
      occupancy: (j['occupancy'] as num?)?.toInt() ?? 0,
      temperatureC: (j['temperatureC'] as num?)?.toDouble() ?? 28.0,
      humidityPct: (j['humidityPct'] as num?)?.toDouble() ?? 55.0,
      co2Ppm: (j['co2Ppm'] as num?)?.toInt() ?? 500,
      noiseDb: (j['noiseDb'] as num?)?.toDouble() ?? 55.0,
      vibrationG: (j['vibrationG'] as num?)?.toDouble() ?? 0.02,
      stressScore: (j['stressScore'] as num?)?.toInt() ?? 0,
      warningThreshold: (j['warningThreshold'] as num?)?.toInt() ?? 75,
      criticalThreshold: (j['criticalThreshold'] as num?)?.toInt() ?? 85,
      recoveryLocked: j['recoveryLocked'] == true,
      bleMinor: (j['bleMinor'] as num?)?.toInt() ?? 1,
      sheltered: j['sheltered'] == true,
      coordX: (coords['x'] as num?)?.toDouble() ?? 50.0,
      coordY: (coords['y'] as num?)?.toDouble() ?? 50.0,
      lat: (coords['lat'] as num?)?.toDouble() ?? 10.7828,
      lng: (coords['lng'] as num?)?.toDouble() ?? 79.1318,
      exitGateName: exit?['name']?.toString(),
      ancientScience: (j['ancientScience'] as Map?)?.cast<String, dynamic>() ?? {},
    );
  }
}

class TicketModel {
  final String id;
  final String monumentId;
  final String monumentName;
  final String visitDate;
  final String timeSlot;
  final int visitorCount;
  final String status;
  final String qrToken;

  const TicketModel({
    required this.id,
    required this.monumentId,
    required this.monumentName,
    required this.visitDate,
    required this.timeSlot,
    required this.visitorCount,
    required this.status,
    required this.qrToken,
  });

  factory TicketModel.fromJson(Map<String, dynamic> j) => TicketModel(
        id: j['id']?.toString() ?? '',
        monumentId: j['monumentId']?.toString() ?? '',
        monumentName: j['monumentName']?.toString() ?? j['monumentId']?.toString() ?? '',
        visitDate: j['visitDate']?.toString() ?? '',
        timeSlot: j['timeSlot']?.toString() ?? '',
        visitorCount: (j['visitorCount'] as num?)?.toInt() ?? 1,
        status: j['status']?.toString() ?? 'booked',
        qrToken: j['qrToken']?.toString() ?? '',
      );
}

class NearbyPlaceModel {
  final String id;
  final String name;
  final String category; // tourist | hotel | shop | food
  final String subcategory;
  final double lat;
  final double lng;
  final double? distanceKm;
  final String distanceLabel;
  final int walkMinutes;
  final int autoMinutes;
  final int carMinutes;
  final String address;
  final String? openingHours;
  final String? phone;
  final String description;
  final int ratingScore;
  final bool sheltered;
  final String source;

  const NearbyPlaceModel({
    required this.id,
    required this.name,
    required this.category,
    this.subcategory = '',
    required this.lat,
    required this.lng,
    this.distanceKm,
    this.distanceLabel = '--',
    this.walkMinutes = 5,
    this.autoMinutes = 4,
    this.carMinutes = 4,
    this.address = '',
    this.openingHours,
    this.phone,
    this.description = '',
    this.ratingScore = 50,
    this.sheltered = false,
    this.source = 'osm',
  });

  int travelMinutesForMode(String mode) {
    if (mode == 'walk') return walkMinutes;
    if (mode == 'car') return carMinutes;
    return autoMinutes;
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'category': category,
        'subcategory': subcategory,
        'lat': lat,
        'lng': lng,
        if (distanceKm != null) 'distanceKm': distanceKm,
        'distanceLabel': distanceLabel,
        'walkMinutes': walkMinutes,
        'autoMinutes': autoMinutes,
        'carMinutes': carMinutes,
        'address': address,
        if (openingHours != null) 'openingHours': openingHours,
        if (phone != null) 'phone': phone,
        'description': description,
        'ratingScore': ratingScore,
        'sheltered': sheltered,
        'source': source,
      };

  factory NearbyPlaceModel.fromJson(Map<String, dynamic> j) => NearbyPlaceModel(
        id: j['id']?.toString() ?? '',
        name: j['name']?.toString() ?? 'Place',
        category: j['category']?.toString() ?? 'tourist',
        subcategory: j['subcategory']?.toString() ?? '',
        lat: (j['lat'] as num?)?.toDouble() ?? 0,
        lng: (j['lng'] as num?)?.toDouble() ?? 0,
        distanceKm: (j['distanceKm'] as num?)?.toDouble(),
        distanceLabel: j['distanceLabel']?.toString() ?? '--',
        walkMinutes: (j['walkMinutes'] as num?)?.toInt() ?? 5,
        autoMinutes: (j['autoMinutes'] as num?)?.toInt() ?? 4,
        carMinutes: (j['carMinutes'] as num?)?.toInt() ?? 4,
        address: j['address']?.toString() ?? j['subtitle']?.toString() ?? '',
        openingHours: j['openingHours']?.toString(),
        phone: j['phone']?.toString(),
        description: j['description']?.toString() ?? '',
        ratingScore: (j['ratingScore'] as num?)?.toInt() ?? 50,
        sheltered: j['sheltered'] == true,
        source: j['source']?.toString() ?? 'openstreetmap',
      );
}

class LocationPreferences {
  final List<String> categories;
  final String travelMode; // walk | auto | car
  final String budgetTier; // budget | moderate | premium
  final String pace; // relaxed | balanced | packed
  final double radiusKm;
  final int availableMinutes;
  final String groupType; // solo | family | senior

  const LocationPreferences({
    this.categories = const ['tourist', 'hotel', 'shop', 'food'],
    this.travelMode = 'auto',
    this.budgetTier = 'moderate',
    this.pace = 'balanced',
    this.radiusKm = 5.0,
    this.availableMinutes = 180,
    this.groupType = 'solo',
  });

  LocationPreferences copyWith({
    List<String>? categories,
    String? travelMode,
    String? budgetTier,
    String? pace,
    double? radiusKm,
    int? availableMinutes,
    String? groupType,
  }) =>
      LocationPreferences(
        categories: categories ?? this.categories,
        travelMode: travelMode ?? this.travelMode,
        budgetTier: budgetTier ?? this.budgetTier,
        pace: pace ?? this.pace,
        radiusKm: radiusKm ?? this.radiusKm,
        availableMinutes: availableMinutes ?? this.availableMinutes,
        groupType: groupType ?? this.groupType,
      );

  Map<String, dynamic> toJson() => {
        'categories': categories,
        'travelMode': travelMode,
        'budgetTier': budgetTier,
        'pace': pace,
        'radiusKm': radiusKm,
        'availableMinutes': availableMinutes,
        'groupType': groupType,
      };
}

class HeritageTimelineItem {
  final String year;
  final String event;

  const HeritageTimelineItem({required this.year, required this.event});

  factory HeritageTimelineItem.fromJson(Map<String, dynamic> j) => HeritageTimelineItem(
        year: j['year']?.toString() ?? '',
        event: j['event']?.toString() ?? '',
      );

  Map<String, dynamic> toJson() => {'year': year, 'event': event};
}

class HeritageTranslationModel {
  final String id;
  final String recordId;
  final String lang;
  final String title;
  final String subtitle;
  final String originHistory;
  final List<HeritageTimelineItem> timeline;
  final String architecturalSignificance;
  final String culturalImportance;
  final List<String> interestingFacts;
  final String audioScript;
  final List<String> preservedTerms;
  final String status;

  const HeritageTranslationModel({
    required this.id,
    required this.recordId,
    required this.lang,
    required this.title,
    this.subtitle = '',
    this.originHistory = '',
    this.timeline = const [],
    this.architecturalSignificance = '',
    this.culturalImportance = '',
    this.interestingFacts = const [],
    this.audioScript = '',
    this.preservedTerms = const [],
    this.status = 'approved',
  });

  factory HeritageTranslationModel.fromJson(Map<String, dynamic> j) => HeritageTranslationModel(
        id: j['id']?.toString() ?? '',
        recordId: j['recordId']?.toString() ?? '',
        lang: j['lang']?.toString() ?? 'en',
        title: j['title']?.toString() ?? '',
        subtitle: j['subtitle']?.toString() ?? '',
        originHistory: j['originHistory']?.toString() ?? '',
        timeline: ((j['timeline'] as List?) ?? [])
            .map((e) => HeritageTimelineItem.fromJson(Map<String, dynamic>.from(e as Map)))
            .toList(),
        architecturalSignificance: j['architecturalSignificance']?.toString() ?? '',
        culturalImportance: j['culturalImportance']?.toString() ?? '',
        interestingFacts: ((j['interestingFacts'] as List?) ?? []).map((e) => e.toString()).toList(),
        audioScript: j['audioScript']?.toString() ?? '',
        preservedTerms: ((j['preservedTerms'] as List?) ?? []).map((e) => e.toString()).toList(),
        status: j['status']?.toString() ?? 'approved',
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'recordId': recordId,
        'lang': lang,
        'title': title,
        'subtitle': subtitle,
        'originHistory': originHistory,
        'timeline': timeline.map((e) => e.toJson()).toList(),
        'architecturalSignificance': architecturalSignificance,
        'culturalImportance': culturalImportance,
        'interestingFacts': interestingFacts,
        'audioScript': audioScript,
        'preservedTerms': preservedTerms,
        'status': status,
      };
}

class HeritageQrRecordModel {
  final String id;
  final String qrCode;
  final String? siteId;
  final String category;
  final String city;
  final String region;
  final String era;
  final double? lat;
  final double? lng;
  final List<String> imageUrls;
  final List<Map<String, dynamic>> videoUrls;
  final int scanCount;
  final HeritageTranslationModel? translation;
  final HeritageTranslationModel? originalTranslation;
  final List<HeritageTranslationModel> translations;
  final List<Map<String, dynamic>> relatedSites;

  const HeritageQrRecordModel({
    required this.id,
    required this.qrCode,
    this.siteId,
    this.category = 'heritage_sites',
    this.city = '',
    this.region = '',
    this.era = '',
    this.lat,
    this.lng,
    this.imageUrls = const [],
    this.videoUrls = const [],
    this.scanCount = 0,
    this.translation,
    this.originalTranslation,
    this.translations = const [],
    this.relatedSites = const [],
  });

  HeritageTranslationModel? translationFor(String langCode) {
    final code = langCode.toLowerCase().split('-').first;
    for (final t in translations) {
      if (t.lang == code) return t;
    }
    if (translation?.lang == code) return translation;
    return translation ?? originalTranslation ?? (translations.isNotEmpty ? translations.first : null);
  }

  factory HeritageQrRecordModel.fromJson(Map<String, dynamic> j) => HeritageQrRecordModel(
        id: j['id']?.toString() ?? '',
        qrCode: j['qrCode']?.toString() ?? '',
        siteId: j['siteId']?.toString(),
        category: j['category']?.toString() ?? 'heritage_sites',
        city: j['city']?.toString() ?? '',
        region: j['region']?.toString() ?? '',
        era: j['era']?.toString() ?? '',
        lat: (j['lat'] as num?)?.toDouble(),
        lng: (j['lng'] as num?)?.toDouble(),
        imageUrls: ((j['imageUrls'] as List?) ?? []).map((e) => e.toString()).toList(),
        videoUrls: ((j['videoUrls'] as List?) ?? []).map((e) => Map<String, dynamic>.from(e as Map)).toList(),
        scanCount: (j['scanCount'] as num?)?.toInt() ?? 0,
        translation: j['translation'] is Map
            ? HeritageTranslationModel.fromJson(Map<String, dynamic>.from(j['translation'] as Map))
            : null,
        originalTranslation: j['originalTranslation'] is Map
            ? HeritageTranslationModel.fromJson(Map<String, dynamic>.from(j['originalTranslation'] as Map))
            : null,
        translations: ((j['translations'] as List?) ?? [])
            .map((e) => HeritageTranslationModel.fromJson(Map<String, dynamic>.from(e as Map)))
            .toList(),
        relatedSites: ((j['relatedSites'] as List?) ?? [])
            .map((e) => Map<String, dynamic>.from(e as Map))
            .toList(),
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'qrCode': qrCode,
        'siteId': siteId,
        'category': category,
        'city': city,
        'region': region,
        'era': era,
        'lat': lat,
        'lng': lng,
        'imageUrls': imageUrls,
        'videoUrls': videoUrls,
        'scanCount': scanCount,
        if (translation != null) 'translation': translation!.toJson(),
        if (originalTranslation != null) 'originalTranslation': originalTranslation!.toJson(),
        'translations': translations.map((t) => t.toJson()).toList(),
        'relatedSites': relatedSites,
      };
}
