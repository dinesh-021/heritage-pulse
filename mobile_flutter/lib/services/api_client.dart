import 'dart:convert';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import '../core/constants/api_constants.dart';

class ApiException implements Exception {
  final int statusCode;
  final String code;
  final String message;

  const ApiException(this.statusCode, this.code, this.message);

  @override
  String toString() => message;
}

class ApiClient {
  static const _kAccessKey = 'hp_access_token';
  static const _kRefreshKey = 'hp_refresh_token';
  static const _kServerUrlKey = 'hp_server_url';
  static const _kLangKey = 'hp_preferred_lang';
  static const _kLangChosenKey = 'hp_lang_chosen';

  final FlutterSecureStorage _storage = const FlutterSecureStorage(
    aOptions: AndroidOptions(encryptedSharedPreferences: true),
  );

  String _baseUrl = ApiConstants.defaultPublicUrl;
  String? _accessToken;
  String? _refreshToken;
  String? _adminStepUpToken;
  bool _sessionExpiredFired = false;
  void Function()? onSessionExpired;

  String get baseUrl => _baseUrl;
  String? get accessToken => _accessToken;
  bool get hasSession => _accessToken != null && _accessToken!.isNotEmpty;
  bool get hasAdminStepUp => _adminStepUpToken != null && _adminStepUpToken!.isNotEmpty;

  Future<void> init() async {
    try {
      final savedUrl = await _storage.read(key: _kServerUrlKey);
      if (savedUrl != null &&
          savedUrl.isNotEmpty &&
          !savedUrl.contains('.lhr.life') &&
          !savedUrl.contains('.trycloudflare.com')) {
        _baseUrl = savedUrl;
      }
      _accessToken = await _storage.read(key: _kAccessKey);
      _refreshToken = await _storage.read(key: _kRefreshKey);
    } catch (_) {}
  }

  Future<void> setBaseUrl(String rawUrl) async {
    var clean = rawUrl.trim().replaceAll(RegExp(r'/+$'), '');
    if (clean.isNotEmpty && !clean.startsWith('http://') && !clean.startsWith('https://')) {
      clean = 'https://$clean';
    }
    _baseUrl = clean.isEmpty ? ApiConstants.defaultPublicUrl : clean;
    await _storage.write(key: _kServerUrlKey, value: _baseUrl);
  }

  Future<void> saveTokens(String access, String refresh) async {
    _accessToken = access;
    _refreshToken = refresh;
    _sessionExpiredFired = false;
    try {
      await _storage.write(key: _kAccessKey, value: access);
      await _storage.write(key: _kRefreshKey, value: refresh);
    } catch (_) {}
  }

  Future<void> clearTokens() async {
    _accessToken = null;
    _refreshToken = null;
    _adminStepUpToken = null;
    try {
      await _storage.delete(key: _kAccessKey);
      await _storage.delete(key: _kRefreshKey);
    } catch (_) {}
  }

  Future<void> setAdminStepUpToken(String? token) async {
    _adminStepUpToken = token;
  }

  Future<String?> getSavedLanguage() async {
    try {
      return await _storage.read(key: _kLangKey);
    } catch (_) {
      return null;
    }
  }

  Future<bool> hasChosenLanguage() async {
    try {
      return (await _storage.read(key: _kLangChosenKey)) == 'true';
    } catch (_) {
      return false;
    }
  }

  Future<void> savePreferredLanguage(String lang, {bool markChosen = true}) async {
    try {
      await _storage.write(key: _kLangKey, value: lang);
      if (markChosen) await _storage.write(key: _kLangChosenKey, value: 'true');
    } catch (_) {}
  }

  Uri _uri(String path) => Uri.parse('$_baseUrl${path.startsWith('/') ? path : '/$path'}');

  String wsUri() {
    final u = Uri.parse(_baseUrl);
    final scheme = u.scheme == 'https' ? 'wss' : 'ws';
    final portPart = u.hasPort ? ':${u.port}' : '';
    return '$scheme://${u.host}$portPart/ws';
  }

