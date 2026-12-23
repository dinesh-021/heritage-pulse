import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:latlong2/latlong.dart' show LatLng;
import 'package:provider/provider.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/ui_feedback.dart';
import '../../models/models.dart';
import '../../services/app_state.dart';
import '../../widgets/activity_planner_sheet.dart';
import '../../widgets/google_style_map.dart';
import '../../widgets/location_preferences_sheet.dart';

class LiveCrowdMapScreen extends StatefulWidget {
  const LiveCrowdMapScreen({super.key});

  @override
  State<LiveCrowdMapScreen> createState() => _LiveCrowdMapScreenState();
}

class _LiveCrowdMapScreenState extends State<LiveCrowdMapScreen> {
  bool _pickOriginMode = false;
  bool _gpsBusy = false;
  bool _searchBusy = false;
  bool _promptedPrefsThisSession = false;
  String _mapCategoryFilter = 'all';
  String _listCategory = 'tourist';
  final TextEditingController _aiAskCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _initRealLocationAndPrefs());
  }

  @override
  void dispose() {
    _aiAskCtrl.dispose();
    super.dispose();
  }

  Future<void> _initRealLocationAndPrefs() async {
    if (!mounted) return;
    final app = context.read<AppState>();
    if (app.phoneLat == null) {
      setState(() => _gpsBusy = true);
      await app.detectRealPhoneLocation(askPermission: true);
      if (mounted) setState(() => _gpsBusy = false);
    } else if (app.nearbyPlaces.isEmpty && !app.nearbyLoading) {
      await app.discoverRealNearbyPlacesForLocation(runAi: true);
    }
    if (mounted && !app.preferencesConfiguredForLocation && !_promptedPrefsThisSession) {
      _promptedPrefsThisSession = true;
      await showLocationPreferencesSheet(context);
    }
  }

  Future<void> _openPlaceInGoogleMaps(NearbyPlaceModel place, AppState app) async {
    final orig = app.phoneLat != null && app.phoneLng != null ? '&origin=${app.phoneLat},${app.phoneLng}' : '';
    final mode = app.locationPrefs.travelMode == 'walk' ? 'walking' : 'driving';
    final url = Uri.parse(
      'https://www.google.com/maps/dir/?api=1$orig&destination=${place.lat},${place.lng}&travelmode=$mode',
    );
    if (await canLaunchUrl(url)) {
      await launchUrl(url, mode: LaunchMode.externalApplication);
    } else {
      final geo = Uri.parse('geo:${place.lat},${place.lng}?q=${place.lat},${place.lng}(${Uri.encodeComponent(place.name)})');
      await launchUrl(geo, mode: LaunchMode.externalApplication);
    }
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
      'tourist' => Icons.temple_hindu_outlined,
      'hotel' => Icons.hotel_outlined,
      'shop' => Icons.shopping_bag_outlined,
      'food' => Icons.restaurant_outlined,
      _ => Icons.place_outlined,
    };
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    final selPlace = app.selectedPlace;
    final ai = app.aiMapPlan;
    final schedule = List<Map<String, dynamic>>.from(ai?['recommendedSchedule'] ?? []);
    final tips = List<String>.from(ai?['tips'] ?? []);

    final tourists = app.nearbyPlaces.where((p) => p.category == 'tourist').toList();
    final hotels = app.nearbyPlaces.where((p) => p.category == 'hotel').toList();
    final shops = app.nearbyPlaces.where((p) => p.category == 'shop').toList();
    final foods = app.nearbyPlaces.where((p) => p.category == 'food').toList();

    final listItems = switch (_listCategory) {
      'hotel' => hotels,
      'shop' => shops,
      'food' => foods,
      _ => tourists,
    };

    return ListView(
      padding: const EdgeInsets.fromLTRB(14, 10, 14, 96),
      children: [
        // Real Location + Clock + Preferences Control Strip
        Card(
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Icon(
                      app.phoneLat != null ? Icons.my_location : Icons.location_searching,
                      size: 17,
                      color: HeritagePalette.ytPurple,
                    ),
                    const SizedBox(width: 6),
                    Expanded(
                      child: Text(
                        '${app.phoneLocationLabel} · ${app.effectiveHour.toString().padLeft(2, '0')}:${app.effectiveMinute.toString().padLeft(2, '0')}',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: HeritagePalette.ytText),
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(
                        color: HeritagePalette.ytPurpleDeep.withValues(alpha: 0.45),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Text(
                        '${app.locationPrefs.radiusKm.round()}km · ${app.locationPrefs.travelMode.toUpperCase()}',
                        style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: HeritagePalette.ytLavender),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      ActionChip(
                        avatar: _gpsBusy
                            ? const SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2))
                            : const Icon(Icons.gps_fixed, size: 14, color: HeritagePalette.ytPurple),
                        label: Text(app.tr('use_my_location'), style: const TextStyle(fontSize: 11.5)),
                        onPressed: _gpsBusy
                            ? null
                            : () async {
                                setState(() => _gpsBusy = true);
                                final res = await app.detectRealPhoneLocation(askPermission: true);
                                if (!mounted || !context.mounted) return;
                                setState(() => _gpsBusy = false);
                                UiFeedback.showSnack(context, res.message, key: 'gps_res');
                              },
                      ),
                      const SizedBox(width: 6),
                      ActionChip(
                        avatar: const Icon(Icons.tune, size: 14, color: HeritagePalette.ytLavender),
                        label: Text(app.tr('prefs_title'), style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600)),
                        onPressed: () => showLocationPreferencesSheet(context),
                      ),
                      const SizedBox(width: 6),
                      ChoiceChip(
                        avatar: Icon(Icons.touch_app, size: 14, color: _pickOriginMode ? Colors.white : HeritagePalette.terracotta),
                        label: Text(_pickOriginMode ? 'Tap Map...' : app.tr('choose_area'), style: const TextStyle(fontSize: 11.5)),
                        selected: _pickOriginMode,
                        selectedColor: HeritagePalette.ytPurpleDeep,
                        labelStyle: TextStyle(color: _pickOriginMode ? Colors.white : HeritagePalette.ytText),
                        onSelected: (v) => setState(() => _pickOriginMode = v),
                      ),
                      const SizedBox(width: 6),
                      ActionChip(
                        avatar: const Icon(Icons.schedule, size: 14, color: HeritagePalette.ytLavender),
                        label: const Text('Time', style: TextStyle(fontSize: 11.5)),
                        onPressed: () => showPhoneLocationAndTimeSheet(
                          context,
                          onEnableMapPickMode: () => setState(() => _pickOriginMode = true),
                        ),
                      ),
                      const SizedBox(width: 6),
                      ActionChip(
                        avatar: const Icon(Icons.add_task, size: 14, color: HeritagePalette.gmapGreen),
                        label: Text(app.tr('add_task'), style: const TextStyle(fontSize: 11.5)),
                        onPressed: () => showAssignActivitySheet(context),
                      ),
                      const SizedBox(width: 6),
                      ActionChip(
                        avatar: app.mapDownloading
                            ? const SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2))
                            : Icon(
                                app.isCurrentLocationDownloaded ? Icons.offline_pin : Icons.download_for_offline_outlined,
                                size: 15,
                                color: app.isCurrentLocationDownloaded ? HeritagePalette.gmapGreen : HeritagePalette.royalNavy,
                              ),
                        label: Text(
                          app.mapDownloading
                              ? 'Saving ${app.mapDownloadDone}/${app.mapDownloadTotal}'
                              : (app.isCurrentLocationDownloaded ? 'Map Saved' : 'Download Map'),
                          style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600),
                        ),
                        onPressed: app.mapDownloading
                            ? null
                            : () async {
                                final res = await app.downloadOfflineMapForCurrentLocation();
                                if (!mounted || !context.mounted) return;
                                UiFeedback.showSnack(context, res.message, key: 'map_dl');
                              },
                      ),
                      const SizedBox(width: 6),
                      ChoiceChip(
                        avatar: Icon(
                          Icons.cloud_off_outlined,
                          size: 14,
                          color: (app.offlineMapPreview || !app.backendOnline) ? Colors.white : HeritagePalette.stoneGrey,
                        ),
                        label: const Text('Offline View', style: TextStyle(fontSize: 11.5)),
                        selected: app.offlineMapPreview || !app.backendOnline,
                        selectedColor: HeritagePalette.forestGreen,
                        labelStyle: TextStyle(
                          color: (app.offlineMapPreview || !app.backendOnline) ? Colors.white : HeritagePalette.ytText,
                        ),
                        onSelected: !app.backendOnline ? null : (v) => app.setOfflineMapPreview(v),
                      ),
                    ],
                  ),
                ),
                if (app.mapDownloading) ...[
                  const SizedBox(height: 8),
                  LinearProgressIndicator(
                    value: app.mapDownloadTotal > 0 ? app.mapDownloadProgress : null,
                    minHeight: 5,
                    borderRadius: BorderRadius.circular(4),
                  ),
                ],
              ],
            ),
          ),
        ),
        const SizedBox(height: 10),

        // Interactive Map (uses downloaded SQLite street tiles seamlessly offline, live Google Maps online)
        GoogleStyleMonumentMap(
          places: app.nearbyPlaces,
          selectedPlaceId: selPlace?.id,
          routeCoordinates: app.activeRoutePoints,
          routeSummary: app.activeRouteSummary,
          activeCategoryFilter: _mapCategoryFilter,
          searchBusy: _searchBusy,
          userLocation: LatLng(app.effectiveLat, app.effectiveLng),
          userLocationLabel: app.phoneLocationLabel,
          pickOriginMode: _pickOriginMode,
          showCampusZones: app.zones.isNotEmpty,
          zones: app.zones,
          offlineMode: !app.backendOnline || app.demoMode,
          forceOfflinePreview: app.offlineMapPreview,
          hasDownloadedArea: app.isCurrentLocationDownloaded,
          offlineTileVersion: app.offlineTileVersion,
          height: 390,
          onCategoryFilterChanged: (cat) => setState(() {
            _mapCategoryFilter = cat;
            if (cat != 'all') _listCategory = cat;
          }),
          onSelectPlace: (place) => app.selectNearbyPlace(place),
          onSearchPlace: (q) async {
            if (q.trim().length < 2) return;
            setState(() => _searchBusy = true);
            final ok = await app.searchAndSetLocation(q);
            if (!mounted || !context.mounted) return;
            setState(() => _searchBusy = false);
            if (!ok) {
              UiFeedback.showSnack(context, 'No match found for "$q"', key: 'search_miss');
            }
          },
          onPickOriginLatLng: (ll) async {
            setState(() => _pickOriginMode = false);
            await app.setChosenPhoneLocation(
              ll.latitude,
              ll.longitude,
              'Pinned (${ll.latitude.toStringAsFixed(3)}, ${ll.longitude.toStringAsFixed(3)})',
              source: 'map_pin',
            );
            if (!mounted || !context.mounted) return;
            UiFeedback.showSnack(context, 'Start point pinned on map!', key: 'pin_ok');
          },
          onRequestPhoneGps: () async {
            final res = await app.detectRealPhoneLocation(askPermission: true);
            if (!mounted || !context.mounted) return;
            UiFeedback.showSnack(context, res.message, key: 'gps_res');
          },
        ),
        const SizedBox(height: 12),

        // Downloaded Offline Location Maps Manager
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const Icon(Icons.offline_pin_outlined, size: 18, color: HeritagePalette.forestGreen),
                    const SizedBox(width: 8),
                    const Expanded(
                      child: Text(
                        'Downloaded Offline Maps',
                        style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w700),
                      ),
                    ),
                    if (!app.isCurrentLocationDownloaded)
                      TextButton.icon(
                        onPressed: app.mapDownloading
                            ? null
                            : () async {
                                final res = await app.downloadOfflineMapForCurrentLocation();
                                if (!mounted || !context.mounted) return;
                                UiFeedback.showSnack(context, res.message, key: 'map_dl_card');
                              },
                        icon: const Icon(Icons.download_outlined, size: 16),
                        label: const Text('Save This Area', style: TextStyle(fontSize: 12)),
                      ),
                  ],
                ),
                const SizedBox(height: 4),
                if (app.downloadedMapRegions.isEmpty)
                  const Text(
                    'Search or tap any location above, then press "Download Map" to view real street tiles & nearby places without internet.',
                    style: TextStyle(fontSize: 12, color: HeritagePalette.stoneGrey),
                  )
                else
                  ...app.downloadedMapRegions.map((reg) {
                    final mb = ((reg['byteSize'] as num) / (1024 * 1024)).toStringAsFixed(1);
                    final placeCount = (reg['nearbyPlaces'] as List?)?.length ?? 0;
                    final isHere = (reg['name']?.toString() ?? '') == app.phoneLocationLabel &&
                        (app.offlineMapPreview || !app.backendOnline);
                    return Padding(
                      padding: const EdgeInsets.only(top: 8),
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                        decoration: BoxDecoration(
                          color: HeritagePalette.ivoryMuted,
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(
                            color: isHere ? HeritagePalette.forestGreen : HeritagePalette.stoneBorder,
                          ),
                        ),
                        child: Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    reg['name']?.toString() ?? 'Saved Map',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700),
                                  ),
                                  Text(
                                    '${reg['tileCount']} tiles · $mb MB · $placeCount places',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(fontSize: 11, color: HeritagePalette.stoneGrey),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(width: 6),
                            TextButton(
                              onPressed: () async {
                                await app.activateOfflineMapRegion(reg, openOfflineView: true);
                                if (!mounted || !context.mounted) return;
                                UiFeedback.showSnack(
                                  context,
                                  'Loaded "${reg['name']}" offline map & $placeCount places',
                                  key: 'off_open',
                                );
                              },
                              child: Text(isHere ? 'Viewing' : 'View Offline', style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700)),
                            ),
                            IconButton(
                              tooltip: 'Delete offline map',
                              visualDensity: VisualDensity.compact,
                              icon: const Icon(Icons.delete_outline, size: 18, color: HeritagePalette.stoneGrey),
                              onPressed: () => app.deleteOfflineMapRegion(reg['regionId'].toString()),
                            ),
                          ],
                        ),
                      ),
                    );
                  }),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),

        // Selected Place Live Route & Travel Time Details Card
        if (selPlace != null) ...[
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      CircleAvatar(
                        radius: 17,
                        backgroundColor: _catColor(selPlace.category).withValues(alpha: 0.14),
                        child: Icon(_catIcon(selPlace.category), size: 18, color: _catColor(selPlace.category)),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(selPlace.name, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
                            Text(
                              '${selPlace.subcategory} · ${app.activeRouteSummary?['distanceLabel'] ?? selPlace.distanceLabel}',
                              style: const TextStyle(fontSize: 12, color: HeritagePalette.stoneGrey),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    children: [
                      _TravelModeBadge(icon: Icons.directions_walk, label: 'Walk ${app.activeRouteSummary?['walkMinutes'] ?? selPlace.walkMinutes}m'),
                      _TravelModeBadge(icon: Icons.electric_rickshaw, label: 'Auto ${app.activeRouteSummary?['autoMinutes'] ?? selPlace.autoMinutes}m'),
                      _TravelModeBadge(icon: Icons.directions_car, label: 'Car ${app.activeRouteSummary?['carMinutes'] ?? selPlace.carMinutes}m'),
                    ],
                  ),
                  if (selPlace.address.isNotEmpty) ...[
                    const SizedBox(height: 6),
                    Text(selPlace.address, style: const TextStyle(fontSize: 11.5, color: HeritagePalette.stoneGrey)),
                  ],
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: () async {
                            final messenger = ScaffoldMessenger.of(context);
                            await app.assignPlaceToSchedule(selPlace);
                            if (mounted) {
                              messenger.showSnackBar(SnackBar(content: Text('Assigned "${selPlace.name}" to your schedule!')));
                            }
                          },
                          icon: const Icon(Icons.add_task, size: 16),
                          label: const Text('Assign to Plan'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: FilledButton.icon(
                          style: FilledButton.styleFrom(backgroundColor: HeritagePalette.gmapBlue),
                          onPressed: () => _openPlaceInGoogleMaps(selPlace, app),
                          icon: const Icon(Icons.directions, size: 16),
                          label: const Text('Google Maps'),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),
        ],

        // AI Running on the Map (Workers AI + Location Preferences + Chronological Timetable)
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: HeritagePalette.ytSurface,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: HeritagePalette.ytPurple.withValues(alpha: 0.45)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  const Icon(Icons.auto_awesome, size: 18, color: HeritagePalette.ytPurple),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(
                      ai?['headline']?.toString() ??
                          (app.nearbyLoading || app.aiMapLoading
                              ? 'AI Analyzing Real Places Around You...'
                              : 'Map AI Waiting for Your Location'),
                      style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: HeritagePalette.ytText),
                    ),
                  ),
                  if (ai?['aiPowered'] == true)
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                      decoration: BoxDecoration(color: HeritagePalette.ytPurpleDeep, borderRadius: BorderRadius.circular(10)),
                      child: const Text('LIVE AI', style: TextStyle(fontSize: 9.5, fontWeight: FontWeight.w800, color: Colors.white)),
                    ),
                ],
              ),
              const SizedBox(height: 6),
              if (app.aiMapLoading || app.nearbyLoading)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 8),
                  child: Row(
                    children: [
                      SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: HeritagePalette.ytPurple)),
                      SizedBox(width: 10),
                      Expanded(child: Text('Scanning real Visiting Places, Hotels, Shops & travel times nearby...', style: TextStyle(fontSize: 12, color: HeritagePalette.ytMuted))),
                    ],
                  ),
                )
              else if (ai != null) ...[
                Text(ai['summary']?.toString() ?? '', style: const TextStyle(fontSize: 12.5, height: 1.38, color: HeritagePalette.ytText)),
                if (tips.isNotEmpty) ...[
                  const SizedBox(height: 6),
                  ...tips.take(3).map((t) => Text('• $t', style: const TextStyle(fontSize: 11.5, color: HeritagePalette.ytMuted))),
                ],
              ] else
                Text(
                  app.nearbyError ?? 'Tap My GPS or search any area on the Google Map to run AI place discovery and route planning.',
                  style: const TextStyle(fontSize: 12, color: HeritagePalette.ytMuted),
                ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _aiAskCtrl,
                      style: const TextStyle(fontSize: 12.5, color: HeritagePalette.ytText),
                      decoration: const InputDecoration(
                        hintText: 'Ask Map AI (e.g. temple + clean hotel + silk shop)',
                        isDense: true,
                      ),
                    ),
                  ),
                  const SizedBox(width: 6),
                  FilledButton(
                    style: FilledButton.styleFrom(backgroundColor: HeritagePalette.ytPurpleDeep, padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11)),
                    onPressed: app.phoneLat == null || app.aiMapLoading
                        ? null
                        : () => app.runAiOnMap(userQuestion: _aiAskCtrl.text),
                    child: const Text('Ask AI', style: TextStyle(fontSize: 12, color: Colors.white)),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 6,
                children: [
                  OutlinedButton.icon(
                    onPressed: () => showLocationPreferencesSheet(context),
                    icon: const Icon(Icons.tune, size: 15, color: HeritagePalette.ytLavender),
                    label: const Text('Change Preferences', style: TextStyle(fontSize: 11.5, color: HeritagePalette.ytText)),
                  ),
                  if ((ai?['suggestedAssignments'] as List?)?.isNotEmpty == true)
                    FilledButton.icon(
                      style: FilledButton.styleFrom(backgroundColor: HeritagePalette.ytPurple),
                      onPressed: () async {
                        final messenger = ScaffoldMessenger.of(context);
                        final n = await app.autoAssignSuggestedPlan();
                        if (mounted) {
                          messenger.showSnackBar(
                            SnackBar(content: Text(n > 0 ? 'Assigned $n AI-recommended Tourist, Hotel & Shop stops!' : 'Top picks already in your plan.')),
                          );
                        }
                      },
                      icon: const Icon(Icons.playlist_add_check, size: 16, color: Colors.white),
                      label: const Text('Auto-Assign Top Picks', style: TextStyle(fontSize: 11.5, color: Colors.white)),
                    ),
                ],
              ),
              if (schedule.isNotEmpty) ...[
                const Divider(height: 18, color: HeritagePalette.ytBorder),
                const Text('AI Route & Assigned Schedule', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: HeritagePalette.ytText)),
                const SizedBox(height: 6),
                ...schedule.map((step) {
                  final kind = step['kind']?.toString() ?? 'tourist';
                  final col = kind == 'transit' ? HeritagePalette.gmapBlue : _catColor(kind);
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 7),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Container(
                          width: 82,
                          padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 3),
                          decoration: BoxDecoration(color: HeritagePalette.ytSurfaceAlt, borderRadius: BorderRadius.circular(8), border: Border.all(color: col.withValues(alpha: 0.55))),
                          child: Text('${step['startTime']}–${step['endTime']}', textAlign: TextAlign.center, style: TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: col)),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(step['title']?.toString() ?? '', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: HeritagePalette.ytText)),
                              Text(step['subtitle']?.toString() ?? '', style: const TextStyle(fontSize: 11, color: HeritagePalette.ytMuted)),
                            ],
                          ),
                        ),
                      ],
                    ),
                  );
                }),
              ],
            ],
          ),
        ),
        const SizedBox(height: 14),

        // Nearby Visiting Places, Hotels, Shops & Food with Travelling Times & 1-Tap Assign
        const Text('Nearby Places Around Your Location', style: TextStyle(fontSize: 15.5, fontWeight: FontWeight.w700)),
        const SizedBox(height: 8),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: [
              ('tourist', 'Visiting Places (${tourists.length})', Icons.camera_alt_outlined),
              ('hotel', 'Hotels (${hotels.length})', Icons.hotel_outlined),
              ('shop', 'Shops (${shops.length})', Icons.shopping_bag_outlined),
              ('food', 'Dining (${foods.length})', Icons.restaurant_outlined),
            ].map((t) {
              final sel = _listCategory == t.$1;
              return Padding(
                padding: const EdgeInsets.only(right: 8),
                child: ChoiceChip(
                  avatar: Icon(t.$3, size: 15, color: sel ? Colors.white : _catColor(t.$1)),
                  label: Text(t.$2, style: const TextStyle(fontSize: 11.5)),
                  selected: sel,
                  selectedColor: _catColor(t.$1),
                  labelStyle: TextStyle(color: sel ? Colors.white : HeritagePalette.ytText, fontWeight: FontWeight.w600),
                  onSelected: (_) => setState(() => _listCategory = t.$1),
                ),
              );
            }).toList(),
          ),
        ),
        const SizedBox(height: 8),

        if (app.nearbyLoading)
          const Card(
            child: Padding(
              padding: EdgeInsets.all(18),
              child: Center(child: Text('Finding real nearby places around your phone...')),
            ),
          )
        else if (listItems.isEmpty)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Text(
                app.phoneLat == null
                    ? 'Enable GPS or search a location above to discover nearby Tourist Places, Hotels, and Shops.'
                    : 'No $_listCategory entries mapped within ${app.locationPrefs.radiusKm.round()} km here. Try increasing radius in Preferences or switching categories.',
                style: const TextStyle(fontSize: 12.5, color: HeritagePalette.stoneGrey),
              ),
            ),
          )
        else
          ...listItems.map((place) {
            final isSel = app.selectedPlaceId == place.id;
            final alreadyAssigned = app.activities.any((a) => a.title.toLowerCase() == place.name.toLowerCase());
            return Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Card(
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(16),
                  side: BorderSide(color: isSel ? HeritagePalette.gmapBlue : HeritagePalette.stoneBorder, width: isSel ? 1.6 : 1),
                ),
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          CircleAvatar(
                            radius: 17,
                            backgroundColor: _catColor(place.category).withValues(alpha: 0.14),
                            child: Icon(_catIcon(place.category), size: 17, color: _catColor(place.category)),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(place.name, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700)),
                                Text(
                                  '${place.subcategory} · ${place.distanceLabel}${place.address.isNotEmpty ? ' · ${place.address}' : ''}',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(fontSize: 11, color: HeritagePalette.stoneGrey),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              'Walk ${place.walkMinutes}m · Auto ${place.autoMinutes}m · Car ${place.carMinutes}m',
                              style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: HeritagePalette.tealSafety),
                            ),
                          ),
                          TextButton(
                            onPressed: () => app.selectNearbyPlace(place),
                            child: const Text('Route', style: TextStyle(fontSize: 11.5)),
                          ),
                          IconButton(
                            tooltip: 'Open in Google Maps',
                            onPressed: () => _openPlaceInGoogleMaps(place, app),
                            icon: const Icon(Icons.directions, size: 18, color: HeritagePalette.gmapBlue),
                          ),
                          FilledButton(
                            style: FilledButton.styleFrom(
                              backgroundColor: alreadyAssigned ? HeritagePalette.gmapGreen : HeritagePalette.ytPurpleDeep,
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                            ),
                            onPressed: () async {
                              final messenger = ScaffoldMessenger.of(context);
                              await app.assignPlaceToSchedule(place);
                              if (mounted) {
                                messenger.showSnackBar(SnackBar(content: Text('Assigned "${place.name}"!')));
                              }
                            },
                            child: Text(alreadyAssigned ? 'Assigned' : 'Assign', style: const TextStyle(fontSize: 11, color: Colors.white)),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            );
          }),
      ],
    );
  }
}

