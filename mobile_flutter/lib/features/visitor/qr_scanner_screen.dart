import 'dart:convert';
import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'package:provider/provider.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/ui_feedback.dart';
import '../../services/app_state.dart';
import '../../services/localization_service.dart';
import 'heritage_detail_screen.dart';

class QrScannerScreen extends StatefulWidget {
  final VoidCallback? onOpenOnMap;

  const QrScannerScreen({super.key, this.onOpenOnMap});

  @override
  State<QrScannerScreen> createState() => _QrScannerScreenState();
}

class _QrScannerScreenState extends State<QrScannerScreen> {
  final MobileScannerController _scanner = MobileScannerController(
    detectionSpeed: DetectionSpeed.noDuplicates,
    formats: const [BarcodeFormat.qrCode],
  );
  final TextEditingController _manualCtrl = TextEditingController();
  bool _handling = false;
  bool _torchOn = false;
  bool _reportMode = false; // Toggle between "Open Story" and "Scan & Report Issue"
  String? _errorMsg;

  @override
  void dispose() {
    _scanner.dispose();
    _manualCtrl.dispose();
    super.dispose();
  }

  Future<void> _openScanReportSheet(String code, {String? suggestedZoneId}) async {
    final app = context.read<AppState>();
    final descCtrl = TextEditingController();
    var category = 'safety_hazard';
    var severity = 'high';
    var zoneId = suggestedZoneId ?? (app.zones.isNotEmpty ? app.zones.first.id : 'main-gopuram');
    Uint8List? photoBytes;
    var submitting = false;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: HeritagePalette.ytSurface,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) => Padding(
          padding: EdgeInsets.fromLTRB(18, 16, 18, MediaQuery.of(ctx).viewInsets.bottom + 20),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    const Icon(Icons.report_problem_rounded, color: HeritagePalette.crimson, size: 22),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            app.tr('scan_and_report'),
                            style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: HeritagePalette.ytText),
                          ),
                          Text(
                            'QR: $code',
                            style: const TextStyle(fontSize: 11.5, fontFamily: 'monospace', color: HeritagePalette.ytPurpleDeep),
                          ),
                        ],
                      ),
                    ),
                    IconButton(onPressed: () => Navigator.pop(ctx), icon: const Icon(Icons.close)),
                  ],
                ),
                const SizedBox(height: 10),
                if (app.zones.isNotEmpty) ...[
                  DropdownButtonFormField<String>(
                    isExpanded: true,
                    initialValue: app.zones.any((z) => z.id == zoneId) ? zoneId : app.zones.first.id,
                    decoration: InputDecoration(labelText: app.tr('admin_zone'), isDense: true),
                    items: app.zones
                        .map((z) => DropdownMenuItem(
                              value: z.id,
                              child: Text(z.localizedName(app.language), maxLines: 1, overflow: TextOverflow.ellipsis),
                            ))
                        .toList(),
                    onChanged: (v) => setModalState(() => zoneId = v ?? zoneId),
                  ),
                  const SizedBox(height: 10),
                ],
                DropdownButtonFormField<String>(
                  isExpanded: true,
                  initialValue: category,
                  decoration: InputDecoration(labelText: app.tr('report_title_lbl'), isDense: true),
                  items: const [
                    DropdownMenuItem(value: 'structural_crack', child: Text('Broken Stone / Wall Crack', maxLines: 1, overflow: TextOverflow.ellipsis)),
                    DropdownMenuItem(value: 'water_seepage', child: Text('Water Leak / Damp Wall', maxLines: 1, overflow: TextOverflow.ellipsis)),
                    DropdownMenuItem(value: 'safety_hazard', child: Text('Broken Step / Unsafe Area', maxLines: 1, overflow: TextOverflow.ellipsis)),
                    DropdownMenuItem(value: 'vandalism_graffiti', child: Text('Wall Marking / Damage', maxLines: 1, overflow: TextOverflow.ellipsis)),
                    DropdownMenuItem(value: 'litter_maintenance', child: Text('Damaged QR Sign / Cleanup', maxLines: 1, overflow: TextOverflow.ellipsis)),
                  ],
                  onChanged: (v) => setModalState(() => category = v ?? category),
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  children: [
                    ('high', app.tr('sev_high')),
                    ('medium', app.tr('sev_med')),
                    ('low', app.tr('sev_low')),
                  ].map((s) {
                    final sel = severity == s.$1;
                    return ChoiceChip(
                      label: Text(s.$2),
                      selected: sel,
                      onSelected: (_) => setModalState(() => severity = s.$1),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: descCtrl,
                  maxLines: 2,
                  decoration: InputDecoration(
                    labelText: app.tr('report_desc_lbl'),
                    hintText: 'e.g., broken QR board or slippery step',
                  ),
                ),
                const SizedBox(height: 10),
                if (photoBytes != null) ...[
                  ClipRRect(
                    borderRadius: BorderRadius.circular(12),
                    child: Image.memory(photoBytes!, height: 120, fit: BoxFit.cover),
                  ),
                  const SizedBox(height: 8),
                ],
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: () async {
                          try {
                            final picked = await ImagePicker().pickImage(source: ImageSource.camera, imageQuality: 65, maxWidth: 640);
                            if (picked != null) {
                              final b = await picked.readAsBytes();
                              if (ctx.mounted) setModalState(() => photoBytes = b);
                            }
                          } catch (_) {}
                        },
                        icon: const Icon(Icons.camera_alt_outlined, size: 17),
                        label: const Text('Camera', maxLines: 1, overflow: TextOverflow.ellipsis),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: () async {
                          try {
                            final picked = await ImagePicker().pickImage(source: ImageSource.gallery, imageQuality: 65, maxWidth: 640);
                            if (picked != null) {
                              final b = await picked.readAsBytes();
                              if (ctx.mounted) setModalState(() => photoBytes = b);
                            }
                          } catch (_) {}
                        },
                        icon: const Icon(Icons.photo_outlined, size: 17),
                        label: const Text('Photo', maxLines: 1, overflow: TextOverflow.ellipsis),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                FilledButton.icon(
                  style: FilledButton.styleFrom(
                    backgroundColor: HeritagePalette.crimson,
                    padding: const EdgeInsets.symmetric(vertical: 13),
                  ),
                  onPressed: submitting
                      ? null
                      : () async {
                          setModalState(() => submitting = true);
                          try {
                            final res = await app.submitDamageReportOfflineAware(
                              zoneId: zoneId,
                              category: category,
                              severity: severity,
                              description: descCtrl.text.trim().isNotEmpty
                                  ? descCtrl.text.trim()
                                  : 'Reported via QR scan ($code)',
                              photoBase64: photoBytes != null ? 'data:image/jpeg;base64,${base64Encode(photoBytes!)}' : null,
                              qrCode: code,
                            );
                            if (ctx.mounted) Navigator.pop(ctx);
                            if (mounted) UiFeedback.showSnack(context, res.message, key: 'qr_report_ok');
                          } finally {
                            if (ctx.mounted) setModalState(() => submitting = false);
                          }
                        },
                  icon: submitting
                      ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                      : const Icon(Icons.send_rounded, size: 18),
                  label: Text(app.tr('submit_report')),
                ),
              ],
            ),
          ),
        ),
      ),
    );
    descCtrl.dispose();
  }

  Future<void> _processCode(String raw, String source) async {
    if (_handling) return;
    final clean = raw.trim();
    if (clean.isEmpty) return;

    // Direct Scan-and-Report Mode: even if offline or custom location QR, let user report immediately!
    if (_reportMode) {
      setState(() => _handling = true);
      final app = context.read<AppState>();
      try {
        await _scanner.stop();
        String? zoneId;
        try {
          final rec = await app.scanHeritageQr(clean, source: source);
          zoneId = app.zones.where((z) => z.monumentId == rec.siteId).firstOrNull?.id;
        } catch (_) {}
        if (!mounted) return;
        await _openScanReportSheet(clean, suggestedZoneId: zoneId);
        if (mounted) await _scanner.start();
      } finally {
        if (mounted) setState(() => _handling = false);
      }
      return;
    }

    setState(() {
      _handling = true;
      _errorMsg = null;
    });
    final app = context.read<AppState>();
    try {
      final rec = await app.scanHeritageQr(clean, source: source);
      if (!mounted) return;
      await _scanner.stop();
      if (!mounted) return;
      await Navigator.of(context).push(
        MaterialPageRoute(
          builder: (_) => HeritageDetailScreen(record: rec, onOpenOnMap: widget.onOpenOnMap),
        ),
      );
      if (mounted) await _scanner.start();
    } catch (e) {
      if (mounted) {
        setState(() => _errorMsg = e.toString().replaceFirst('Exception: ', ''));
      }
    } finally {
      if (mounted) setState(() => _handling = false);
    }
  }

  Future<void> _pickAndScanImage() async {
    final picker = ImagePicker();
    final picked = await picker.pickImage(source: ImageSource.gallery);
    if (picked == null) return;
    setState(() {
      _handling = true;
      _errorMsg = null;
    });
    try {
      final capture = await _scanner.analyzeImage(picked.path);
      final code = capture?.barcodes.firstOrNull?.rawValue;
      if (code == null || code.trim().isEmpty) {
        if (mounted) {
          setState(() {
            _handling = false;
            _errorMsg = 'Could not read QR from image. Pick one below or type its ID.';
          });
        }
        return;
      }
      _handling = false;
      await _processCode(code, 'gallery_image');
    } catch (e) {
      if (mounted) {
        setState(() {
          _handling = false;
          _errorMsg = 'Could not read image: $e';
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    final lang = app.language;
    final quickCodes = {
      ...app.heritageQrRecords.map((r) => r.qrCode),
      'HP-QR-BRIHAD-01',
      'HP-QR-MEENAKSHI-02',
      'HP-QR-SHORE-03',
      'HP-QR-HAMPI-04',
      'HP-QR-RAMESWARAM-05',
      'HP-QR-GANGAI-06',
    }.take(8).toList();

    return Theme(
      data: AppTheme.visitorTheme(),
      child: Scaffold(
        backgroundColor: HeritagePalette.ivoryBg,
        appBar: AppBar(
          backgroundColor: Colors.white,
          foregroundColor: HeritagePalette.ytText,
          title: Text(HpLocalization.t(lang, 'qr_scanner_title'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
          actions: [
            IconButton(
              icon: Icon(_torchOn ? Icons.flash_on : Icons.flash_off, color: HeritagePalette.royalNavy),
              onPressed: () async {
                await _scanner.toggleTorch();
                setState(() => _torchOn = !_torchOn);
              },
              tooltip: 'Light',
            ),
            IconButton(
              icon: const Icon(Icons.cameraswitch, color: HeritagePalette.royalNavy),
              onPressed: _scanner.switchCamera,
              tooltip: 'Flip Camera',
            ),
          ],
        ),
        body: Column(
          children: [
            Expanded(
              flex: 5,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  MobileScanner(
                    controller: _scanner,
                    onDetect: (capture) {
                      final raw = capture.barcodes.firstOrNull?.rawValue;
                      if (raw != null && raw.isNotEmpty) {
                        _processCode(raw, 'camera');
                      }
                    },
                  ),
                  Center(
                    child: Container(
                      width: 225,
                      height: 225,
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(22),
                        border: Border.all(
                          color: _reportMode ? HeritagePalette.crimson : HeritagePalette.antiqueGold,
                          width: 3,
                        ),
                      ),
                    ),
                  ),
                  Positioned(
                    top: 10,
                    left: 14,
                    right: 14,
                    child: Container(
                      padding: const EdgeInsets.all(4),
                      decoration: BoxDecoration(
                        color: Colors.black.withValues(alpha: 0.72),
                        borderRadius: BorderRadius.circular(24),
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: GestureDetector(
                              onTap: () => setState(() => _reportMode = false),
                              child: Container(
                                padding: const EdgeInsets.symmetric(vertical: 7),
                                decoration: BoxDecoration(
                                  color: !_reportMode ? HeritagePalette.ytPurpleDeep : Colors.transparent,
                                  borderRadius: BorderRadius.circular(20),
                                ),
                                child: Text(
                                  app.tr('open_story'),
                                  textAlign: TextAlign.center,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(color: Colors.white, fontSize: 11.5, fontWeight: FontWeight.w700),
                                ),
                              ),
                            ),
                          ),
                          Expanded(
                            child: GestureDetector(
                              onTap: () => setState(() => _reportMode = true),
                              child: Container(
                                padding: const EdgeInsets.symmetric(vertical: 7),
                                decoration: BoxDecoration(
                                  color: _reportMode ? HeritagePalette.crimson : Colors.transparent,
                                  borderRadius: BorderRadius.circular(20),
                                ),
                                child: Text(
                                  app.tr('scan_and_report'),
                                  textAlign: TextAlign.center,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(color: Colors.white, fontSize: 11.5, fontWeight: FontWeight.w700),
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  Positioned(
                    bottom: 12,
                    left: 20,
                    right: 20,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                      decoration: BoxDecoration(
                        color: Colors.black.withValues(alpha: 0.72),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Text(
                        _reportMode ? app.tr('scan_and_report') : HpLocalization.t(lang, 'qr_hint'),
                        textAlign: TextAlign.center,
                        style: const TextStyle(color: Colors.white, fontSize: 11.5),
                      ),
                    ),
                  ),
                  if (_handling)
                    Container(
                      color: Colors.black54,
                      child: const Center(child: CircularProgressIndicator(color: HeritagePalette.antiqueGold)),
                    ),
                ],
              ),
            ),
            Expanded(
              flex: 5,
              child: Container(
                width: double.infinity,
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
                decoration: const BoxDecoration(
                  color: HeritagePalette.ytBlack,
                  border: Border(top: BorderSide(color: HeritagePalette.ytBorder)),
                  borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
                ),
                child: ListView(
                  children: [
                    if (_errorMsg != null)
                      Container(
                        margin: const EdgeInsets.only(bottom: 10),
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: const Color(0xFFFDF1EF),
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: HeritagePalette.crimson.withValues(alpha: 0.45)),
                        ),
                        child: Row(
                          children: [
                            const Icon(Icons.error_outline, color: HeritagePalette.crimson, size: 18),
                            const SizedBox(width: 8),
                            Expanded(child: Text(_errorMsg!, style: const TextStyle(color: HeritagePalette.ytText, fontSize: 12))),
                          ],
                        ),
                      ),
                    Row(
                      children: [
                        Expanded(
                          child: TextField(
                            controller: _manualCtrl,
                            style: const TextStyle(color: HeritagePalette.ytText),
                            decoration: InputDecoration(
                              isDense: true,
                              hintText: HpLocalization.t(lang, 'manual_id'),
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        FilledButton(
                          style: FilledButton.styleFrom(
                            backgroundColor: _reportMode ? HeritagePalette.crimson : HeritagePalette.ytPurpleDeep,
                          ),
                          onPressed: () {
                            if (_manualCtrl.text.trim().isNotEmpty) {
                              _processCode(_manualCtrl.text.trim(), 'manual_id');
                            }
                          },
                          child: Text(_reportMode ? 'Report' : 'Open', style: const TextStyle(color: Colors.white)),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Expanded(
                          child: OutlinedButton.icon(
                            onPressed: _pickAndScanImage,
                            icon: const Icon(Icons.photo_library_outlined, size: 17, color: HeritagePalette.ytPurpleDeep),
                            label: Text(
                              HpLocalization.t(lang, 'upload_qr'),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(color: HeritagePalette.ytText, fontSize: 12),
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: FilledButton.icon(
                            style: FilledButton.styleFrom(backgroundColor: HeritagePalette.crimson),
                            onPressed: () {
                              final code = _manualCtrl.text.trim().isNotEmpty ? _manualCtrl.text.trim() : 'HP-QR-BRIHAD-01';
                              _openScanReportSheet(code);
                            },
                            icon: const Icon(Icons.report_problem_outlined, size: 17, color: Colors.white),
                            label: Text(
                              app.tr('scan_and_report'),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(color: Colors.white, fontSize: 12),
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    Text(
                      app.tr('quick_demo_qrs'),
                      style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: HeritagePalette.ytMuted),
                    ),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 8,
                      runSpacing: 6,
                      children: quickCodes
                          .map((code) => ActionChip(
                                label: Text(code, style: const TextStyle(fontSize: 11, fontFamily: 'monospace', color: HeritagePalette.ytPurpleDeep)),
                                onPressed: () => _processCode(code, 'manual_id'),
                              ))
                          .toList(),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