  Future<Map<String, dynamic>> request(
    String method,
    String path, {
    Map<String, dynamic>? body,
    bool auth = false,
    bool retryOn401 = true,
    Duration timeout = const Duration(seconds: 8),
  }) async {
    final headers = <String, String>{'Content-Type': 'application/json'};
    if (auth && _accessToken != null) {
      headers['Authorization'] = 'Bearer $_accessToken';
    }
    if (auth && _adminStepUpToken != null) {
      headers['X-HP-Admin-StepUp'] = _adminStepUpToken!;
    }

    late http.Response res;
    final uri = _uri(path);
    final encoded = body != null ? jsonEncode(body) : null;

    switch (method.toUpperCase()) {
      case 'GET':
        res = await http.get(uri, headers: headers).timeout(timeout);
        break;
      case 'POST':
        res = await http.post(uri, headers: headers, body: encoded).timeout(timeout);
        break;
      case 'PATCH':
        res = await http.patch(uri, headers: headers, body: encoded).timeout(timeout);
        break;
      case 'PUT':
        res = await http.put(uri, headers: headers, body: encoded).timeout(timeout);
        break;
      case 'DELETE':
        res = await http.delete(uri, headers: headers).timeout(timeout);
        break;
      default:
        throw ApiException(500, 'HP_ERR_METHOD', 'Unsupported HTTP method $method');
    }

    if (res.statusCode == 401 && auth && retryOn401 && _refreshToken != null) {
      final refreshed = await _tryRefresh();
      if (refreshed) {
        return request(method, path, body: body, auth: auth, retryOn401: false);
      }
      await clearTokens();
      if (!_sessionExpiredFired) {
        _sessionExpiredFired = true;
        onSessionExpired?.call();
      }
    }

    final decoded = res.body.isNotEmpty ? jsonDecode(res.body) : <String, dynamic>{};
    if (res.statusCode >= 200 && res.statusCode < 300) {
      return Map<String, dynamic>.from(decoded as Map);
    }

    final errMap = (decoded is Map ? decoded['error'] : null) as Map?;
    throw ApiException(
      res.statusCode,
      errMap?['code']?.toString() ?? 'HP_ERR_HTTP',
      errMap?['message']?.toString() ?? 'Request failed (${res.statusCode})',
    );
  }

  Future<String> requestRaw(String path, {bool auth = true}) async {
    final headers = <String, String>{};
    if (auth && _accessToken != null) {
      headers['Authorization'] = 'Bearer $_accessToken';
    }
    final res = await http.get(_uri(path), headers: headers).timeout(const Duration(seconds: 8));
    if (res.statusCode >= 200 && res.statusCode < 300) {
      return res.body;
    }
    throw ApiException(res.statusCode, 'HP_ERR_EXPORT', 'Export failed (${res.statusCode})');
  }