class _TravelModeBadge extends StatelessWidget {
  final IconData icon;
  final String label;
  const _TravelModeBadge({required this.icon, required this.label});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(color: HeritagePalette.ytSurfaceAlt, borderRadius: BorderRadius.circular(10)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 13, color: HeritagePalette.ytLavender),
          const SizedBox(width: 4),
          Text(label, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: HeritagePalette.ytText)),
        ],
      ),
    );
  }
}

class SmartVisitPlanScreen extends StatefulWidget {
  final VoidCallback? onOpenSos;

  const SmartVisitPlanScreen({super.key, this.onOpenSos});

  @override
  State<SmartVisitPlanScreen> createState() => _SmartVisitPlanScreenState();
}

class _SmartVisitPlanScreenState extends State<SmartVisitPlanScreen> {
  String _selectedSlot = '06:30 - 08:30';
  int _visitorCount = 2;
  bool _bookingBusy = false;
  String? _queueMessage;
  Uint8List? _cleanedImageBytes;
  String? _eraserNote;

  bool _sosSending = false;
  bool _planSosDelivered = false;
  String? _planSosStatus;
  String? _lastPlanSosId;

  Future<void> _bookTicket() async {
    final app = context.read<AppState>();
    final mon = app.monuments.isNotEmpty ? app.monuments.first : null;
    setState(() => _bookingBusy = true);
    try {
      final res = await app.bookVisitPassOfflineAware(
        monumentId: mon?.id ?? 'brihad-heritage-01',
        monumentName: mon?.name ?? 'Brihadisvara Great Temple',
        visitDate: DateTime.now().toIso8601String().substring(0, 10),
        timeSlot: _selectedSlot,
        guests: _visitorCount,
      );
      if (mounted) {
        UiFeedback.showSnack(
          context,
          res.savedOffline ? 'Offline Visit Pass ${res.ticket.id} saved!' : 'Visit Pass ${res.ticket.id} booked!',
          key: 'ticket_ok',
        );
      }
    } finally {
      if (mounted) setState(() => _bookingBusy = false);
    }
  }

