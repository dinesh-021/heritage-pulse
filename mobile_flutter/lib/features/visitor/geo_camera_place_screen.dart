import 'dart:convert';
import 'dart:math' as math;
import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../core/theme/app_theme.dart';
import '../../models/models.dart';
import '../../services/app_state.dart';
import '../../services/tts_service.dart';
import 'heritage_detail_screen.dart';

/// Kid-friendly Geo-Camera Place Analyzer:
/// Opens the camera with live GPS geo-tag coordinates, sends photo + geo-tag
/// to backend Vision/Geo AI, and displays complete history, architecture,
/// fun facts, visitor tips & audio read-aloud for the photographed place.
class GeoCameraPlaceScreen extends StatefulWidget {
  final bool autoLaunchCamera;

  const GeoCameraPlaceScreen({super.key, this.autoLaunchCamera = true});

  @override
  State<GeoCameraPlaceScreen> createState() => _GeoCameraPlaceScreenState();
}

class _GeoCameraPlaceScreenState extends State<GeoCameraPlaceScreen> {
  final _picker = ImagePicker();
  Uint8List? _photoBytes;
  double? _lat;
  double? _lng;
  String _gpsStatus = 'Reading GPS location...';
  DateTime? _capturedAt;
  bool _analyzing = false;
  bool _speaking = false;
  String? _errorMsg;
  Map<String, dynamic>? _result;

  @override
  void initState() {
    super.initState();
    _resolveGps().then((_) {
      if (widget.autoLaunchCamera && mounted && _photoBytes == null) {
        _captureAndAnalyze(ImageSource.camera);
      }
    });
  }

  @override
  void dispose() {
    NativeTtsService.stop();
    super.dispose();
  }

