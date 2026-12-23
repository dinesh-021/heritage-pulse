import 'dart:convert';
import 'package:http/http.dart' as http;
import '../core/constants/api_constants.dart';
import 'offline_db.dart';

/// 100% Pure-Software Offline Wi-Fi Router Relay.
/// Connects the mobile app directly to an ordinary local Wi-Fi router gateway / LAN PC server
/// (no internet connection and zero custom microcontroller/BLE hardware required) so emergency SOS
/// requests and damage reports can be delivered on-site over local Wi-Fi.
class WifiRouterService {
  static const _prefKey = 'wifi_router_url';

  static String normalizeRouterUrl(String raw) {
    var clean = raw.trim().replaceAll(RegExp(r'/+$'), '');
    if (clean.isEmpty) return ApiConstants.defaultWifiRouterUrl;
    if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
      clean = 'http://$clean';
    }
    final uri = Uri.tryParse(clean);
    if (uri != null && !uri.hasPort && !clean.contains(':4000')) {
      clean = '$clean:4000';
    }
    return clean;
  }

  static Future<String> loadSavedRouterUrl() async {
    final saved = await OfflineDatabase.getPref(_prefKey);
    if (saved != null && saved.trim().isNotEmpty) {
      return normalizeRouterUrl(saved);
    }
    return ApiConstants.defaultWifiRouterUrl;
  }

  static Future<void> saveRouterUrl(String raw) async {
    await OfflineDatabase.setPref(_prefKey, normalizeRouterUrl(raw));
  }

  /// Checks whether the configured Wi-Fi router LAN HeritagePulse server responds on `/api/health`.
  static Future<({bool online, String? activeUrl, String message})> probeRouterGateway({
    String? preferredUrl,
    bool autoScanCommon = false,
  }) async {
    final primary = normalizeRouterUrl(preferredUrl ?? await loadSavedRouterUrl());
    final candidates = <String>[
      primary,
      if (autoScanCommon) ...ApiConstants.commonWifiRouterUrls.where((u) => u != primary),
    ];

    for (final base in candidates) {
      try {
        final resp = await http
            .get(Uri.parse('$base/api/health'))
            .timeout(const Duration(milliseconds: 1800));
        if (resp.statusCode >= 200 && resp.statusCode < 300) {
          await saveRouterUrl(base);
          return (
            online: true,
            activeUrl: base,
            message: 'Offline Wi-Fi Router Relay active at $base (No internet needed)',
          );
        }
      } catch (_) {}
    }

    return (
      online: false,
      activeUrl: null,
      message: 'No local Wi-Fi router server at $primary. Connect to site Wi-Fi or enter Router IP.',
    );
  }

  /// Relays an offline SOS or Damage Report payload directly over the local Wi-Fi router LAN.
  static Future<({bool delivered, String? routerUrl, Map<String, dynamic>? response})> relayPost({
    required String path,
    required Map<String, dynamic> body,
    String? preferredUrl,
    String? accessToken,
    bool tryAutoScan = true,
  }) async {
    final saved = normalizeRouterUrl(preferredUrl ?? await loadSavedRouterUrl());
    final targets = <String>[
      saved,
      if (tryAutoScan) ...ApiConstants.commonWifiRouterUrls.where((u) => u != saved),
    ];

    for (final base in targets) {
      try {
        final headers = <String, String>{
          'Content-Type': 'application/json',
          if (accessToken != null && accessToken.isNotEmpty) 'Authorization': 'Bearer $accessToken',
        };
        final resp = await http
            .post(
              Uri.parse('$base$path'),
              headers: headers,
              body: jsonEncode(body),
            )
            .timeout(const Duration(seconds: 4));
        if (resp.statusCode >= 200 && resp.statusCode < 300) {
          await saveRouterUrl(base);
          Map<String, dynamic>? parsed;
          try {
            parsed = jsonDecode(resp.body) as Map<String, dynamic>;
          } catch (_) {}
          return (delivered: true, routerUrl: base, response: parsed);
        }
      } catch (_) {}
    }

    return (delivered: false, routerUrl: null, response: null);
  }
}
