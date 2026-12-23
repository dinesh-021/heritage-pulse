import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart' show LatLng;
import 'package:url_launcher/url_launcher.dart';
import '../core/theme/app_theme.dart';
import '../models/models.dart';
import '../services/offline_map_service.dart';

enum _GMapLayer { googleStreet, googleTraffic, googleSatellite, googleTerrain, offlineVector }

/// Authentic Google Maps interactive map powered by live Google Maps tile endpoints:
/// - Road (`lyrs=m`), Live Traffic (`lyrs=m,traffic`), Hybrid Satellite (`lyrs=y`), Terrain (`lyrs=p`)
/// - Centers strictly on the user's real GPS / searched location (zero hardcoded demo landmarks)
/// - Displays real discovered Tourist Places, Hotels, Shops & Food with category filtering,
///   real road polylines, Google-style search bar, tap-to-pick location, and native Google Maps launch
class GoogleStyleMonumentMap extends StatefulWidget {
  final List<NearbyPlaceModel> places;
  final String? selectedPlaceId;
  final ValueChanged<NearbyPlaceModel>? onSelectPlace;
  final List<List<double>> routeCoordinates;
  final Map<String, dynamic>? routeSummary;
  final String activeCategoryFilter;
  final ValueChanged<String>? onCategoryFilterChanged;
  final ValueChanged<String>? onSearchPlace;
  final bool searchBusy;

  // Optional authority/campus sensor layer (disabled by default for real-location visitor map)
  final bool showCampusZones;
  final List<ZoneModel> zones;
  final String? selectedZoneId;
  final String? blePinnedZoneId;
  final ValueChanged<String>? onSelectZone;

  final LatLng? userLocation;
  final String? userLocationLabel;
  final ValueChanged<LatLng>? onPickOriginLatLng;
  final Future<void> Function()? onRequestPhoneGps;
  final bool pickOriginMode;
  final bool darkMode;
  final bool offlineMode;
  final bool forceOfflinePreview;
  final bool hasDownloadedArea;
  final int offlineTileVersion;
  final double height;

  const GoogleStyleMonumentMap({
    super.key,
    this.places = const [],
    this.selectedPlaceId,
    this.onSelectPlace,
    this.routeCoordinates = const [],
    this.routeSummary,
    this.activeCategoryFilter = 'all',
    this.onCategoryFilterChanged,
    this.onSearchPlace,
    this.searchBusy = false,
    this.showCampusZones = false,
    this.zones = const [],
    this.selectedZoneId,
    this.blePinnedZoneId,
    this.onSelectZone,
    this.userLocation,
    this.userLocationLabel,
    this.onPickOriginLatLng,
    this.onRequestPhoneGps,
    this.pickOriginMode = false,
    this.darkMode = false,
    this.offlineMode = false,
    this.forceOfflinePreview = false,
    this.hasDownloadedArea = false,
    this.offlineTileVersion = 0,
    this.height = 410,
  });

  @override
  State<GoogleStyleMonumentMap> createState() => _GoogleStyleMonumentMapState();
}