  Future<void> _resolveGps() async {
    try {
      final enabled = await Geolocator.isLocationServiceEnabled();
      if (!enabled) {
        if (mounted) setState(() => _gpsStatus = 'Location GPS off — tap to retry or pick photo');
        return;
      }
      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) {
        perm = await Geolocator.requestPermission();
      }
      if (perm == LocationPermission.denied || perm == LocationPermission.deniedForever) {
        if (mounted) setState(() => _gpsStatus = 'Location permission needed for exact geo-tag');
        return;
      }
      final last = await Geolocator.getLastKnownPosition();
      if (last != null && mounted && _lat == null) {
        setState(() {
          _lat = last.latitude;
          _lng = last.longitude;
          _gpsStatus = '${last.latitude.toStringAsFixed(5)}° N, ${last.longitude.toStringAsFixed(5)}° E';
        });
      }
      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 7)),
      );
      if (mounted) {
        setState(() {
          _lat = pos.latitude;
          _lng = pos.longitude;
          _gpsStatus = '${pos.latitude.toStringAsFixed(5)}° N, ${pos.longitude.toStringAsFixed(5)}° E';
        });
      }
    } catch (_) {
      if (mounted && _lat == null) {
        setState(() => _gpsStatus = 'GPS signal unavailable indoors — camera still works');
      }
    }
  }

  Future<void> _captureAndAnalyze(ImageSource source) async {
    setState(() {
      _errorMsg = null;
    });
    try {
      final XFile? file = await _picker.pickImage(
        source: source,
        imageQuality: 72,
        maxWidth: 1280,
      );
      if (file == null) return;
      final bytes = await file.readAsBytes();
      if (!mounted) return;
      setState(() {
        _photoBytes = bytes;
        _capturedAt = DateTime.now();
        _analyzing = true;
      });
      await _resolveGps();
      await _analyzePlace(photoBytes: bytes);
    } catch (e) {
      if (mounted) {
        setState(() {
          _analyzing = false;
          _errorMsg = 'Camera unavailable: $e';
        });
      }
    }
  }

  Future<void> _analyzeCurrentGpsSpot() async {
    setState(() {
      _errorMsg = null;
      _analyzing = true;
      _capturedAt = DateTime.now();
    });
    await _resolveGps();
    await _analyzePlace(photoBytes: _photoBytes);
  }

  Future<void> _analyzePlace({Uint8List? photoBytes}) async {
    final app = context.read<AppState>();
    setState(() {
      _analyzing = true;
      _errorMsg = null;
    });

    try {
      final res = await app.api.request('POST', '/api/ai/analyze-place', body: {
        if (photoBytes != null && photoBytes.isNotEmpty) 'imageBase64': base64Encode(photoBytes),
        if (_lat != null) 'lat': _lat,
        if (_lng != null) 'lng': _lng,
        'locationHint': _gpsStatus,
        'language': app.language,
      });
      if (mounted) {
        setState(() {
          _result = res;
          _analyzing = false;
        });
      }
    } catch (_) {
      // Offline graceful fallback matching closest monument in local cache
      MonumentModel? nearest;
      double bestKm = 999999;
      if (_lat != null && _lng != null) {
        for (final m in app.monuments) {
          final d = _haversineKm(_lat!, _lng!, m.lat, m.lng);
          if (d < bestKm) {
            bestKm = d;
            nearest = m;
          }
        }
      }
      nearest ??= app.monuments.isNotEmpty ? app.monuments.first : null;
      if (mounted) {
        setState(() {
          _analyzing = false;
          if (nearest != null) {
            _result = {
              'placeName': nearest.name,
              'subtitle': '${nearest.city} · Offline Cache Match',
              'era': nearest.region,
              'category': 'Saved Heritage Monument',
              'city': nearest.city,
              'geoTag': {
                'lat': _lat ?? nearest.lat,
                'lng': _lng ?? nearest.lng,
                'formattedCoords': _lat != null && _lng != null
                    ? '${_lat!.toStringAsFixed(5)}°, ${_lng!.toStringAsFixed(5)}°'
                    : '${nearest.lat.toStringAsFixed(4)}°, ${nearest.lng.toStringAsFixed(4)}°',
                'address': _gpsStatus,
              },
              'visualSummary': 'Captured offline. Connect to the internet to run live Cloudflare Vision & OpenStreetMap identification for your exact street or monument.',
              'history': nearest.historyEn,
              'architecture': nearest.architectureEn,
              'culturalSignificance': nearest.descriptionEn,
              'funFacts': [
                'GPS geo-tag saved cleanly with your photo.',
                'Entry fee reference: ₹${nearest.entryFeeInr}.',
              ],
              'visitorTips': [
                nearest.accessibilityEn.isNotEmpty ? nearest.accessibilityEn : 'Ask gate staff for step-free entry ramps.',
              ],
              'audioScript': '${nearest.name}, ${nearest.city}. ${nearest.historyEn}',
              'source': 'offline_cache',
            };
          } else {
            _errorMsg = 'Offline — please reconnect to identify this place.';
          }
        });
      }
    }
  }

  double _haversineKm(double lat1, double lng1, double lat2, double lng2) {
    const r = 6371.0;
    final dLat = (lat2 - lat1) * math.pi / 180;
    final dLng = (lng2 - lng1) * math.pi / 180;
    final a = math.sin(dLat / 2) * math.sin(dLat / 2) +
        math.cos(lat1 * math.pi / 180) * math.cos(lat2 * math.pi / 180) * math.sin(dLng / 2) * math.sin(dLng / 2);
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a));
  }

  Future<void> _toggleAudio(String script, String lang) async {
    if (_speaking) {
      await NativeTtsService.stop();
      if (mounted) setState(() => _speaking = false);
      return;
    }
    setState(() => _speaking = true);
    final ok = await NativeTtsService.speak(script, langCode: lang);
    if (!ok && mounted) {
      setState(() => _speaking = false);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Audio speaker busy on this device; read summary below.')),
      );
    }
  }

  Future<void> _openGoogleMaps(double? lat, double? lng) async {
    final targetLat = lat ?? _lat;
    final targetLng = lng ?? _lng;
    if (targetLat == null || targetLng == null) return;
    final uri = Uri.parse('https://www.google.com/maps/search/?api=1&query=$targetLat,$targetLng');
    await launchUrl(uri, mode: LaunchMode.externalApplication);
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    final geoTag = (_result?['geoTag'] as Map?)?.cast<String, dynamic>();
    final funFacts = (_result?['funFacts'] as List?)?.map((e) => e.toString()).toList() ?? [];
    final tips = (_result?['visitorTips'] as List?)?.map((e) => e.toString()).toList() ?? [];
    final nearby = (_result?['nearbyLandmarks'] as List?)?.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() ?? [];
    final matchedQr = _result?['matchedQrCode']?.toString();
    final matchedRecord = matchedQr != null
        ? app.heritageQrRecords.where((r) => r.qrCode.toUpperCase() == matchedQr.toUpperCase()).firstOrNull
        : null;

    return Theme(
      data: AppTheme.visitorTheme(),
      child: Scaffold(
        backgroundColor: HeritagePalette.ivoryBg,
        appBar: AppBar(
          backgroundColor: Colors.white,
          foregroundColor: HeritagePalette.ytText,
          title: const Text('Geo-Camera Place Finder', style: TextStyle(fontSize: 16.5, fontWeight: FontWeight.w700)),
          bottom: PreferredSize(
            preferredSize: const Size.fromHeight(1),
            child: Container(height: 1, color: HeritagePalette.stoneBorder),
          ),
        ),
        body: ListView(
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 28),
          children: [
            // GPS Geo-Tag Status Pill
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              decoration: BoxDecoration(
                color: HeritagePalette.pastelSky,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: HeritagePalette.stoneBorder),
              ),
              child: Row(
                children: [
                  const Icon(Icons.my_location, size: 18, color: HeritagePalette.gmapBlue),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('LIVE GPS GEO-TAG', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: HeritagePalette.gmapBlue, letterSpacing: 0.7)),
                        Text(_gpsStatus, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: HeritagePalette.ytText)),
                      ],
                    ),
                  ),
                  TextButton(
                    onPressed: _resolveGps,
                    child: const Text('Refresh', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),

            // Photo Frame with Geo-Tag Stamp Overlay
            Card(
              clipBehavior: Clip.antiAlias,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (_photoBytes != null)
                    Stack(
                      children: [
                        Image.memory(_photoBytes!, height: 225, width: double.infinity, fit: BoxFit.cover),
                        Positioned(
                          left: 10,
                          right: 10,
                          bottom: 10,
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                            decoration: BoxDecoration(
                              color: Colors.black.withValues(alpha: 0.72),
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: Row(
                              children: [
                                const Icon(Icons.location_on, color: Color(0xFFF6EFE0), size: 15),
                                const SizedBox(width: 6),
                                Expanded(
                                  child: Text(
                                    '${geoTag?['address'] ?? _gpsStatus}'
                                    '${_capturedAt != null ? ' · ${_capturedAt!.hour.toString().padLeft(2, '0')}:${_capturedAt!.minute.toString().padLeft(2, '0')}' : ''}',
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w600),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    )
                  else
                    Container(
                      height: 180,
                      color: HeritagePalette.pastelHeroCream,
                      padding: const EdgeInsets.all(20),
                      child: const Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          CircleAvatar(
                            radius: 30,
                            backgroundColor: HeritagePalette.royalNavy,
                            child: Icon(Icons.photo_camera_outlined, color: Colors.white, size: 28),
                          ),
                          SizedBox(height: 12),
                          Text(
                            'Snap any temple, street landmark or monument!',
                            textAlign: TextAlign.center,
                            style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w700, color: HeritagePalette.royalNavy),
                          ),
                          SizedBox(height: 4),
                          Text(
                            'Geo-tag + AI reads what you photographed and explains full history.',
                            textAlign: TextAlign.center,
                            style: TextStyle(fontSize: 12, color: HeritagePalette.ytMuted),
                          ),
                        ],
                      ),
                    ),
                  Padding(
                    padding: const EdgeInsets.all(12),
                    child: Column(
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: FilledButton.icon(
                                style: FilledButton.styleFrom(
                                  backgroundColor: HeritagePalette.royalNavy,
                                  foregroundColor: Colors.white,
                                  padding: const EdgeInsets.symmetric(vertical: 12),
                                ),
                                onPressed: _analyzing ? null : () => _captureAndAnalyze(ImageSource.camera),
                                icon: const Icon(Icons.camera_alt_outlined, size: 18),
                                label: Text(_photoBytes == null ? 'Open Camera' : 'Retake Photo'),
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: OutlinedButton.icon(
                                style: OutlinedButton.styleFrom(
                                  padding: const EdgeInsets.symmetric(vertical: 12),
                                ),
                                onPressed: _analyzing ? null : () => _captureAndAnalyze(ImageSource.gallery),
                                icon: const Icon(Icons.photo_library_outlined, size: 18),
                                label: const Text('Gallery'),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        SizedBox(
                          width: double.infinity,
                          child: TextButton.icon(
                            onPressed: _analyzing ? null : _analyzeCurrentGpsSpot,
                            icon: const Icon(Icons.explore_outlined, size: 17),
                            label: const Text('Identify Where I Am Standing (GPS Only)'),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),

            if (_analyzing) ...[
              const SizedBox(height: 16),
              const Card(
                child: Padding(
                  padding: EdgeInsets.all(20),
                  child: Row(
                    children: [
                      SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5)),
                      SizedBox(width: 14),
                      Expanded(
                        child: Text(
                          'Analyzing camera image & GPS geo-tag for full history details...',
                          style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: HeritagePalette.ytText),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],

            if (_errorMsg != null) ...[
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: const Color(0xFFFDF1EF),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: HeritagePalette.crimson.withValues(alpha: 0.45)),
                ),
                child: Text(_errorMsg!, style: const TextStyle(color: HeritagePalette.crimson, fontSize: 12.5)),
              ),
            ],

            if (_result != null && !_analyzing) ...[
              const SizedBox(height: 14),
              // Main Place Details Card
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Wrap(
                        spacing: 8,
                        runSpacing: 6,
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                            decoration: BoxDecoration(
                              color: HeritagePalette.antiqueGoldLight,
                              borderRadius: BorderRadius.circular(20),
                              border: Border.all(color: HeritagePalette.antiqueGold),
                            ),
                            child: Text(
                              _result!['category']?.toString() ?? 'Geo-Tagged Landmark',
                              style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: HeritagePalette.royalNavy),
                            ),
                          ),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                            decoration: BoxDecoration(
                              color: _result!['visionAnalyzed'] == true ? HeritagePalette.pastelSage : HeritagePalette.pastelSky,
                              borderRadius: BorderRadius.circular(20),
                            ),
                            child: Text(
                              _result!['visionAnalyzed'] == true ? 'Camera Vision + GPS' : 'GPS AI Guide',
                              style: TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w700,
                                color: _result!['visionAnalyzed'] == true ? HeritagePalette.forestGreen : HeritagePalette.gmapBlue,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 10),
                      Text(
                        _result!['placeName']?.toString() ?? 'Heritage Place',
                        style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w800, color: HeritagePalette.royalNavy),
                      ),
                      const SizedBox(height: 3),
                      Text(
                        '${_result!['city'] ?? ''} · ${_result!['era'] ?? ''}',
                        style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: HeritagePalette.antiqueGold),
                      ),
                      if (geoTag != null) ...[
                        const SizedBox(height: 6),
                        Text(
                          'Geo-Tag: ${geoTag['formattedCoords'] ?? ''} · ${geoTag['address'] ?? ''}',
                          style: const TextStyle(fontSize: 11.5, color: HeritagePalette.ytMuted),
                        ),
                      ],
                      const SizedBox(height: 12),
                      Row(
                        children: [
                          Expanded(
                            child: FilledButton.icon(
                              style: FilledButton.styleFrom(
                                backgroundColor: _speaking ? HeritagePalette.crimson : HeritagePalette.royalNavy,
                                foregroundColor: Colors.white,
                              ),
                              onPressed: () => _toggleAudio(_result!['audioScript']?.toString() ?? '', app.language),
                              icon: Icon(_speaking ? Icons.stop : Icons.volume_up_outlined, size: 18),
                              label: Text(_speaking ? 'Stop Voice' : 'Listen Guide'),
                            ),
                          ),
                          const SizedBox(width: 8),
                          OutlinedButton.icon(
                            onPressed: () => _openGoogleMaps(
                              (geoTag?['lat'] as num?)?.toDouble(),
                              (geoTag?['lng'] as num?)?.toDouble(),
                            ),
                            icon: const Icon(Icons.directions, size: 18),
                            label: const Text('Maps'),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 12),

              _detailSection(
                icon: Icons.visibility_outlined,
                title: 'What Is Seen Here',
                body: _result!['visualSummary']?.toString() ?? '',
                tint: HeritagePalette.pastelHeroCream,
              ),
              const SizedBox(height: 10),
              _detailSection(
                icon: Icons.menu_book_outlined,
                title: 'History & Story',
                body: _result!['history']?.toString() ?? '',
                tint: Colors.white,
              ),
              const SizedBox(height: 10),
              _detailSection(
                icon: Icons.account_balance_outlined,
                title: 'Architecture & Design',
                body: _result!['architecture']?.toString() ?? '',
                tint: Colors.white,
              ),
              const SizedBox(height: 10),
              _detailSection(
                icon: Icons.auto_awesome_outlined,
                title: 'Cultural Significance',
                body: _result!['culturalSignificance']?.toString() ?? '',
                tint: HeritagePalette.pastelSage,
              ),

              if (funFacts.isNotEmpty) ...[
                const SizedBox(height: 12),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(15),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('Fun Facts for Everyone', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: HeritagePalette.royalNavy)),
                        const SizedBox(height: 8),
                        ...funFacts.asMap().entries.map((entry) => Padding(
                              padding: const EdgeInsets.only(bottom: 7),
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  CircleAvatar(
                                    radius: 10,
                                    backgroundColor: HeritagePalette.antiqueGoldLight,
                                    child: Text('${entry.key + 1}', style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800, color: HeritagePalette.royalNavy)),
                                  ),
                                  const SizedBox(width: 9),
                                  Expanded(child: Text(entry.value, style: const TextStyle(fontSize: 13, height: 1.4, color: HeritagePalette.ytText))),
                                ],
                              ),
                            )),
                      ],
                    ),
                  ),
                ),
              ],

              if (tips.isNotEmpty) ...[
                const SizedBox(height: 12),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(15),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('Helpful Visitor Tips', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: HeritagePalette.royalNavy)),
                        const SizedBox(height: 8),
                        ...tips.map((t) => Padding(
                              padding: const EdgeInsets.only(bottom: 6),
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const Icon(Icons.check_circle_outline, size: 16, color: HeritagePalette.forestGreen),
                                  const SizedBox(width: 8),
                                  Expanded(child: Text(t, style: const TextStyle(fontSize: 13, height: 1.4, color: HeritagePalette.ytText))),
                                ],
                              ),
                            )),
                      ],
                    ),
                  ),
                ),
              ],

              if (nearby.isNotEmpty) ...[
                const SizedBox(height: 12),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(15),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('Nearby Places Around Your Photo', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: HeritagePalette.royalNavy)),
                        const SizedBox(height: 8),
                        ...nearby.take(4).map((p) => ListTile(
                              contentPadding: EdgeInsets.zero,
                              dense: true,
                              leading: const Icon(Icons.place_outlined, color: HeritagePalette.gmapBlue, size: 20),
                              title: Text(p['name']?.toString() ?? '', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                              subtitle: Text('${p['subtitle'] ?? ''} · ${p['distanceLabel'] ?? ''}', style: const TextStyle(fontSize: 11.5, color: HeritagePalette.ytMuted)),
                            )),
                      ],
                    ),
                  ),
                ),
              ],

              if (matchedRecord != null) ...[
                const SizedBox(height: 14),
                FilledButton.icon(
                  style: FilledButton.styleFrom(
                    backgroundColor: HeritagePalette.antiqueGold,
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                  ),
                  onPressed: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => HeritageDetailScreen(record: matchedRecord)),
                  ),
                  icon: const Icon(Icons.menu_book_rounded),
                  label: const Text('Open Full Heritage Plaque Guide', style: TextStyle(fontWeight: FontWeight.w700)),
                ),
              ],
            ],
          ],
        ),
      ),
    );
  }

  Widget _detailSection({
    required IconData icon,
    required String title,
    required String body,
    required Color tint,
  }) {
    if (body.trim().isEmpty) return const SizedBox.shrink();
    return Container(
      padding: const EdgeInsets.all(15),
      decoration: BoxDecoration(
        color: tint,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: HeritagePalette.stoneBorder),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, size: 17, color: HeritagePalette.royalNavy),
              const SizedBox(width: 7),
              Expanded(
                child: Text(
                  title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800, color: HeritagePalette.royalNavy),
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Text(body, style: const TextStyle(fontSize: 13.5, height: 1.48, color: HeritagePalette.ytText)),
        ],
      ),
    );
  }
}