  Future<bool> _tryRefresh() async {
    try {
      final res = await http
          .post(
            _uri('/api/auth/refresh'),
            headers: {'Content-Type': 'application/json'},
            body: jsonEncode({'refreshToken': _refreshToken}),
          )
          .timeout(const Duration(seconds: 5));
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body) as Map<String, dynamic>;
        await saveTokens(data['accessToken'] as String, data['refreshToken'] as String);
        return true;
      }
    } catch (_) {}
    return false;
  }

  Future<Map<String, dynamic>> health() => request('GET', '/api/health');
  Future<Map<String, dynamic>> demoInfo() => request('GET', '/api/demo/info');
  Future<Map<String, dynamic>> getState() => request('GET', '/api/state');
  Future<Map<String, dynamic>> getMonuments({String query = ''}) =>
      request('GET', '/api/monuments${query.isNotEmpty ? '?q=${Uri.encodeQueryComponent(query)}' : ''}');
  Future<Map<String, dynamic>> getOfflinePack() => request('GET', '/api/offline-pack');

  Future<Map<String, dynamic>> login(String identifier, String password, {String portal = 'visitor'}) =>
      request('POST', '/api/auth/login', body: {'identifier': identifier, 'password': password, 'portal': portal});

  Future<Map<String, dynamic>> authProviders() =>
      request('GET', '/api/auth/providers');

  Future<Map<String, dynamic>> loginWithGoogle({
    String? idToken,
    String? accessToken,
    String portal = 'visitor',
    String? demoGoogleEmail,
    String? demoGoogleName,
  }) =>
      request('POST', '/api/auth/google', body: {
        if (idToken != null) 'idToken': idToken,
        if (accessToken != null) 'accessToken': accessToken,
        'portal': portal,
        if (demoGoogleEmail != null) 'demoGoogleEmail': demoGoogleEmail,
        if (demoGoogleName != null) 'demoGoogleName': demoGoogleName,
      });

  Future<Map<String, dynamic>> requestAdminChallenge() =>
      request('POST', '/api/auth/admin-challenge', auth: true);

  Future<Map<String, dynamic>> verifyAdminStepUp({String? otpCode, String? securityPin}) async {
    final res = await request('POST', '/api/auth/admin-stepup', auth: true, body: {
      if (otpCode != null && otpCode.isNotEmpty) 'otpCode': otpCode,
      if (securityPin != null && securityPin.isNotEmpty) 'securityPin': securityPin,
    });
    _adminStepUpToken = res['adminStepUpToken']?.toString();
    return res;
  }

  Future<Map<String, dynamic>> revokeSessions() =>
      request('POST', '/api/auth/revoke-sessions', auth: true);

  Future<Map<String, dynamic>> getVisitorDecisions({
    double? lat,
    double? lng,
    int? localHour,
    int? localMinute,
    int? availableMinutes,
    String? locationLabel,
    List<Map<String, dynamic>>? activities,
  }) {
    final hasCtx = lat != null || localHour != null || availableMinutes != null || (activities != null && activities.isNotEmpty);
    if (!hasCtx) return request('GET', '/api/decisions/live', auth: hasSession);
    return request('POST', '/api/decisions/live', auth: hasSession, body: {
      if (lat != null) 'lat': lat,
      if (lng != null) 'lng': lng,
      if (localHour != null) 'localHour': localHour,
      if (localMinute != null) 'localMinute': localMinute,
      if (availableMinutes != null) 'availableMinutes': availableMinutes,
      if (locationLabel != null) 'locationLabel': locationLabel,
      if (activities != null) 'activities': activities,
    });
  }

  Future<Map<String, dynamic>> getActivities({bool all = false}) =>
      request('GET', '/api/activities${all ? '?all=true' : ''}', auth: true);

  Future<Map<String, dynamic>> createActivity(Map<String, dynamic> payload) =>
      request('POST', '/api/activities', auth: true, body: payload);

  Future<Map<String, dynamic>> updateActivity(String id, Map<String, dynamic> payload) =>
      request('PATCH', '/api/activities/${Uri.encodeComponent(id)}', auth: true, body: payload);

  Future<Map<String, dynamic>> deleteActivity(String id) =>
      request('DELETE', '/api/activities/${Uri.encodeComponent(id)}', auth: true);

  Future<Map<String, dynamic>> reverseGeocode(double lat, double lng) =>
      request('GET', '/api/places/reverse?lat=$lat&lng=$lng', timeout: const Duration(seconds: 9));

  Future<Map<String, dynamic>> searchPlaceText(String query, {double? lat, double? lng}) {
    final loc = (lat != null && lng != null) ? '&lat=$lat&lng=$lng' : '';
    return request('GET', '/api/places/geocode?q=${Uri.encodeQueryComponent(query)}$loc', timeout: const Duration(seconds: 10));
  }

  Future<Map<String, dynamic>> discoverNearbyPlaces({
    required double lat,
    required double lng,
    double radiusKm = 5.0,
    int? localHour,
  }) =>
      request(
        'GET',
        '/api/places/nearby?lat=$lat&lng=$lng&radiusKm=$radiusKm${localHour != null ? '&localHour=$localHour' : ''}',
        timeout: const Duration(seconds: 16),
      );

  Future<Map<String, dynamic>> getRoadRoute({
    required double fromLat,
    required double fromLng,
    required double toLat,
    required double toLng,
    String mode = 'auto',
    int? localHour,
  }) =>
      request(
        'GET',
        '/api/places/route?fromLat=$fromLat&fromLng=$fromLng&toLat=$toLat&toLng=$toLng&mode=$mode${localHour != null ? '&localHour=$localHour' : ''}',
        timeout: const Duration(seconds: 9),
      );

  Future<Map<String, dynamic>> runAiMapDecision({
    required double lat,
    required double lng,
    required String locationName,
    required int localHour,
    required int localMinute,
    required Map<String, dynamic> preferences,
    required List<Map<String, dynamic>> places,
    List<Map<String, dynamic>>? activities,
    String? userQuestion,
  }) =>
      request(
        'POST',
        '/api/ai/map-decision',
        auth: hasSession,
        timeout: const Duration(seconds: 18),
        body: {
          'lat': lat,
          'lng': lng,
          'locationName': locationName,
          'localHour': localHour,
          'localMinute': localMinute,
          'preferences': preferences,
          'places': places,
          if (activities != null) 'activities': activities,
          if (userQuestion != null && userQuestion.trim().isNotEmpty) 'userQuestion': userQuestion.trim(),
        },
      );

  Future<Map<String, dynamic>> getAdminDecisions() =>
      request('GET', '/api/admin/decisions', auth: true);

  Future<Map<String, dynamic>> applyAdminDecision(Map<String, dynamic> decision) =>
      request('POST', '/api/admin/decisions/apply', auth: true, body: {
        'decisionId': decision['id'],
        'actionType': decision['actionType'],
        'actionPayload': decision['actionPayload'] ?? {},
      });

  Future<Map<String, dynamic>> getSecurityPosture() =>
      request('GET', '/api/admin/security-posture', auth: true);

  Future<Map<String, dynamic>> register(String name, String identifier, String password, String lang) {
    final isEmail = identifier.contains('@');
    return request('POST', '/api/auth/register', body: {
      'name': name,
      if (isEmail) 'email': identifier else 'phone': identifier,
      'password': password,
      'preferredLanguage': lang,
    });
  }

  Future<Map<String, dynamic>> verifyOtp(String identifier, String code) =>
      request('POST', '/api/auth/verify-otp', body: {'identifier': identifier, 'code': code});

  Future<Map<String, dynamic>> forgotPassword(String identifier) =>
      request('POST', '/api/auth/forgot-password', body: {'identifier': identifier});

  Future<Map<String, dynamic>> resetPassword(String identifier, String code, String newPassword) =>
      request('POST', '/api/auth/reset-password',
          body: {'identifier': identifier, 'code': code, 'newPassword': newPassword});

  Future<Map<String, dynamic>> me() => request('GET', '/api/auth/me', auth: true);
  Future<Map<String, dynamic>> updateProfile({
    String? name,
    String? phone,
    String? preferredLanguage,
    bool? privacyPublicPassport,
    String? emergencyContact,
    String? homeCity,
    String? accessibilityNeeds,
  }) =>
      request('PATCH', '/api/auth/profile', auth: true, body: {
        if (name != null) 'name': name,
        if (phone != null) 'phone': phone,
        if (preferredLanguage != null) 'preferredLanguage': preferredLanguage,
        if (privacyPublicPassport != null) 'privacyPublicPassport': privacyPublicPassport,
        if (emergencyContact != null) 'emergencyContact': emergencyContact,
        if (homeCity != null) 'homeCity': homeCity,
        if (accessibilityNeeds != null) 'accessibilityNeeds': accessibilityNeeds,
      });

  Future<Map<String, dynamic>> updatePreferences({String? preferredLanguage, bool? privacyPublicPassport}) =>
      updateProfile(preferredLanguage: preferredLanguage, privacyPublicPassport: privacyPublicPassport);

  Future<Map<String, dynamic>> getLanguages() =>
      request('GET', '/api/languages');

  Future<Map<String, dynamic>> listHeritageQr({String lang = 'en', String q = '', String category = 'all'}) =>
      request('GET', '/api/heritage-qr?lang=${Uri.encodeQueryComponent(lang)}&q=${Uri.encodeQueryComponent(q)}&category=${Uri.encodeQueryComponent(category)}');

  Future<Map<String, dynamic>> scanHeritageQr(String code, {String lang = 'en', String source = 'camera'}) =>
      request(
        'GET',
        '/api/heritage-qr/scan?code=${Uri.encodeQueryComponent(code)}&lang=${Uri.encodeQueryComponent(lang)}&source=${Uri.encodeQueryComponent(source)}',
        auth: hasSession,
      );

  Future<Map<String, dynamic>> translateHeritageQr(String recordId, String targetLang) =>
      request('POST', '/api/heritage-qr/translate', auth: hasSession, timeout: const Duration(seconds: 15), body: {
        'recordId': recordId,
        'targetLang': targetLang,
      });

  Future<Map<String, dynamic>> createHeritageQr(Map<String, dynamic> payload) =>
      request('POST', '/api/admin/heritage-qr', auth: true, body: payload);

  Future<Map<String, dynamic>> updateHeritageQrMeta(String recordId, Map<String, dynamic> payload) =>
      request('PATCH', '/api/admin/heritage-qr/${Uri.encodeComponent(recordId)}', auth: true, body: payload);

  Future<Map<String, dynamic>> upsertHeritageTranslation(String recordId, String lang, Map<String, dynamic> payload) =>
      request('PUT', '/api/admin/heritage-qr/${Uri.encodeComponent(recordId)}/translations/${Uri.encodeComponent(lang)}', auth: true, body: payload);

  Future<Map<String, dynamic>> getHeritageQrAnalytics() =>
      request('GET', '/api/admin/heritage-qr/analytics', auth: true);

  Future<void> logout() async {
    try {
      await request('POST', '/api/auth/logout', body: {'refreshToken': _refreshToken}, auth: false);
    } catch (_) {}
    await clearTokens();
  }
}
