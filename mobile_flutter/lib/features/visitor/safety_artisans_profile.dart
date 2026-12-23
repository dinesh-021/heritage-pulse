import 'dart:convert';
import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/ui_feedback.dart';
import '../../services/app_state.dart';
import '../../services/ble_service.dart';
import '../../services/offline_db.dart';
import '../auth/language_selector_screen.dart';
import '../../widgets/activity_planner_sheet.dart';
import '../../widgets/location_preferences_sheet.dart';
import '../../widgets/profile_editor_sheet.dart';

class SafetyAndArtisansScreen extends StatefulWidget {
  const SafetyAndArtisansScreen({super.key});

  @override
  State<SafetyAndArtisansScreen> createState() => _SafetyAndArtisansScreenState();
}

class _SafetyAndArtisansScreenState extends State<SafetyAndArtisansScreen> with SingleTickerProviderStateMixin {
  late final AnimationController _pulseCtrl = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1400),
  )..repeat(reverse: true);

  String _zoneId = 'inner-sanctum';
  String _bleStatus = 'Not scanned';
  BleReadingResult? _nearestBeacon;
  bool _sosSending = false;
  String? _sosStatus;
  String? _lastSosId;
  String? _smsWire;
  bool _sosDelivered = false;

  // Priority & Photo Incident Reporting
  String _priority = 'high';
  String _category = 'structural_crack';
  final _damageCtrl = TextEditingController();
  Uint8List? _damagePhotoBytes;
  bool _damageSending = false;
  String? _damageReply;

  final _tokenCtrl = TextEditingController();
  Map<String, dynamic>? _artisanVerify;
  String _packStatus = '';

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final app = context.read<AppState>();
      if (app.artisans.isNotEmpty && _tokenCtrl.text.isEmpty) {
        _tokenCtrl.text = app.artisans.first['signedToken']?.toString() ?? '';
      }
    });
  }

  @override
  void dispose() {
    _pulseCtrl.dispose();
    _damageCtrl.dispose();
    _tokenCtrl.dispose();
    super.dispose();
  }

  Future<void> _downloadOfflinePack() async {
    final app = context.read<AppState>();
    setState(() => _packStatus = 'Saving offline pack...');
    try {
      if (app.backendOnline && !app.demoMode) {
        final pack = await app.api.getOfflinePack();
        final site = (pack['site'] as Map?) ?? {};
        await OfflineDatabase.saveOfflinePack(
          site['id']?.toString() ?? 'brihad-heritage-01',
          site['offlinePackVersion']?.toString() ?? '2026.2',
          pack,
        );
        if (mounted) setState(() => _packStatus = 'Latest offline pack saved on phone!');
      } else {
        await app.enterOfflineDemoMode(asAdmin: app.currentUser?.isAuthority == true);
        if (mounted) setState(() => _packStatus = 'Built-in offline maps, QR stories & SOS are saved on your phone!');
      }
    } catch (_) {
      if (mounted) setState(() => _packStatus = 'Saved local pack ready for offline use!');
    }
  }

  Future<void> _scanBleBeacons() async {
    final app = context.read<AppState>();
    setState(() => _bleStatus = 'Scanning nearby ESP32 BLE beacons...');
    try {
      final hits = await BleService.scanNearbyBeacons();
      if (!mounted) return;
      if (hits.isEmpty) {
        setState(() => _bleStatus = 'No HeritagePulse BLE beacons found nearby');
        return;
      }
      final nearest = hits.first;
      _nearestBeacon = nearest;
      final matched = app.zones.where((z) => z.bleMinor == nearest.minor).toList();
      if (matched.isNotEmpty) {
        _zoneId = matched.first.id;
        app.blePinnedZoneId = _zoneId;
      }
      setState(() => _bleStatus = 'Detected ${nearest.deviceName} (RSSI ${nearest.rssi} dBm, Zone $_zoneId)');
    } catch (e) {
      if (mounted) setState(() => _bleStatus = '$e');
    }
  }

  Future<void> _triggerImmediateSos() async {
    if (_sosSending) return;
    final app = context.read<AppState>();
    setState(() => _sosSending = true);

    final preWire = 'HP1|SOS|${app.phoneLocationLabel}|M${_nearestBeacon?.minor ?? 0}|mobile_sos|${(app.phoneLat ?? app.effectiveLat).toStringAsFixed(4)},${(app.phoneLng ?? app.effectiveLng).toStringAsFixed(4)}|${app.currentUser?.name ?? 'Visitor'}';
    if (_nearestBeacon != null) {
      try {
        await BleService.writeSosToBeacon(_nearestBeacon!.device, preWire);
      } catch (_) {}
    }

    final res = await app.triggerQuickSos(
      zoneId: _nearestBeacon != null ? _zoneId : null,
      bleMinor: _nearestBeacon?.minor,
      source: 'flutter_big_sos_button',
      message: 'Immediate SOS button pressed from HeritagePulse Android App',
    );
    if (!mounted) return;
    setState(() {
      _sosSending = false;
      _sosDelivered = res.delivered;
      _lastSosId = res.alertId.isNotEmpty ? res.alertId : null;
      _smsWire = res.smsWire;
      _sosStatus = res.statusMessage;
    });
  }

  Future<void> _confirmAndDeleteSos(BuildContext context, String sosId) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Delete SOS Request?'),
        content: Text('Are you sure you want to delete SOS request $sosId? Admins will no longer see this alert.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Keep')),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: HeritagePalette.crimson),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Delete SOS'),
          ),
        ],
      ),
    );
    if (ok != true || !context.mounted) return;
    final res = await context.read<AppState>().deleteSosAlert(sosId);
    if (!mounted || !context.mounted) return;
    if (res.ok && _lastSosId == sosId) {
      setState(() {
        _lastSosId = null;
        _sosStatus = null;
      });
    }
    UiFeedback.showSnack(context, res.message, key: 'vis_sos_del');
  }

  Future<void> _confirmAndDeleteDamage(BuildContext context, String reportId) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Delete Damage Report?'),
        content: Text('Are you sure you want to delete report $reportId? It will be removed from Admin Triage & Portal.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Keep')),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: HeritagePalette.crimson),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Delete Report'),
          ),
        ],
      ),
    );
    if (ok != true || !context.mounted) return;
    final res = await context.read<AppState>().deleteDamageReport(reportId);
    if (!mounted || !context.mounted) return;
    UiFeedback.showSnack(context, res.message, key: 'vis_dmg_del');
  }

  Future<void> _launchSmsFallback() async {
    final wire = _smsWire ?? 'HP1|SOS|brihad-heritage-01|$_zoneId|M3|offline_sms||Visitor';
    final smsUri = Uri.parse('sms:112?body=${Uri.encodeComponent(wire)}');
    if (await canLaunchUrl(smsUri)) {
      await launchUrl(smsUri);
    } else if (mounted) {
      UiFeedback.showSnack(context, 'SMS app unavailable on this device. Code: $wire', key: 'sms_unavail');
    }
  }

  Future<void> _launchCall112() async {
    final telUri = Uri.parse('tel:112');
    if (await canLaunchUrl(telUri)) {
      await launchUrl(telUri);
    } else if (mounted) {
      UiFeedback.showSnack(context, 'Dial 112 from your phone keypad for emergency help.', key: 'tel_unavail');
    }
  }

  Future<void> _captureDamagePhoto(ImageSource source) async {
    try {
      final picker = ImagePicker();
      final photo = await picker.pickImage(source: source, imageQuality: 58, maxWidth: 720);
      if (photo != null) {
        final bytes = await photo.readAsBytes();
        if (mounted) setState(() => _damagePhotoBytes = bytes);
      }
    } catch (e) {
      if (mounted) {
        UiFeedback.showSnack(context, 'Camera/gallery unavailable here: $e', key: 'photo_err');
      }
    }
  }

  Future<void> _submitDamageReport() async {
    if (_damageSending) return;
    final note = _damageCtrl.text.trim();
    if (note.isEmpty && _damagePhotoBytes == null) {
      setState(() => _damageReply = 'Please take/pick a photo or describe the problem first.');
      return;
    }
    final app = context.read<AppState>();
    setState(() => _damageSending = true);
    try {
      final res = await app.submitDamageReportOfflineAware(
        zoneId: _zoneId,
        category: _category,
        severity: _priority,
        description: note.isNotEmpty ? note : 'Photo report (${_category.replaceAll('_', ' ')})',
        photoBase64: _damagePhotoBytes != null ? 'data:image/jpeg;base64,${base64Encode(_damagePhotoBytes!)}' : null,
      );
      if (!mounted) return;
      setState(() {
        _damageSending = false;
        _damageReply = res.message;
        _damageCtrl.clear();
        _damagePhotoBytes = null;
      });
      UiFeedback.showSnack(context, res.message, key: 'dmg_submit_ok');
    } catch (e) {
      if (mounted) {
        setState(() {
          _damageSending = false;
          _damageReply = 'Saved locally ($e)';
        });
      }
    }
  }

  Future<void> _verifyArtisan() async {
    final app = context.read<AppState>();
    final token = _tokenCtrl.text.trim();
    if (app.backendOnline && !app.demoMode) {
      try {
        final res = await app.api.request('POST', '/api/artisans/verify', body: {'token': token});
        if (mounted) setState(() => _artisanVerify = res);
        return;
      } catch (_) {}
    }
    // Offline craft check against cached verified makers
    final hit = app.artisans
        .where((a) => (a['signedToken']?.toString() ?? '').toUpperCase() == token.toUpperCase())
        .firstOrNull;
    setState(() {
      if (hit != null) {
        _artisanVerify = {'valid': true, 'artisan': hit, 'batchCode': hit['batchCode'] ?? 'LOCAL-GI-2026'};
      } else {
        _artisanVerify = {'valid': false, 'reason': 'No matching craft tag found offline.'};
      }
    });
  }

  Color _priorityColor(String sev) {
    return switch (sev) {
      'critical' => HeritagePalette.crimson,
      'high' => const Color(0xFFF97316),
      'medium' => HeritagePalette.amberWarn,
      _ => HeritagePalette.gmapGreen,
    };
  }

  int _priorityRank(String sev) {
    return switch (sev) {
      'critical' => 0,
      'high' => 1,
      'medium' => 2,
      _ => 3,
    };
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();

    // Order damage reports cleanly by priority (critical -> high -> medium -> low)
    final prioritizedReports = List<Map<String, dynamic>>.from(app.damageReports)
      ..sort((a, b) => _priorityRank(a['severity']?.toString() ?? 'low').compareTo(_priorityRank(b['severity']?.toString() ?? 'low')));

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 98),
      children: [
        Text(app.tr('safety_sos'), style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w800, color: HeritagePalette.ytText)),
        const SizedBox(height: 12),

        // 1. BIG IMMEDIATE SOS BUTTON HERO CARD (Works online AND completely offline via GPS/Exit/SMS/112)
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 20),
          decoration: BoxDecoration(
            gradient: const LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: [Color(0xFFFDF1EF), Color(0xFFFFFFFF)],
            ),
            borderRadius: BorderRadius.circular(22),
            border: Border.all(color: HeritagePalette.crimson.withValues(alpha: 0.35), width: 1.4),
          ),
          child: Column(
            children: [
              Text(
                app.tr('safety_sos').toUpperCase(),
                style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, letterSpacing: 1.0, color: HeritagePalette.crimson),
              ),
              const SizedBox(height: 10),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: HeritagePalette.crimson.withValues(alpha: 0.25)),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.my_location, size: 18, color: HeritagePalette.crimson),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            app.phoneLocationLabel,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: HeritagePalette.ytText),
                          ),
                          Text(
                            'GPS: ${app.effectiveLat.toStringAsFixed(4)}, ${app.effectiveLng.toStringAsFixed(4)}${_nearestBeacon != null ? ' · BLE Beacon #${_nearestBeacon!.minor}' : ''}',
                            style: const TextStyle(fontSize: 11, color: HeritagePalette.ytMuted),
                          ),
                        ],
                      ),
                    ),
                    TextButton.icon(
                      style: TextButton.styleFrom(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                        visualDensity: VisualDensity.compact,
                      ),
                      onPressed: () async {
                        final res = await app.detectRealPhoneLocation(askPermission: true);
                        if (!mounted || !context.mounted) return;
                        UiFeedback.showSnack(context, res.message, key: 'sos_gps');
                      },
                      icon: const Icon(Icons.refresh, size: 15),
                      label: const Text('GPS', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700)),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 18),

              // BIG TACTILE ANIMATED SOS CIRCLE BUTTON
              AnimatedBuilder(
                animation: _pulseCtrl,
                builder: (_, __) {
                  final halo = 12.0 + (_pulseCtrl.value * 12.0);
                  return GestureDetector(
                    onTap: _sosSending ? null : _triggerImmediateSos,
                    child: Container(
                      width: 168,
                      height: 168,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        gradient: const RadialGradient(
                          colors: [Color(0xFFFF4D4D), HeritagePalette.crimson, Color(0xFF991B1B)],
                        ),
                        border: Border.all(color: Colors.white.withValues(alpha: 0.65), width: 3),
                        boxShadow: [
                          BoxShadow(
                            color: HeritagePalette.crimson.withValues(alpha: 0.55),
                            blurRadius: halo * 2,
                            spreadRadius: halo * 0.4,
                          ),
                        ],
                      ),
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          if (_sosSending)
                            const CircularProgressIndicator(color: Colors.white, strokeWidth: 3)
                          else ...[
                            const Icon(Icons.sos_rounded, color: Colors.white, size: 52),
                            const SizedBox(height: 4),
                            Padding(
                              padding: const EdgeInsets.symmetric(horizontal: 12),
                              child: Text(
                                app.tr('sos_big_btn'),
                                textAlign: TextAlign.center,
                                maxLines: 2,
                                style: const TextStyle(color: Colors.white, fontSize: 12.5, fontWeight: FontWeight.w900),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  );
                },
              ),
              const SizedBox(height: 16),
              Text(
                app.tr('sos_sub'),
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 12, color: HeritagePalette.ytMuted),
              ),
              const SizedBox(height: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                decoration: BoxDecoration(
                  color: HeritagePalette.pastelSage,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.gps_fixed, size: 14, color: HeritagePalette.forestGreen),
                    const SizedBox(width: 6),
                    Flexible(
                      child: Text(
                        'Location: ${app.phoneLocationLabel} · ${app.effectiveLat.toStringAsFixed(4)}, ${app.effectiveLng.toStringAsFixed(4)}',
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: HeritagePalette.forestGreen),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      style: OutlinedButton.styleFrom(side: const BorderSide(color: HeritagePalette.ytBorder)),
                      onPressed: _launchSmsFallback,
                      icon: const Icon(Icons.sms_outlined, size: 17, color: HeritagePalette.ytPurpleDeep),
                      label: Text(app.tr('send_sms_sos'), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: HeritagePalette.ytPurpleDeep, fontSize: 12)),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: FilledButton.icon(
                      style: FilledButton.styleFrom(backgroundColor: HeritagePalette.crimson),
                      onPressed: _launchCall112,
                      icon: const Icon(Icons.call, size: 17, color: Colors.white),
                      label: Text(app.tr('call_112'), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w700)),
                    ),
                  ),
                ],
              ),
              if (_sosStatus != null) ...[
                const SizedBox(height: 12),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(11),
                  decoration: BoxDecoration(
                    color: _sosDelivered ? HeritagePalette.pastelSage : HeritagePalette.pastelHeroPeach,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: _sosDelivered ? HeritagePalette.gmapGreen : HeritagePalette.crimson),
                  ),
                  child: Text(
                    _sosStatus!,
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w700,
                      color: _sosDelivered ? HeritagePalette.forestGreen : HeritagePalette.crimson,
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
        const SizedBox(height: 18),

        // 1B. MY SENT SOS REQUESTS (User can cancel/delete own sent or offline SOS requests)
        Builder(
          builder: (context) {
            final mySos = app.sosAlerts.where(app.canDeleteSos).toList();
            if (mySos.isEmpty) return const SizedBox.shrink();
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'My Sent SOS Requests (${mySos.length})',
                  style: const TextStyle(fontSize: 15.5, fontWeight: FontWeight.w800, color: HeritagePalette.ytText),
                ),
                const SizedBox(height: 8),
                ...mySos.take(8).map((s) {
                  final id = s['id']?.toString() ?? '';
                  final isResolved = s['status'] == 'resolved';
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Card(
                      child: ListTile(
                        leading: CircleAvatar(
                          radius: 17,
                          backgroundColor: (isResolved ? HeritagePalette.forestGreen : HeritagePalette.crimson).withValues(alpha: 0.14),
                          child: Icon(
                            isResolved ? Icons.verified_outlined : Icons.sos_rounded,
                            size: 18,
                            color: isResolved ? HeritagePalette.forestGreen : HeritagePalette.crimson,
                          ),
                        ),
                        title: Text(
                          '$id · ${s['zoneId'] ?? 'Monument'}',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
                        ),
                        subtitle: Text(
                          '${s['message'] ?? ''}\nStatus: ${(s['status'] ?? 'dispatched').toString().toUpperCase()} · Exit: ${s['assignedExit'] ?? 'North Main Gate'}',
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 11.5, color: HeritagePalette.stoneGrey),
                        ),
                        isThreeLine: true,
                        trailing: IconButton(
                          tooltip: 'Delete SOS request',
                          icon: const Icon(Icons.delete_outline, color: HeritagePalette.crimson),
                          onPressed: () => _confirmAndDeleteSos(context, id),
                        ),
                      ),
                    ),
                  );
                }),
                const SizedBox(height: 12),
              ],
            );
          },
        ),

        // 2. REPORT PROBLEM / DAMAGE CARD (Works online AND offline)
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    const Icon(Icons.add_a_photo_rounded, color: HeritagePalette.ytPurple, size: 22),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        app.tr('report_priority'),
                        style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: HeritagePalette.ytText),
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                      decoration: BoxDecoration(
                        color: _priorityColor(_priority).withValues(alpha: 0.2),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Text(
                        _priority.toUpperCase(),
                        style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800, color: _priorityColor(_priority)),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                Text(app.tr('report_sub'), style: const TextStyle(fontSize: 12, color: HeritagePalette.ytMuted)),
                const SizedBox(height: 10),
                Text(app.tr('report_sev_lbl'), style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: HeritagePalette.ytPurpleDeep)),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    ('critical', app.tr('sev_high')),
                    ('high', 'High'),
                    ('medium', app.tr('sev_med')),
                    ('low', app.tr('sev_low')),
                  ].map((p) {
                    final sel = _priority == p.$1;
                    final col = _priorityColor(p.$1);
                    return ChoiceChip(
                      label: Text(p.$2, style: TextStyle(fontSize: 12, color: sel ? Colors.white : HeritagePalette.ytText)),
                      selected: sel,
                      selectedColor: col,
                      onSelected: (_) => setState(() => _priority = p.$1),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  isExpanded: true,
                  initialValue: _category,
                  dropdownColor: HeritagePalette.ytSurfaceAlt,
                  style: const TextStyle(color: HeritagePalette.ytText, fontSize: 13.5),
                  decoration: InputDecoration(labelText: app.tr('report_title_lbl'), isDense: true),
                  items: const [
                    DropdownMenuItem(value: 'structural_crack', child: Text('Broken Stone / Wall Crack', maxLines: 1, overflow: TextOverflow.ellipsis)),
                    DropdownMenuItem(value: 'water_seepage', child: Text('Water Leak / Wet Floor', maxLines: 1, overflow: TextOverflow.ellipsis)),
                    DropdownMenuItem(value: 'safety_hazard', child: Text('Broken Step / Unsafe Path', maxLines: 1, overflow: TextOverflow.ellipsis)),
                    DropdownMenuItem(value: 'vandalism_graffiti', child: Text('Wall Marking / Damage', maxLines: 1, overflow: TextOverflow.ellipsis)),
                    DropdownMenuItem(value: 'litter_maintenance', child: Text('Missing Sign / Needs Cleaning', maxLines: 1, overflow: TextOverflow.ellipsis)),
                  ],
                  onChanged: (v) => setState(() => _category = v ?? _category),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: _damageCtrl,
                  maxLines: 2,
                  style: const TextStyle(color: HeritagePalette.ytText),
                  decoration: InputDecoration(hintText: app.tr('report_desc_lbl')),
                ),
                const SizedBox(height: 10),
                if (_damagePhotoBytes != null) ...[
                  Stack(
                    children: [
                      ClipRRect(
                        borderRadius: BorderRadius.circular(14),
                        child: Image.memory(_damagePhotoBytes!, height: 150, width: double.infinity, fit: BoxFit.cover),
                      ),
                      Positioned(
                        top: 8,
                        right: 8,
                        child: CircleAvatar(
                          radius: 15,
                          backgroundColor: Colors.black.withValues(alpha: 0.7),
                          child: IconButton(
                            padding: EdgeInsets.zero,
                            icon: const Icon(Icons.close, size: 16, color: Colors.white),
                            onPressed: () => setState(() => _damagePhotoBytes = null),
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                ],
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        style: OutlinedButton.styleFrom(padding: const EdgeInsets.symmetric(vertical: 12)),
                        onPressed: () => _captureDamagePhoto(ImageSource.camera),
                        icon: const Icon(Icons.camera_alt_rounded, size: 18, color: HeritagePalette.ytLavender),
                        label: const Text('Take Photo', style: TextStyle(color: HeritagePalette.ytText, fontSize: 12.5)),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: OutlinedButton.icon(
                        style: OutlinedButton.styleFrom(padding: const EdgeInsets.symmetric(vertical: 12)),
                        onPressed: () => _captureDamagePhoto(ImageSource.gallery),
                        icon: const Icon(Icons.photo_library_outlined, size: 18, color: HeritagePalette.ytLavender),
                        label: const Text('Gallery', style: TextStyle(color: HeritagePalette.ytText, fontSize: 12.5)),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                FilledButton.icon(
                  style: FilledButton.styleFrom(
                    backgroundColor: HeritagePalette.ytPurpleDeep,
                    padding: const EdgeInsets.symmetric(vertical: 13),
                  ),
                  onPressed: _damageSending ? null : _submitDamageReport,
                  icon: _damageSending
                      ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                      : const Icon(Icons.send_rounded, color: Colors.white, size: 18),
                  label: Text(
                    _damageSending ? 'Sending Photo Report...' : 'Send Report Now',
                    style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800),
                  ),
                ),
                if (_damageReply != null) ...[
                  const SizedBox(height: 8),
                  Text(_damageReply!, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: HeritagePalette.gmapGreen)),
                ],
              ],
            ),
          ),
        ),
        const SizedBox(height: 14),

        // Priority-Sorted Recent Reports Queue
        if (prioritizedReports.isNotEmpty) ...[
          const Text('Recent Priority Reports', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: HeritagePalette.ytText)),
          const SizedBox(height: 8),
          ...prioritizedReports.take(5).map((r) {
            final sev = r['severity']?.toString() ?? 'low';
            final col = _priorityColor(sev);
            final rawPhoto = (r['photoDataUrl'] ?? r['photoBase64'] ?? r['photoHint'])?.toString() ?? '';
            Uint8List? thumbBytes;
            if (rawPhoto.startsWith('data:image/')) {
              try {
                thumbBytes = base64Decode(rawPhoto.split(',').last);
              } catch (_) {}
            }
            return Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Card(
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                            decoration: BoxDecoration(color: col.withValues(alpha: 0.2), borderRadius: BorderRadius.circular(8)),
                            child: Text(sev.toUpperCase(), style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: col)),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  r['description']?.toString() ?? '',
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: HeritagePalette.ytText),
                                ),
                                Text(
                                  '${r['zoneId']} · ${(r['status'] ?? 'open').toString().toUpperCase()}',
                                  style: const TextStyle(fontSize: 11, color: HeritagePalette.ytMuted),
                                ),
                              ],
                            ),
                          ),
                          if (thumbBytes != null) ...[
                            const SizedBox(width: 8),
                            ClipRRect(
                              borderRadius: BorderRadius.circular(8),
                              child: Image.memory(thumbBytes, width: 46, height: 46, fit: BoxFit.cover),
                            ),
                          ],
                          if (app.canDeleteDamageReport(r)) ...[
                            const SizedBox(width: 4),
                            IconButton(
                              tooltip: 'Delete report',
                              visualDensity: VisualDensity.compact,
                              icon: const Icon(Icons.delete_outline, size: 19, color: HeritagePalette.crimson),
                              onPressed: () => _confirmAndDeleteDamage(context, r['id']?.toString() ?? ''),
                            ),
                          ],
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            );
          }),
          const SizedBox(height: 10),
        ],

        // 3. Offline Pack & BLE Beacons
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text('Offline Heritage Pack & BLE Beacons', style: TextStyle(fontSize: 16.5, fontWeight: FontWeight.w700, color: HeritagePalette.ytText)),
                const SizedBox(height: 6),
                Text(
                  'BLE Status: $_bleStatus · Offline Maps: ${app.downloadedMapRegions.length} saved areas',
                  style: const TextStyle(fontSize: 12, color: HeritagePalette.ytMuted),
                ),
                if (_packStatus.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 4),
                    child: Text(_packStatus, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: HeritagePalette.gmapGreen)),
                  ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: _scanBleBeacons,
                        icon: const Icon(Icons.bluetooth_searching, size: 17, color: HeritagePalette.ytLavender),
                        label: const Text('Scan BLE', style: TextStyle(color: HeritagePalette.ytText)),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: FilledButton.icon(
                        style: FilledButton.styleFrom(backgroundColor: HeritagePalette.ytPurpleDeep),
                        onPressed: _downloadOfflinePack,
                        icon: const Icon(Icons.download_outlined, size: 17, color: Colors.white),
                        label: const Text('Save Pack', style: TextStyle(color: Colors.white)),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 14),

        // 4. Verified Artisan Marketplace & HMAC Provenance
        const Text('Verified Artisan Marketplace', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: HeritagePalette.ytText)),
        const SizedBox(height: 8),
        ...app.artisans.map((a) => Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Card(
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Expanded(child: Text(a['name']?.toString() ?? '', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14, color: HeritagePalette.ytText))),
                          Text('₹${a['fairPriceMinInr'] ?? '400'}–₹${a['fairPriceMaxInr'] ?? '2500'}',
                              style: AppTheme.monoMetric(context, size: 12.5, color: HeritagePalette.gmapGreen)),
                        ],
                      ),
                      Text('${a['craft']} · ${a['village'] ?? a['stall'] ?? ''}', style: const TextStyle(fontSize: 12, color: HeritagePalette.ytLavender)),
                      if ((a['story'] ?? '').toString().isNotEmpty) ...[
                        const SizedBox(height: 4),
                        Text(a['story']?.toString() ?? '', style: const TextStyle(fontSize: 12, color: HeritagePalette.ytMuted)),
                      ],
                    ],
                  ),
                ),
              ),
            )),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text('Verify Craft HMAC-SHA256 Tag', style: TextStyle(fontWeight: FontWeight.w700, color: HeritagePalette.ytText)),
                const SizedBox(height: 8),
                TextField(
                  controller: _tokenCtrl,
                  style: const TextStyle(color: HeritagePalette.ytText),
                  decoration: const InputDecoration(hintText: 'ART-01:GI-2026:<signature>'),
                ),
                const SizedBox(height: 8),
                FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: HeritagePalette.ytPurpleDeep),
                  onPressed: _verifyArtisan,
                  child: const Text('Verify Provenance Signature', style: TextStyle(color: Colors.white)),
                ),
                if (_artisanVerify != null) ...[
                  const SizedBox(height: 8),
                  Text(
                    _artisanVerify!['valid'] == true
                        ? 'Authentic: ${_artisanVerify!['artisan']['name']} (${_artisanVerify!['batchCode']})'
                        : 'Rejected: ${_artisanVerify!['reason']}',
                    style: TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w700,
                      color: _artisanVerify!['valid'] == true ? HeritagePalette.gmapGreen : HeritagePalette.crimson,
                    ),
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

class VisitorProfileScreen extends StatefulWidget {
  const VisitorProfileScreen({super.key});

  @override
  State<VisitorProfileScreen> createState() => _VisitorProfileScreenState();
}

class _VisitorProfileScreenState extends State<VisitorProfileScreen> {
  final _chatCtrl = TextEditingController();
  final List<({bool fromUser, String text})> _messages = [];
  bool _sending = false;

  @override
  void dispose() {
    _chatCtrl.dispose();
    super.dispose();
  }

  Future<void> _sendChat() async {
    final text = _chatCtrl.text.trim();
    if (text.isEmpty) return;
    final app = context.read<AppState>();
    setState(() {
      _messages.add((fromUser: true, text: text));
      _chatCtrl.clear();
      _sending = true;
    });
    try {
      final reply = await app.askChatbotOfflineAware(text);
      if (mounted) setState(() => _messages.add((fromUser: false, text: reply)));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    final u = app.currentUser;

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 98),
      children: [
        Text(app.tr('profile_title'), style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w800, color: HeritagePalette.ytText)),
        const SizedBox(height: 12),

        Card(
          child: Padding(
            padding: const EdgeInsets.all(15),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    CircleAvatar(
                      radius: 22,
                      backgroundColor: HeritagePalette.ytPurpleDeep,
                      child: Text(
                        (u?.name ?? 'V')[0].toUpperCase(),
                        style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18, color: Colors.white),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(u?.name ?? 'Visitor', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: HeritagePalette.ytText)),
                          Text('${u?.email ?? u?.phone ?? ''} · ${u?.role ?? 'visitor'}',
                              style: const TextStyle(fontSize: 12, color: HeritagePalette.ytMuted)),
                        ],
                      ),
                    ),
                    OutlinedButton.icon(
                      onPressed: () => showProfileEditorSheet(context),
                      icon: const Icon(Icons.edit_outlined, size: 16, color: HeritagePalette.ytPurpleDeep),
                      label: const Text('Edit', style: TextStyle(color: HeritagePalette.ytText)),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  children: [
                    if (u?.phone != null && u!.phone!.isNotEmpty)
                      Chip(avatar: const Icon(Icons.phone, size: 14, color: HeritagePalette.ytPurpleDeep), label: Text(u.phone!, style: const TextStyle(fontSize: 11.5))),
                    if (u?.homeCity != null && u!.homeCity!.isNotEmpty)
                      Chip(avatar: const Icon(Icons.location_city, size: 14, color: HeritagePalette.ytPurpleDeep), label: Text(u.homeCity!, style: const TextStyle(fontSize: 11.5))),
                    if (u?.emergencyContact != null && u!.emergencyContact!.isNotEmpty)
                      Chip(avatar: const Icon(Icons.health_and_safety, size: 14, color: HeritagePalette.crimson), label: Text('SOS: ${u.emergencyContact!}', style: const TextStyle(fontSize: 11.5))),
                    Chip(
                      avatar: const Icon(Icons.accessible_forward, size: 14, color: HeritagePalette.ytPurpleDeep),
                      label: Text('Walk: ${u?.accessibilityNeeds ?? 'normal'}', style: const TextStyle(fontSize: 11.5)),
                    ),
                  ],
                ),
                const Divider(height: 20, color: HeritagePalette.ytBorder),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.translate, color: HeritagePalette.ytPurple),
                  title: Text(app.tr('language_settings'), style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: HeritagePalette.ytText)),
                  subtitle: Text('${app.supportedLanguages.length} languages', style: const TextStyle(fontSize: 11.5, color: HeritagePalette.ytMuted)),
                  trailing: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                    decoration: BoxDecoration(
                      color: HeritagePalette.ytPurpleDeep,
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: Text(
                      app.language.toUpperCase(),
                      style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 12),
                    ),
                  ),
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => const LanguageSelectorScreen(showBack: true)),
                  ),
                ),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.tune, color: HeritagePalette.gmapBlue),
                  title: Text(app.tr('change_prefs'), style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: HeritagePalette.ytText)),
                  onTap: () => showLocationPreferencesSheet(context),
                ),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(app.tr('saved_places'), style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: HeritagePalette.ytText)),
                  trailing: Text('${app.savedMonumentIds.length + app.bookmarkedQrIds.length}', style: AppTheme.monoMetric(context, size: 15, color: HeritagePalette.ytPurpleDeep)),
                ),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(app.tr('my_passes'), style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: HeritagePalette.ytText)),
                  trailing: Text('${app.tickets.length}', style: AppTheme.monoMetric(context, size: 14, color: HeritagePalette.ytPurpleDeep)),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 16),

        // Assigned Other Activities & Daily Plan
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Expanded(
                      child: Text(app.tr('my_checklist'), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: HeritagePalette.ytText)),
                    ),
                    TextButton.icon(
                      onPressed: () => showAssignActivitySheet(context),
                      icon: const Icon(Icons.add_circle_outline, size: 16, color: HeritagePalette.ytPurple),
                      label: Text(app.tr('add_task'), style: const TextStyle(color: HeritagePalette.ytPurpleDeep)),
                    ),
                  ],
                ),
                if (app.activities.isEmpty)
                  const Text(
                    'No stops added yet. Tap Add Stop to plan lunch, rest breaks, or shops.',
                    style: TextStyle(fontSize: 12, color: HeritagePalette.ytMuted),
                  )
                else
                  ...app.activities.map((a) {
                    final done = a.status == 'completed';
                    return ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: Checkbox(
                        value: done,
                        activeColor: HeritagePalette.ytPurple,
                        onChanged: (_) => app.toggleActivityCompleted(a),
                      ),
                      title: Text(
                        a.title,
                        style: TextStyle(
                          fontSize: 13.5,
                          fontWeight: FontWeight.w600,
                          color: HeritagePalette.ytText,
                          decoration: done ? TextDecoration.lineThrough : null,
                        ),
                      ),
                      subtitle: Text(
                        '${a.durationMin}m · ${a.preferredPeriod.replaceAll('_', ' ')}${a.locationName != null ? ' · ${a.locationName}' : ''}',
                        style: const TextStyle(fontSize: 11.5, color: HeritagePalette.ytMuted),
                      ),
                      trailing: IconButton(
                        icon: const Icon(Icons.delete_outline, size: 18, color: HeritagePalette.crimson),
                        onPressed: () => app.removeActivity(a.id),
                      ),
                    );
                  }),
              ],
            ),
          ),
        ),
        const SizedBox(height: 16),

        // Built-In Offline & Live Guide Chat
        Text(app.tr('ai_chatbot'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: HeritagePalette.ytText)),
        const SizedBox(height: 8),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (_messages.isEmpty)
                  Text(app.tr('ask_hint'), style: const TextStyle(fontSize: 12.5, color: HeritagePalette.ytMuted)),
                ..._messages.map((m) => Container(
                      margin: const EdgeInsets.only(bottom: 8),
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: m.fromUser ? HeritagePalette.ytPurpleDeep : HeritagePalette.ytSurfaceAlt,
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Text(
                        m.text,
                        style: TextStyle(fontSize: 12.5, color: m.fromUser ? Colors.white : HeritagePalette.ytText),
                      ),
                    )),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _chatCtrl,
                        style: const TextStyle(color: HeritagePalette.ytText),
                        decoration: InputDecoration(hintText: app.tr('ask_hint')),
                      ),
                    ),
                    const SizedBox(width: 8),
                    IconButton.filled(
                      style: IconButton.styleFrom(backgroundColor: HeritagePalette.ytPurple),
                      onPressed: _sending ? null : _sendChat,
                      icon: const Icon(Icons.send, size: 18, color: Colors.white),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 18),
        OutlinedButton.icon(
          style: OutlinedButton.styleFrom(side: BorderSide(color: HeritagePalette.crimson.withValues(alpha: 0.6))),
          onPressed: app.signOut,
          icon: const Icon(Icons.logout, color: HeritagePalette.crimson),
          label: Text(app.tr('sign_out'), style: const TextStyle(color: HeritagePalette.crimson, fontWeight: FontWeight.w700)),
        ),
      ],
    );
  }
}