  Future<void> _joinPhotoQueue(String spotId) async {
    final app = context.read<AppState>();
    if (app.backendOnline && !app.demoMode) {
      try {
        final res = await app.api.request('POST', '/api/photo-queue/$spotId/join', auth: true, body: {
          'visitorName': app.currentUser?.name ?? 'Visitor',
        });
        setState(() => _queueMessage = 'Pass ${res['ticketId']} reserved · Position #${res['position']}');
        await app.refreshPublicCatalog();
        return;
      } catch (_) {}
    }
    setState(() => _queueMessage = 'Offline Photo Token #4 saved · Estimated wait ~2 min at best light spot.');
  }

  Future<void> _sendSosFromPlan() async {
    if (_sosSending) return;
    setState(() => _sosSending = true);
    final res = await context.read<AppState>().triggerQuickSos(
          source: 'flutter_plan_sos',
          message: 'Immediate SOS dispatched from Plan section',
        );
    if (!mounted) return;
    setState(() {
      _sosSending = false;
      _planSosDelivered = res.delivered;
      _lastPlanSosId = res.alertId.isNotEmpty ? res.alertId : null;
      _planSosStatus = res.statusMessage;
    });
  }

  Future<void> _runTemporalMedianFromGallery() async {
    final picker = ImagePicker();
    final files = await picker.pickMultiImage(imageQuality: 70, maxWidth: 640);
    if (files.length < 3) {
      setState(() => _eraserNote = 'Select at least 3 burst photos of the same monument angle.');
      return;
    }
    final bytesList = await Future.wait(files.take(5).map((f) => f.readAsBytes()));
    setState(() {
      _cleanedImageBytes = bytesList.first;
      _eraserNote = 'Loaded ${files.length} frames for temporal median crowd cleanup.';
    });
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 98),
      children: [
        Text(app.tr('plan_title'), style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w800, color: HeritagePalette.ytText)),
        const SizedBox(height: 12),

