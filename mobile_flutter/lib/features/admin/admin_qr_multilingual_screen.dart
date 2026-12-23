import 'dart:io';
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'package:path_provider/path_provider.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:provider/provider.dart';
import 'package:qr_flutter/qr_flutter.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/ui_feedback.dart';
import '../../models/models.dart';
import '../../services/app_state.dart';

class AdminQrMultilingualScreen extends StatefulWidget {
  const AdminQrMultilingualScreen({super.key});

  @override
  State<AdminQrMultilingualScreen> createState() => _AdminQrMultilingualScreenState();
}

class _AdminQrMultilingualScreenState extends State<AdminQrMultilingualScreen> {
  String? _selectedRecordId;
  String _lang = 'ta';
  Map<String, dynamic>? _analytics;
  String? _statusMsg;

  final _titleCtrl = TextEditingController();
  final _subCtrl = TextEditingController();
  final _historyCtrl = TextEditingController();
  final _archCtrl = TextEditingController();
  final _audioCtrl = TextEditingController();
  String _trStatus = 'approved';

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _loadData());
  }

  Future<void> _loadData() async {
    final app = context.read<AppState>();
    await app.refreshHeritageQrCatalog();
    if (app.backendOnline && !app.demoMode) {
      try {
        final res = await app.api.getHeritageQrAnalytics();
        if (mounted) setState(() => _analytics = res);
      } catch (_) {}
    }
    if (mounted && app.heritageQrRecords.isNotEmpty) {
      final hit = _selectedRecordId != null
          ? (app.heritageQrRecords.where((r) => r.id == _selectedRecordId).firstOrNull ?? app.heritageQrRecords.first)
          : app.heritageQrRecords.first;
      _selectRecord(hit, _lang);
    }
  }

  void _selectRecord(HeritageQrRecordModel rec, String lang) {
    _selectedRecordId = rec.id;
    _lang = lang;
    final tr = rec.translations.where((t) => t.lang == lang).firstOrNull;
    _titleCtrl.text = tr?.title ?? '';
    _subCtrl.text = tr?.subtitle ?? '';
    _historyCtrl.text = tr?.originHistory ?? '';
    _archCtrl.text = tr?.architecturalSignificance ?? '';
    _audioCtrl.text = tr?.audioScript ?? '';
    _trStatus = tr?.status ?? 'approved';
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    _titleCtrl.dispose();
    _subCtrl.dispose();
    _historyCtrl.dispose();
    _archCtrl.dispose();
    _audioCtrl.dispose();
    super.dispose();
  }

  Future<Directory> _resolveExportDir() async {
    if (Platform.isAndroid) {
      try {
        final dl = Directory('/storage/emulated/0/Download');
        if (await dl.exists()) return dl;
      } catch (_) {}
      try {
        final ext = await getExternalStorageDirectory();
        if (ext != null) return ext;
      } catch (_) {}
    }
    return getApplicationDocumentsDirectory();
  }

  Future<void> _saveTranslation() async {
    if (_selectedRecordId == null) return;
    final app = context.read<AppState>();
    final savedOffline = await app.saveHeritageTranslationOfflineAware(_selectedRecordId!, _lang, {
      'title': _titleCtrl.text.trim(),
      'subtitle': _subCtrl.text.trim(),
      'originHistory': _historyCtrl.text.trim(),
      'architecturalSignificance': _archCtrl.text.trim(),
      'audioScript': _audioCtrl.text.trim(),
      'status': _trStatus,
    });
    final msg = savedOffline
        ? 'Saved $_lang story offline! Ready to preview and sync later.'
        : 'Saved $_lang story live!';
    if (mounted) {
      setState(() => _statusMsg = msg);
      UiFeedback.showSnack(context, msg, key: 'admin_tr_saved');
    }
  }

  Future<void> _createNewQrDialog() async {
    final app = context.read<AppState>();
    final tCtrl = TextEditingController();
    final cCtrl = TextEditingController(text: 'Thanjavur');
    final qrCtrl = TextEditingController();
    final descCtrl = TextEditingController();
    var category = 'temples';

    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDlgState) => AlertDialog(
          title: Text(app.tr('create_qr_btn')),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: tCtrl,
                  decoration: InputDecoration(labelText: app.tr('admin_title_en'), hintText: 'e.g., East Tower Hall'),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: cCtrl,
                  decoration: const InputDecoration(labelText: 'City / Town', hintText: 'e.g., Thanjavur'),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: qrCtrl,
                  decoration: InputDecoration(
                    labelText: app.tr('admin_qr_code'),
                    hintText: 'Optional, e.g. HP-QR-TOWER-01',
                  ),
                ),
                const SizedBox(height: 8),
                DropdownButtonFormField<String>(
                  isExpanded: true,
                  initialValue: category,
                  decoration: const InputDecoration(labelText: 'Type', isDense: true),
                  items: const [
                    DropdownMenuItem(value: 'temples', child: Text('Temple', maxLines: 1, overflow: TextOverflow.ellipsis)),
                    DropdownMenuItem(value: 'ancient_cities', child: Text('Old Town', maxLines: 1, overflow: TextOverflow.ellipsis)),
                    DropdownMenuItem(value: 'artifacts', child: Text('Museum / Art', maxLines: 1, overflow: TextOverflow.ellipsis)),
                    DropdownMenuItem(value: 'heritage_sites', child: Text('Heritage Site', maxLines: 1, overflow: TextOverflow.ellipsis)),
                  ],
                  onChanged: (v) => setDlgState(() => category = v ?? 'temples'),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: descCtrl,
                  maxLines: 2,
                  decoration: InputDecoration(
                    labelText: app.tr('admin_story_en'),
                    hintText: 'Short story visitors will see on scan',
                  ),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
            FilledButton(
              onPressed: () {
                if (tCtrl.text.trim().isEmpty) return;
                Navigator.pop(ctx, true);
              },
              child: Text(app.tr('create_qr_btn')),
            ),
          ],
        ),
      ),
    );

    if (ok == true && tCtrl.text.trim().isNotEmpty && mounted) {
      final cleanTitle = tCtrl.text.trim();
      final slug = cleanTitle.toUpperCase().replaceAll(RegExp(r'[^A-Z0-9]+'), '-').replaceAll(RegExp(r'^-|-$'), '');
      final autoCode = 'HP-QR-${slug.length > 10 ? slug.substring(0, 10) : slug}-${DateTime.now().millisecondsSinceEpoch % 100}';
      final code = qrCtrl.text.trim().isNotEmpty ? qrCtrl.text.trim().toUpperCase() : autoCode;

      final res = await app.createHeritageQrOfflineAware({
        'title': cleanTitle,
        'city': cCtrl.text.trim().isNotEmpty ? cCtrl.text.trim() : 'Thanjavur',
        'qrCode': code,
        'category': category,
        'originHistory': descCtrl.text.trim(),
        'lang': app.language,
      });

      if (mounted) {
        _selectRecord(res.record, app.language);
        final msg = res.savedOffline ? app.tr('qr_created_offline') : app.tr('qr_created_online');
        setState(() => _statusMsg = '$msg (ID: ${res.record.qrCode})');
        UiFeedback.showSnack(context, msg, key: 'admin_qr_created');
      }
    }
    tCtrl.dispose();
    cCtrl.dispose();
    qrCtrl.dispose();
    descCtrl.dispose();
  }

  void _showLargeQrDialog(HeritageQrRecordModel rec) {
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: Colors.white,
        title: Text(rec.qrCode, textAlign: TextAlign.center, style: const TextStyle(fontFamily: 'monospace', fontWeight: FontWeight.w800)),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: HeritagePalette.stoneBorder),
              ),
              child: QrImageView(data: 'heritagepulse://qr/${rec.qrCode}', size: 220),
            ),
            const SizedBox(height: 10),
            Text(
              rec.translationFor(_lang)?.title ?? rec.qrCode,
              textAlign: TextAlign.center,
              style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15),
            ),
            Text('${rec.city}, ${rec.region}', style: const TextStyle(fontSize: 12, color: HeritagePalette.stoneGrey)),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Close')),
        ],
      ),
    );
  }

  Future<void> _exportQrPng(HeritageQrRecordModel rec) async {
    try {
      final painter = QrPainter(
        data: 'heritagepulse://qr/${rec.qrCode}',
        version: QrVersions.auto,
        gapless: true,
        eyeStyle: const QrEyeStyle(eyeShape: QrEyeShape.square, color: Color(0xFF13294B)),
        dataModuleStyle: const QrDataModuleStyle(dataModuleShape: QrDataModuleShape.square, color: Color(0xFF13294B)),
      );
      final picData = await painter.toImageData(640, format: ui.ImageByteFormat.png);
      if (picData == null) return;
      final dir = await _resolveExportDir();
      final f = File('${dir.path}/${rec.qrCode}.png');
      await f.writeAsBytes(picData.buffer.asUint8List());
      if (mounted) {
        setState(() => _statusMsg = 'Saved PNG image: ${f.path}');
        UiFeedback.showSnack(context, 'Saved ${rec.qrCode}.png!', key: 'png_ok');
      }
    } catch (e) {
      if (mounted) setState(() => _statusMsg = 'PNG save note: $e');
    }
  }

  Future<void> _exportQrPdf(HeritageQrRecordModel rec) async {
    try {
      final doc = pw.Document();
      doc.addPage(
        pw.Page(
          build: (pw.Context ctx) => pw.Center(
            child: pw.Column(
              mainAxisAlignment: pw.MainAxisAlignment.center,
              children: [
                pw.Text('HERITAGE PULSE · QR SIGNBOARD', style: pw.TextStyle(fontSize: 16, fontWeight: pw.FontWeight.bold)),
                pw.SizedBox(height: 12),
                pw.Text(rec.translation?.title ?? rec.qrCode, style: pw.TextStyle(fontSize: 18, fontWeight: pw.FontWeight.bold)),
                pw.Text('${rec.city}, ${rec.region}'),
                pw.SizedBox(height: 20),
                pw.BarcodeWidget(
                  barcode: pw.Barcode.qrCode(),
                  data: 'heritagepulse://qr/${rec.qrCode}',
                  width: 210,
                  height: 210,
                ),
                pw.SizedBox(height: 14),
                pw.Text('Code: ${rec.qrCode}', style: const pw.TextStyle(fontSize: 13)),
                pw.SizedBox(height: 6),
                pw.Text('Scan in Heritage Pulse app for simple stories & audio.'),
              ],
            ),
          ),
        ),
      );
      final dir = await _resolveExportDir();
      final f = File('${dir.path}/${rec.qrCode}.pdf');
      await f.writeAsBytes(await doc.save());
      if (mounted) {
        setState(() => _statusMsg = 'Saved printable PDF: ${f.path}');
        UiFeedback.showSnack(context, 'Saved ${rec.qrCode}.pdf!', key: 'pdf_ok');
      }
    } catch (e) {
      if (mounted) setState(() => _statusMsg = 'PDF save note: $e');
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    final records = app.heritageQrRecords;
    final rec = records.where((r) => r.id == _selectedRecordId).firstOrNull ?? (records.isNotEmpty ? records.first : null);
    final selectedId = rec?.id;

    return Scaffold(
      appBar: AppBar(
        title: Text(app.tr('admin_qr_cms')),
        actions: [
          IconButton(onPressed: _createNewQrDialog, icon: const Icon(Icons.add_circle_outline), tooltip: app.tr('create_qr_btn')),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          FilledButton.icon(
            style: FilledButton.styleFrom(
              backgroundColor: HeritagePalette.royalNavy,
              foregroundColor: Colors.white,
              padding: const EdgeInsets.symmetric(vertical: 14),
            ),
            onPressed: _createNewQrDialog,
            icon: const Icon(Icons.qr_code_2),
            label: Text(app.tr('create_qr_btn'), style: const TextStyle(fontWeight: FontWeight.w700)),
          ),
          const SizedBox(height: 12),

          if (_statusMsg != null)
            Container(
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: HeritagePalette.opsSurfaceAlt,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: HeritagePalette.antiqueGold),
              ),
              child: Text(_statusMsg!, style: const TextStyle(fontSize: 12, color: HeritagePalette.opsText)),
            ),

          if (records.isNotEmpty)
            DropdownButtonFormField<String>(
              isExpanded: true,
              initialValue: selectedId,
              decoration: const InputDecoration(labelText: 'Pick a QR Code'),
              items: records
                  .map((r) => DropdownMenuItem(
                        value: r.id,
                        child: Text(
                          '${r.qrCode} · ${r.translationFor(_lang)?.title ?? r.city}',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ))
                  .toList(),
              onChanged: (v) {
                if (v == null) return;
                final hit = records.firstWhere((r) => r.id == v);
                _selectRecord(hit, _lang);
              },
            ),

          if (rec != null) ...[
            const SizedBox(height: 12),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Row(
                  children: [
                    GestureDetector(
                      onTap: () => _showLargeQrDialog(rec),
                      child: Container(
                        padding: const EdgeInsets.all(6),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(8),
                          border: Border.all(color: HeritagePalette.stoneBorder),
                        ),
                        child: QrImageView(data: 'heritagepulse://qr/${rec.qrCode}', size: 92),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(rec.qrCode, style: const TextStyle(fontFamily: 'monospace', fontWeight: FontWeight.w800, color: HeritagePalette.royalNavy)),
                          Text('${rec.city}, ${rec.region} · ${rec.scanCount} scans', style: const TextStyle(fontSize: 12)),
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 6,
                            runSpacing: 6,
                            children: [
                              OutlinedButton.icon(
                                onPressed: () => _showLargeQrDialog(rec),
                                icon: const Icon(Icons.zoom_out_map, size: 15),
                                label: const Text('Big QR'),
                              ),
                              OutlinedButton.icon(
                                onPressed: () => _exportQrPng(rec),
                                icon: const Icon(Icons.image, size: 15),
                                label: Text(app.tr('export_png')),
                              ),
                              FilledButton.icon(
                                onPressed: () => _exportQrPdf(rec),
                                icon: const Icon(Icons.picture_as_pdf, size: 15),
                                label: Text(app.tr('export_pdf')),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),

            const SizedBox(height: 12),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    DropdownButtonFormField<String>(
                      isExpanded: true,
                      initialValue: app.supportedLanguages.any((l) => l.code == _lang) ? _lang : 'ta',
                      decoration: InputDecoration(labelText: app.tr('language_settings')),
                      items: app.supportedLanguages
                          .map((l) => DropdownMenuItem(
                                value: l.code,
                                child: Text('${l.nativeName} (${l.name})', maxLines: 1, overflow: TextOverflow.ellipsis),
                              ))
                          .toList(),
                      onChanged: (v) {
                        if (v != null) _selectRecord(rec, v);
                      },
                    ),
                    const SizedBox(height: 8),
                    TextField(controller: _titleCtrl, decoration: InputDecoration(labelText: app.tr('admin_title_local'))),
                    const SizedBox(height: 8),
                    TextField(controller: _subCtrl, decoration: const InputDecoration(labelText: 'Short Subtitle')),
                    const SizedBox(height: 8),
                    TextField(controller: _historyCtrl, maxLines: 3, decoration: InputDecoration(labelText: app.tr('admin_story_local'))),
                    const SizedBox(height: 8),
                    TextField(controller: _archCtrl, maxLines: 2, decoration: InputDecoration(labelText: app.tr('architecture'))),
                    const SizedBox(height: 8),
                    TextField(controller: _audioCtrl, maxLines: 2, decoration: InputDecoration(labelText: app.tr('audio_narration'))),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        Expanded(
                          child: DropdownButtonFormField<String>(
                            isExpanded: true,
                            initialValue: _trStatus,
                            decoration: const InputDecoration(labelText: 'Status'),
                            items: const [
                              DropdownMenuItem(value: 'approved', child: Text('Ready / Approved', maxLines: 1, overflow: TextOverflow.ellipsis)),
                              DropdownMenuItem(value: 'pending_review', child: Text('Needs Review', maxLines: 1, overflow: TextOverflow.ellipsis)),
                              DropdownMenuItem(value: 'draft', child: Text('Draft', maxLines: 1, overflow: TextOverflow.ellipsis)),
                            ],
                            onChanged: (v) => setState(() => _trStatus = v ?? 'approved'),
                          ),
                        ),
                        const SizedBox(width: 8),
                        FilledButton(
                          style: FilledButton.styleFrom(backgroundColor: HeritagePalette.opsGreen),
                          onPressed: _saveTranslation,
                          child: Text(app.tr('save_translation')),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ],

          if (_analytics != null && (_analytics!['topLocations'] as List?)?.isNotEmpty == true) ...[
            const SizedBox(height: 14),
            const Text('TOP SCANNED PLACES', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 1, color: HeritagePalette.royalNavy)),
            const SizedBox(height: 6),
            ...((_analytics!['topLocations'] as List).take(5)).map((item) => Card(
                  margin: const EdgeInsets.only(bottom: 6),
                  child: ListTile(
                    dense: true,
                    title: Text(item['title']?.toString() ?? item['qr_code']?.toString() ?? ''),
                    subtitle: Text('${item['qr_code']} · ${item['city']}'),
                    trailing: Text('${item['scan_count']} scans', style: const TextStyle(fontFamily: 'monospace', fontWeight: FontWeight.w700, color: HeritagePalette.royalNavy)),
                  ),
                )),
          ],
        ],
      ),
    );
  }
}