class _GoogleStyleMonumentMapState extends State<GoogleStyleMonumentMap>
    with SingleTickerProviderStateMixin {
  final MapController _mapController = MapController();
  final TextEditingController _searchCtrl = TextEditingController();
  late final AnimationController _pulseCtrl;
  late OfflineCachedTileProvider _offlineTileProvider;
  _GMapLayer _layer = _GMapLayer.googleStreet;
  double _zoom = 14.2;

  @override
  void initState() {
    super.initState();
    _pulseCtrl = AnimationController(vsync: this, duration: const Duration(seconds: 2))..repeat();
    _offlineTileProvider = OfflineCachedTileProvider(
      offlineOnly: widget.offlineMode || widget.forceOfflinePreview,
      cacheVersion: widget.offlineTileVersion,
    );
    if (widget.offlineMode || widget.forceOfflinePreview) _layer = _GMapLayer.offlineVector;
    if (widget.userLocation != null) _zoom = 14.8;
  }

  @override
  void didUpdateWidget(covariant GoogleStyleMonumentMap oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.offlineMode != oldWidget.offlineMode ||
        widget.forceOfflinePreview != oldWidget.forceOfflinePreview ||
        widget.offlineTileVersion != oldWidget.offlineTileVersion) {
      _offlineTileProvider = OfflineCachedTileProvider(
        offlineOnly: widget.offlineMode || widget.forceOfflinePreview,
        cacheVersion: widget.offlineTileVersion,
      );
      if (widget.offlineMode || widget.forceOfflinePreview) {
        _layer = _GMapLayer.offlineVector;
      } else if (oldWidget.offlineMode || oldWidget.forceOfflinePreview) {
        _layer = _GMapLayer.googleStreet;
      }
    }
    if (widget.userLocation != null &&
        (oldWidget.userLocation == null ||
            (oldWidget.userLocation!.latitude - widget.userLocation!.latitude).abs() > 0.0005 ||
            (oldWidget.userLocation!.longitude - widget.userLocation!.longitude).abs() > 0.0005)) {
      _zoom = 14.8;
      _safeMove(widget.userLocation!, _zoom);
    } else if (oldWidget.selectedPlaceId != widget.selectedPlaceId && _selectedPlace != null) {
      _fitRouteOrPoint();
    } else if (widget.showCampusZones && oldWidget.selectedZoneId != widget.selectedZoneId && _selectedZone != null) {
      _safeMove(LatLng(_selectedZone!.lat, _selectedZone!.lng), 17.2);
    }
  }

  @override
  void dispose() {
    _pulseCtrl.dispose();
    _searchCtrl.dispose();
    super.dispose();
  }

  void _safeMove(LatLng target, double z) {
    try {
      _mapController.move(target, z);
    } catch (_) {}
  }

  NearbyPlaceModel? get _selectedPlace {
    if (widget.selectedPlaceId == null || widget.places.isEmpty) return null;
    for (final p in widget.places) {
      if (p.id == widget.selectedPlaceId) return p;
    }
    return null;
  }

  ZoneModel? get _selectedZone {
    if (!widget.showCampusZones || widget.zones.isEmpty) return null;
    for (final z in widget.zones) {
      if (z.id == widget.selectedZoneId) return z;
    }
    return widget.zones.first;
  }

  LatLng _initialCenter() {
    if (widget.userLocation != null) return widget.userLocation!;
    if (_selectedPlace != null) return LatLng(_selectedPlace!.lat, _selectedPlace!.lng);
    if (widget.showCampusZones && _selectedZone != null) return LatLng(_selectedZone!.lat, _selectedZone!.lng);
    return const LatLng(11.1271, 78.6569); // Clean regional overview before GPS lock (no Brihadisvara demo zoom)
  }

  void _fitRouteOrPoint() {
    final p = _selectedPlace;
    final orig = widget.userLocation;
    try {
      if (p != null && orig != null) {
        final dest = LatLng(p.lat, p.lng);
        final dLat = (orig.latitude - dest.latitude).abs();
        final dLng = (orig.longitude - dest.longitude).abs();
        if (dLat < 0.0004 && dLng < 0.0004) {
          _mapController.move(dest, 16.5);
          return;
        }
        _mapController.fitCamera(
          CameraFit.coordinates(
            coordinates: [orig, dest],
            padding: const EdgeInsets.fromLTRB(52, 84, 52, 56),
            maxZoom: 17.5,
          ),
        );
        return;
      }
      if (p != null) {
        _safeMove(LatLng(p.lat, p.lng), 15.8);
      } else if (orig != null) {
        _safeMove(orig, 14.8);
      }
    } catch (_) {}
  }

  bool get _isOfflineLayer =>
      widget.offlineMode || widget.forceOfflinePreview || _layer == _GMapLayer.offlineVector;

  String _tileUrl() {
    return switch (_layer) {
      _GMapLayer.googleStreet => 'https://mt{s}.google.com/vt/lyrs=m&hl=en&x={x}&y={y}&z={z}',
      _GMapLayer.googleTraffic => 'https://mt{s}.google.com/vt/lyrs=m,traffic&hl=en&x={x}&y={y}&z={z}',
      _GMapLayer.googleSatellite => 'https://mt{s}.google.com/vt/lyrs=y&hl=en&x={x}&y={y}&z={z}',
      _GMapLayer.googleTerrain => 'https://mt{s}.google.com/vt/lyrs=p&hl=en&x={x}&y={y}&z={z}',
      _GMapLayer.offlineVector => 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    };
  }

  String _fallbackTileUrl() => 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

  String _layerLabel() {
    if (widget.offlineMode || widget.forceOfflinePreview) {
      return widget.hasDownloadedArea ? 'Downloaded Offline Map' : 'Offline Map View';
    }
    return switch (_layer) {
      _GMapLayer.googleStreet => 'Road Map',
      _GMapLayer.googleTraffic => 'Traffic',
      _GMapLayer.googleSatellite => 'Satellite',
      _GMapLayer.googleTerrain => 'Terrain',
      _GMapLayer.offlineVector => widget.hasDownloadedArea ? 'Saved Offline Tiles' : 'Offline Map',
    };
  }

  List<Polyline> _buildOfflineGridLines(LatLng center) {
    final lines = <Polyline>[];
    final gridCol = widget.darkMode ? const Color(0xFF2B3544) : const Color(0xFFD5E1D8);
    const step = 0.01;
    for (var i = -6; i <= 6; i++) {
      final d = i * step;
      lines.add(Polyline(
        points: [LatLng(center.latitude + d, center.longitude - 0.08), LatLng(center.latitude + d, center.longitude + 0.08)],
        color: gridCol,
        strokeWidth: i == 0 ? 1.8 : 1.0,
      ));
      lines.add(Polyline(
        points: [LatLng(center.latitude - 0.08, center.longitude + d), LatLng(center.latitude + 0.08, center.longitude + d)],
        color: gridCol,
        strokeWidth: i == 0 ? 1.8 : 1.0,
      ));
    }
    return lines;
  }

  Color _catColor(String cat) {
    return switch (cat) {
      'tourist' => HeritagePalette.gmapRed,
      'hotel' => const Color(0xFF4F46E5),
      'shop' => const Color(0xFFD97706),
      'food' => HeritagePalette.gmapGreen,
      _ => HeritagePalette.gmapBlue,
    };
  }

  IconData _catIcon(String cat) {
    return switch (cat) {
      'tourist' => Icons.camera_alt,
      'hotel' => Icons.hotel,
      'shop' => Icons.shopping_bag,
      'food' => Icons.restaurant,
      _ => Icons.place,
    };
  }

  Future<void> _openPlaceInGoogleMaps(double destLat, double destLng, String destName) async {
    final origin = widget.userLocation != null
        ? '&origin=${widget.userLocation!.latitude},${widget.userLocation!.longitude}'
        : '';
    final webUri = Uri.parse(
      'https://www.google.com/maps/dir/?api=1$origin&destination=$destLat,$destLng&travelmode=driving',
    );
    if (await canLaunchUrl(webUri)) {
      await launchUrl(webUri, mode: LaunchMode.externalApplication);
    } else {
      final geoUri = Uri.parse('geo:$destLat,$destLng?q=$destLat,$destLng(${Uri.encodeComponent(destName)})');
      await launchUrl(geoUri, mode: LaunchMode.externalApplication);
    }
  }

  @override
  Widget build(BuildContext context) {
    final selPlace = _selectedPlace;
    final filteredPlaces = widget.activeCategoryFilter == 'all'
        ? widget.places
        : widget.places.where((p) => p.category == widget.activeCategoryFilter).toList();

    final polyPoints = widget.routeCoordinates.length >= 2
        ? widget.routeCoordinates.map((c) => LatLng(c[0], c[1])).toList()
        : (widget.userLocation != null && selPlace != null
            ? [widget.userLocation!, LatLng(selPlace.lat, selPlace.lng)]
            : <LatLng>[]);

    return Container(
      height: widget.height,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: _isOfflineLayer
            ? (widget.darkMode ? const Color(0xFF17202A) : const Color(0xFFEEF4EC))
            : (widget.darkMode ? const Color(0xFF1E242D) : const Color(0xFFECEFF1)),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(
          color: widget.pickOriginMode ? HeritagePalette.gmapBlue : HeritagePalette.stoneBorder,
          width: widget.pickOriginMode ? 2.2 : 1,
        ),
        boxShadow: const [
          BoxShadow(color: Color(0x14000000), blurRadius: 10, offset: Offset(0, 3)),
        ],
      ),
      child: Stack(
        children: [
          FlutterMap(
            mapController: _mapController,
            options: MapOptions(
              backgroundColor: _isOfflineLayer
                  ? (widget.darkMode ? const Color(0xFF17202A) : const Color(0xFFEEF4EC))
                  : const Color(0xFFECEFF1),
              initialCenter: _initialCenter(),
              initialZoom: widget.userLocation != null ? 14.8 : (widget.showCampusZones ? 17.0 : 12.8),
              minZoom: 3.0,
              maxZoom: 20.0,
              onPositionChanged: (camera, _) => _zoom = camera.zoom,
              onTap: (_, latlng) {
                if (widget.pickOriginMode && widget.onPickOriginLatLng != null) {
                  widget.onPickOriginLatLng!(latlng);
                }
              },
            ),
            children: [
              if (!_isOfflineLayer)
                TileLayer(
                  urlTemplate: _tileUrl(),
                  fallbackUrl: _fallbackTileUrl(),
                  subdomains: const ['0', '1', '2', '3'],
                  userAgentPackageName: 'com.heritagepulse.heritage_pulse_mobile',
                )
              else ...[
                PolylineLayer(polylines: _buildOfflineGridLines(_initialCenter())),
                TileLayer(
                  key: ValueKey('hp_offline_${widget.offlineMode || widget.forceOfflinePreview}_${widget.offlineTileVersion}'),
                  urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                  tileProvider: _offlineTileProvider,
                  maxNativeZoom: 16,
                  maxZoom: 20,
                  userAgentPackageName: 'com.heritagepulse.heritage_pulse_mobile',
                ),
                if (widget.userLocation != null)
                  CircleLayer(
                    circles: [
                      CircleMarker(
                        point: widget.userLocation!,
                        radius: 650,
                        useRadiusInMeter: true,
                        color: HeritagePalette.gmapBlue.withValues(alpha: 0.06),
                        borderColor: HeritagePalette.gmapBlue.withValues(alpha: 0.35),
                        borderStrokeWidth: 1.2,
                      ),
                      CircleMarker(
                        point: widget.userLocation!,
                        radius: 1500,
                        useRadiusInMeter: true,
                        color: HeritagePalette.forestGreen.withValues(alpha: 0.04),
                        borderColor: HeritagePalette.forestGreen.withValues(alpha: 0.25),
                        borderStrokeWidth: 1.0,
                      ),
                    ],
                  ),
              ],
              if (polyPoints.length >= 2)
                PolylineLayer(
                  polylines: [
                    Polyline(points: polyPoints, color: Colors.white.withValues(alpha: 0.9), strokeWidth: 7.5),
                    Polyline(points: polyPoints, color: HeritagePalette.gmapBlue, strokeWidth: 4.5),
                  ],
                ),
              // Real discovered places pins (Tourist, Hotel, Shop, Food)
              if (filteredPlaces.isNotEmpty)
                MarkerLayer(
                  markers: filteredPlaces.map((p) {
                    final sel = p.id == widget.selectedPlaceId;
                    final col = _catColor(p.category);
                    return Marker(
                      point: LatLng(p.lat, p.lng),
                      width: sel ? 145 : 44,
                      height: sel ? 58 : 44,
                      child: GestureDetector(
                        onTap: () => widget.onSelectPlace?.call(p),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            if (sel)
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                decoration: BoxDecoration(
                                  color: Colors.white,
                                  borderRadius: BorderRadius.circular(10),
                                  border: Border.all(color: col, width: 1.4),
                                  boxShadow: const [BoxShadow(color: Colors.black26, blurRadius: 4)],
                                ),
                                child: Text(
                                  p.name,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: col),
                                ),
                              ),
                            Container(
                              padding: const EdgeInsets.all(5),
                              decoration: BoxDecoration(
                                color: sel ? col : Colors.white,
                                shape: BoxShape.circle,
                                border: Border.all(color: sel ? Colors.white : col, width: 2),
                                boxShadow: const [BoxShadow(color: Colors.black26, blurRadius: 4)],
                              ),
                              child: Icon(
                                _catIcon(p.category),
                                size: sel ? 18 : 15,
                                color: sel ? Colors.white : col,
                              ),
                            ),
                          ],
                        ),
                      ),
                    );
                  }).toList(),
                ),
              // Authority sensor zones overlay (ONLY when Authority Portal requests campus overlay)
              if (widget.showCampusZones && widget.zones.isNotEmpty)
                MarkerLayer(
                  markers: widget.zones.map((z) {
                    final sel = z.id == widget.selectedZoneId;
                    final col = z.recoveryLocked || z.stressScore >= z.criticalThreshold
                        ? HeritagePalette.gmapRed
                        : z.stressScore >= 60
                            ? HeritagePalette.gmapAmber
                            : HeritagePalette.gmapGreen;
                    return Marker(
                      point: LatLng(z.lat, z.lng),
                      width: 118,
                      height: 58,
                      child: GestureDetector(
                        onTap: () => widget.onSelectZone?.call(z.id),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                              decoration: BoxDecoration(
                                color: sel ? HeritagePalette.gmapBlue : Colors.white,
                                borderRadius: BorderRadius.circular(10),
                                border: Border.all(color: sel ? HeritagePalette.gmapBlue : col, width: 1.3),
                              ),
                              child: Text(
                                '${z.name.split(' ').first} · ${z.stressScore}%',
                                style: TextStyle(
                                  fontSize: 9.5,
                                  fontWeight: FontWeight.w700,
                                  color: sel ? Colors.white : HeritagePalette.heritageNavy,
                                ),
                              ),
                            ),
                            Icon(Icons.location_on, color: col, size: sel ? 29 : 24),
                          ],
                        ),
                      ),
                    );
                  }).toList(),
                ),
              // Real phone GPS blue pulsing dot
              if (widget.userLocation != null)
                MarkerLayer(
                  markers: [
                    Marker(
                      point: widget.userLocation!,
                      width: 56,
                      height: 56,
                      child: AnimatedBuilder(
                        animation: _pulseCtrl,
                        builder: (_, __) => Stack(
                          alignment: Alignment.center,
                          children: [
                            Container(
                              width: 22 + 30 * _pulseCtrl.value,
                              height: 22 + 30 * _pulseCtrl.value,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: HeritagePalette.gmapBlue.withValues(alpha: (1 - _pulseCtrl.value) * 0.38),
                              ),
                            ),
                            Container(
                              width: 16,
                              height: 16,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: HeritagePalette.gmapBlue,
                                border: Border.all(color: Colors.white, width: 3),
                                boxShadow: const [BoxShadow(color: Colors.black26, blurRadius: 4)],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
            ],
          ),

          // Google Maps Top Floating Search Bar + Category Filter Chips (when interactive callbacks provided)
          if (widget.onSearchPlace != null)
            Positioned(
              left: 10,
              right: 54,
              top: 10,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Material(
                    elevation: 3,
                    borderRadius: BorderRadius.circular(28),
                    color: Colors.white,
                    child: SizedBox(
                      height: 44,
                      child: Row(
                        children: [
                          const SizedBox(width: 12),
                          const Icon(Icons.location_on, color: HeritagePalette.gmapRed, size: 20),
                          const SizedBox(width: 8),
                          Expanded(
                            child: TextField(
                              controller: _searchCtrl,
                              style: const TextStyle(fontSize: 13),
                              decoration: const InputDecoration(
                                hintText: 'Search city, temple, hotel, or shop',
                                border: InputBorder.none,
                                enabledBorder: InputBorder.none,
                                focusedBorder: InputBorder.none,
                                filled: false,
                                isDense: true,
                                contentPadding: EdgeInsets.zero,
                              ),
                              textInputAction: TextInputAction.search,
                              onSubmitted: (q) => widget.onSearchPlace?.call(q),
                            ),
                          ),
                          if (widget.searchBusy)
                            const Padding(
                              padding: EdgeInsets.only(right: 12),
                              child: SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2)),
                            )
                          else
                            IconButton(
                              icon: const Icon(Icons.search, size: 20, color: HeritagePalette.gmapBlue),
                              onPressed: () => widget.onSearchPlace?.call(_searchCtrl.text),
                            ),
                        ],
                      ),
                    ),
                  ),
                  if (widget.onCategoryFilterChanged != null) ...[
                    const SizedBox(height: 6),
                    SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      child: Row(
                        children: [
                          ('all', 'All', Icons.public),
                          ('tourist', 'Tourist', Icons.camera_alt),
                          ('hotel', 'Hotels', Icons.hotel),
                          ('shop', 'Shops', Icons.shopping_bag),
                          ('food', 'Food', Icons.restaurant),
                        ].map((c) {
                          final sel = widget.activeCategoryFilter == c.$1;
                          return Padding(
                            padding: const EdgeInsets.only(right: 6),
                            child: Material(
                              elevation: 2,
                              color: sel ? HeritagePalette.gmapBlue : Colors.white,
                              borderRadius: BorderRadius.circular(18),
                              child: InkWell(
                                borderRadius: BorderRadius.circular(18),
                                onTap: () => widget.onCategoryFilterChanged?.call(c.$1),
                                child: Padding(
                                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                                  child: Row(
                                    children: [
                                      Icon(c.$3, size: 13, color: sel ? Colors.white : HeritagePalette.heritageNavy),
                                      const SizedBox(width: 4),
                                      Text(
                                        c.$2,
                                        style: TextStyle(
                                          fontSize: 11,
                                          fontWeight: FontWeight.w700,
                                          color: sel ? Colors.white : HeritagePalette.heritageNavy,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                          );
                        }).toList(),
                      ),
                    ),
                  ],
                ],
              ),
            )
          else
            Positioned(
              left: 10,
              top: 10,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.94),
                  borderRadius: BorderRadius.circular(18),
                ),
                child: Text(
                  _layerLabel(),
                  style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: HeritagePalette.heritageNavy),
                ),
              ),
            ),

          // Pick-Origin Banner
          if (widget.pickOriginMode)
            Positioned(
              left: 12,
              right: 56,
              bottom: 14,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                decoration: BoxDecoration(color: HeritagePalette.gmapBlue, borderRadius: BorderRadius.circular(14)),
                child: const Text(
                  'Tap anywhere on Google Maps to lock your exact starting point',
                  style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: Colors.white),
                ),
              ),
            ),

          // Center Prompt when no GPS lock yet (zero demo locations!)
          if (widget.userLocation == null && !widget.showCampusZones && !widget.pickOriginMode)
            Positioned(
              left: 16,
              right: 60,
              bottom: 14,
              child: Material(
                elevation: 4,
                borderRadius: BorderRadius.circular(16),
                color: Colors.white,
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Row(
                    children: [
                      const Icon(Icons.my_location, color: HeritagePalette.gmapBlue, size: 22),
                      const SizedBox(width: 10),
                      const Expanded(
                        child: Text(
                          'Turn on Phone GPS or search your area above to see nearby Tourist Places, Hotels & Shops.',
                          style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: HeritagePalette.heritageNavy),
                        ),
                      ),
                      const SizedBox(width: 8),
                      FilledButton(
                        style: FilledButton.styleFrom(backgroundColor: HeritagePalette.gmapBlue, padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6)),
                        onPressed: widget.onRequestPhoneGps,
                        child: const Text('Locate', style: TextStyle(fontSize: 11.5)),
                      ),
                    ],
                  ),
                ),
              ),
            ),

          // Right-Side Google Maps Floating Layer, Zoom, GPS & Fit Controls
          Positioned(
            right: 10,
            top: 10,
            child: Column(
              children: [
                _MapRoundButton(
                  icon: _layer == _GMapLayer.googleSatellite
                      ? Icons.satellite_alt
                      : (_layer == _GMapLayer.googleTraffic
                          ? Icons.traffic
                          : (_layer == _GMapLayer.googleTerrain ? Icons.terrain : Icons.layers)),
                  dark: widget.darkMode,
                  iconColor: _layer == _GMapLayer.googleTraffic ? HeritagePalette.gmapGreen : null,
                  onTap: () => setState(() {
                    _layer = switch (_layer) {
                      _GMapLayer.googleStreet => _GMapLayer.googleTraffic,
                      _GMapLayer.googleTraffic => _GMapLayer.googleSatellite,
                      _GMapLayer.googleSatellite => _GMapLayer.googleTerrain,
                      _GMapLayer.googleTerrain => _GMapLayer.offlineVector,
                      _GMapLayer.offlineVector => _GMapLayer.googleStreet,
                    };
                  }),
                ),
                const SizedBox(height: 6),
                _MapRoundButton(
                  icon: Icons.add,
                  dark: widget.darkMode,
                  onTap: () {
                    _zoom = (_zoom + 1.0).clamp(3.0, 20.0);
                    _safeMove(_mapController.camera.center, _zoom);
                  },
                ),
                const SizedBox(height: 6),
                _MapRoundButton(
                  icon: Icons.remove,
                  dark: widget.darkMode,
                  onTap: () {
                    _zoom = (_zoom - 1.0).clamp(3.0, 20.0);
                    _safeMove(_mapController.camera.center, _zoom);
                  },
                ),
                const SizedBox(height: 6),
                _MapRoundButton(
                  icon: Icons.my_location,
                  dark: widget.darkMode,
                  iconColor: HeritagePalette.gmapBlue,
                  onTap: () async {
                    if (widget.onRequestPhoneGps != null) await widget.onRequestPhoneGps!();
                    if (widget.userLocation != null) _safeMove(widget.userLocation!, 15.2);
                  },
                ),
                if (selPlace != null && widget.userLocation != null) ...[
                  const SizedBox(height: 6),
                  _MapRoundButton(
                    icon: Icons.alt_route,
                    dark: widget.darkMode,
                    iconColor: HeritagePalette.gmapGreen,
                    onTap: _fitRouteOrPoint,
                  ),
                ],
              ],
            ),
          ),

          // Bottom Route & Google Maps Navigation Launch Pill
          if (selPlace != null && !widget.pickOriginMode)
            Positioned(
              left: 10,
              bottom: 10,
              child: Material(
                color: HeritagePalette.gmapBlue,
                borderRadius: BorderRadius.circular(22),
                elevation: 3,
                child: InkWell(
                  borderRadius: BorderRadius.circular(22),
                  onTap: () => _openPlaceInGoogleMaps(selPlace.lat, selPlace.lng, selPlace.name),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(Icons.directions, size: 15, color: Colors.white),
                        const SizedBox(width: 6),
                        Text(
                          '${widget.routeSummary?['durationMinutes'] ?? selPlace.autoMinutes} min · Open Google Maps',
                          style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: Colors.white),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            )
          else if (widget.showCampusZones && _selectedZone != null && !widget.pickOriginMode)
            Positioned(
              left: 10,
              bottom: 10,
              child: Material(
                color: HeritagePalette.gmapBlue,
                borderRadius: BorderRadius.circular(22),
                elevation: 3,
                child: InkWell(
                  borderRadius: BorderRadius.circular(22),
                  onTap: () => _openPlaceInGoogleMaps(_selectedZone!.lat, _selectedZone!.lng, _selectedZone!.name),
                  child: const Padding(
                    padding: EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(Icons.directions, size: 15, color: Colors.white),
                        SizedBox(width: 6),
                        Text('Google Maps Route', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: Colors.white)),
                      ],
                    ),
                  ),
                ),
              ),
            ),

          // Layer Badge Bottom-Right
          Positioned(
            right: 10,
            bottom: 10,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
              decoration: BoxDecoration(
                color: Colors.white.withValues(alpha: 0.9),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text(
                _layerLabel(),
                style: const TextStyle(fontSize: 9.5, fontWeight: FontWeight.w700, color: HeritagePalette.heritageNavy),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _MapRoundButton extends StatelessWidget {
  final IconData icon;
  final bool dark;
  final Color? iconColor;
  final VoidCallback onTap;

  const _MapRoundButton({required this.icon, required this.dark, this.iconColor, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: dark ? HeritagePalette.opsSurface : Colors.white,
      shape: const CircleBorder(),
      elevation: 3,
      child: InkWell(
        customBorder: const CircleBorder(),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(8.5),
          child: Icon(icon, size: 18, color: iconColor ?? (dark ? HeritagePalette.opsText : HeritagePalette.heritageNavy)),
        ),
      ),
    );
  }
}