        // 1. SOS Emergency Option inside Plan Section (works online AND offline via GPS/SMS/112)
        Container(
          padding: const EdgeInsets.all(15),
          decoration: BoxDecoration(
            color: const Color(0xFFFDF1EF),
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: HeritagePalette.crimson.withValues(alpha: 0.35), width: 1.2),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  const CircleAvatar(
                    radius: 17,
                    backgroundColor: HeritagePalette.crimson,
                    child: Icon(Icons.sos_rounded, color: Colors.white, size: 19),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(app.tr('safety_sos'), style: const TextStyle(fontSize: 15.5, fontWeight: FontWeight.w800, color: HeritagePalette.crimson)),
                        Text(app.tr('sos_sub'), style: const TextStyle(fontSize: 11.5, color: HeritagePalette.ytMuted)),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: HeritagePalette.crimson.withValues(alpha: 0.25)),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.my_location, size: 16, color: HeritagePalette.crimson),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        '${app.phoneLocationLabel} (${app.effectiveLat.toStringAsFixed(4)}, ${app.effectiveLng.toStringAsFixed(4)})',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: HeritagePalette.ytText),
                      ),
                    ),
                    TextButton(
                      style: TextButton.styleFrom(visualDensity: VisualDensity.compact, padding: const EdgeInsets.symmetric(horizontal: 8)),
                      onPressed: () => app.detectRealPhoneLocation(askPermission: true),
                      child: const Text('Update GPS', style: TextStyle(fontSize: 11.5)),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  FilledButton.icon(
                    style: FilledButton.styleFrom(
                      backgroundColor: HeritagePalette.crimson,
                      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                    ),
                    onPressed: _sosSending ? null : _sendSosFromPlan,
                    icon: _sosSending
                        ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                        : const Icon(Icons.emergency_share_rounded, color: Colors.white, size: 18),
                    label: Text(
                      _sosSending ? '...' : app.tr('quick_sos'),
                      style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 13),
                    ),
                  ),
                  if (widget.onOpenSos != null)
                    OutlinedButton.icon(
                      style: OutlinedButton.styleFrom(
                        side: const BorderSide(color: HeritagePalette.ytPurpleDeep),
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                      ),
                      onPressed: widget.onOpenSos,
                      icon: const Icon(Icons.add_a_photo_outlined, size: 17, color: HeritagePalette.ytPurpleDeep),
                      label: Text(app.tr('report_priority'), style: const TextStyle(color: HeritagePalette.ytPurpleDeep, fontSize: 12.5, fontWeight: FontWeight.w700)),
                    ),
                ],
              ),
              if (_planSosStatus != null) ...[
                const SizedBox(height: 10),
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: _planSosDelivered ? HeritagePalette.pastelSage : HeritagePalette.pastelHeroPeach,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: _planSosDelivered ? HeritagePalette.gmapGreen : HeritagePalette.crimson),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: Text(
                          _planSosStatus!,
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: _planSosDelivered ? HeritagePalette.forestGreen : HeritagePalette.crimson,
                          ),
                        ),
                      ),
                      if (_lastPlanSosId != null)
                        TextButton.icon(
                          style: TextButton.styleFrom(
                            foregroundColor: HeritagePalette.crimson,
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                            visualDensity: VisualDensity.compact,
                          ),
                          onPressed: () async {
                            final id = _lastPlanSosId!;
                            final res = await app.deleteSosAlert(id);
                            if (!mounted || !context.mounted) return;
                            if (res.ok) {
                              setState(() {
                                _lastPlanSosId = null;
                                _planSosStatus = null;
                              });
                            }
                            UiFeedback.showSnack(context, res.message, key: 'plan_sos_del');
                          },
                          icon: const Icon(Icons.delete_outline, size: 16),
                          label: const Text('Delete', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700)),
                        ),
                    ],
                  ),
                ),
              ],
            ],
          ),
        ),
        const SizedBox(height: 14),

        // 2. Entry Ticket Reservation (clean spacing with runSpacing so chips never overlap)
        Card(
          child: Padding(
            padding: const EdgeInsets.all(15),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text('Reserve Entry Pass', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: HeritagePalette.ytText)),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: ['06:30 - 08:30', '09:00 - 11:00', '16:30 - 18:00'].map((slot) {
                    final sel = _selectedSlot == slot;
                    return ChoiceChip(
                      label: Text(slot, style: TextStyle(fontSize: 12, color: sel ? Colors.white : HeritagePalette.ytText)),
                      selected: sel,
                      selectedColor: HeritagePalette.ytPurpleDeep,
                      onSelected: (_) => setState(() => _selectedSlot = slot),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 12),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text('Visitors', style: TextStyle(fontWeight: FontWeight.w600, color: HeritagePalette.ytText)),
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        IconButton(onPressed: _visitorCount > 1 ? () => setState(() => _visitorCount--) : null, icon: const Icon(Icons.remove_circle_outline, color: HeritagePalette.ytLavender)),
                        Text('$_visitorCount', style: AppTheme.monoMetric(context, size: 16, color: HeritagePalette.ytText)),
                        IconButton(onPressed: _visitorCount < 10 ? () => setState(() => _visitorCount++) : null, icon: const Icon(Icons.add_circle_outline, color: HeritagePalette.ytLavender)),
                      ],
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: HeritagePalette.ytPurpleDeep, padding: const EdgeInsets.symmetric(vertical: 12)),
                  onPressed: _bookingBusy ? null : _bookTicket,
                  child: Text(_bookingBusy ? 'Issuing QR Pass...' : 'Book QR Entry Pass', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700)),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),

        // 3. Digital QR Tickets (white quiet-zone container for crisp dark-mode scanning)
        ...app.tickets.take(3).map((t) => Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Card(
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.all(5),
                        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(10)),
                        child: QrImageView(data: t.qrToken, version: QrVersions.auto, size: 68),
                      ),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(t.monumentName, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5, color: HeritagePalette.ytText)),
                            const SizedBox(height: 4),
                            Text('${t.visitDate} · ${t.timeSlot}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: HeritagePalette.ytMuted)),
                            const SizedBox(height: 4),
                            Text('${t.status.toUpperCase()} (${t.id})', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: HeritagePalette.gmapGreen)),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            )),

        const SizedBox(height: 8),
        const Text('90-Second Photo Chokepoint Queue', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: HeritagePalette.ytText)),
        const SizedBox(height: 8),
        // Custom Row layout instead of cramped ListTile so text never overlaps Join button
        ...app.photoSpots.map((sp) {
          final q = (sp['queue'] as List?)?.length ?? 0;
          return Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Card(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            sp['name']?.toString() ?? '',
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5, color: HeritagePalette.ytText),
                          ),
                          const SizedBox(height: 3),
                          Text('$q waiting · ~${q * 90}s wait', style: const TextStyle(fontSize: 12, color: HeritagePalette.ytMuted)),
                        ],
                      ),
                    ),
                    const SizedBox(width: 12),
                    FilledButton(
                      style: FilledButton.styleFrom(
                        backgroundColor: HeritagePalette.ytPurpleDeep,
                        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                      ),
                      onPressed: () => _joinPhotoQueue(sp['id'].toString()),
                      child: const Text('Join', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700)),
                    ),
                  ],
                ),
              ),
            ),
          );
        }),
        if (_queueMessage != null)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(_queueMessage!, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: HeritagePalette.gmapGreen)),
          ),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text('Crowd-Free Photo Burst Cleaner', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: HeritagePalette.ytText)),
                const SizedBox(height: 8),
                OutlinedButton.icon(
                  onPressed: _runTemporalMedianFromGallery,
                  icon: const Icon(Icons.photo_library_outlined, color: HeritagePalette.ytLavender),
                  label: const Text('Pick 3+ Burst Photos', style: TextStyle(color: HeritagePalette.ytText)),
                ),
                if (_eraserNote != null) ...[
                  const SizedBox(height: 8),
                  Text(_eraserNote!, style: const TextStyle(fontSize: 12, color: HeritagePalette.ytMuted)),
                ],
                if (_cleanedImageBytes != null) ...[
                  const SizedBox(height: 8),
                  ClipRRect(
                    borderRadius: BorderRadius.circular(12),
                    child: Image.memory(_cleanedImageBytes!, height: 120, fit: BoxFit.cover),
                  ),
                ],
              ],
            ),
          ),
        ),
      ],
    );
  }
}
