import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/ui_feedback.dart';
import '../../models/models.dart';
import '../../services/app_state.dart';
import '../../services/localization_service.dart';
import '../../services/tts_service.dart';
import '../../widgets/heritage_art.dart';

class HeritageDetailScreen extends StatefulWidget {
  final HeritageQrRecordModel record;
  final VoidCallback? onOpenOnMap;

  const HeritageDetailScreen({super.key, required this.record, this.onOpenOnMap});

  @override
  State<HeritageDetailScreen> createState() => _HeritageDetailScreenState();
}

class _HeritageDetailScreenState extends State<HeritageDetailScreen> {
  late String _articleLang;
  bool _showOriginal = false;
  bool _translating = false;
  bool _speaking = false;
  HeritageTranslationModel? _dynamicTranslation;

  @override
  void initState() {
    super.initState();
    _articleLang = context.read<AppState>().language;
  }

  @override
  void dispose() {
    NativeTtsService.stop();
    super.dispose();
  }

  HeritageTranslationModel? get _activeTranslation {
    if (_showOriginal && widget.record.originalTranslation != null) {
      return widget.record.originalTranslation;
    }
    if (_dynamicTranslation != null && _dynamicTranslation!.lang == _articleLang) {
      return _dynamicTranslation;
    }
    return widget.record.translationFor(_articleLang);
  }

  Future<void> _switchArticleLanguage(String lang) async {
    setState(() {
      _articleLang = lang;
      _showOriginal = false;
    });
    final hasLocal = widget.record.translations.any((t) => t.lang == lang);
    if (!hasLocal) {
      setState(() => _translating = true);
      final fetched = await context.read<AppState>().translateHeritageRecord(widget.record.id, lang);
      if (mounted) {
        setState(() {
          _translating = false;
          if (fetched != null) _dynamicTranslation = fetched;
        });
      }
    }
  }

  Future<void> _toggleAudio(HeritageTranslationModel? tr) async {
    if (tr == null) return;
    if (_speaking) {
      await NativeTtsService.stop();
      if (mounted) setState(() => _speaking = false);
      return;
    }
    setState(() => _speaking = true);
    final script = tr.audioScript.isNotEmpty ? tr.audioScript : '${tr.title}. ${tr.originHistory}';
    await NativeTtsService.speak(script, langCode: tr.lang);
  }

  Future<void> _openGoogleDirections() async {
    final lat = widget.record.lat;
    final lng = widget.record.lng;
    if (lat == null || lng == null) return;
    final uri = Uri.parse('https://www.google.com/maps/search/?api=1&query=$lat,$lng');
    await launchUrl(uri, mode: LaunchMode.externalApplication);
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    final rec = widget.record;
    final tr = _activeTranslation;
    final bookmarked = app.bookmarkedQrIds.contains(rec.id) || app.savedMonumentIds.contains(rec.id);
    final uiLang = _showOriginal ? (rec.originalTranslation?.lang ?? _articleLang) : _articleLang;

    return Theme(
      data: AppTheme.visitorTheme(),
      child: Directionality(
        textDirection: HpLocalization.direction(uiLang),
        child: Scaffold(
          backgroundColor: HeritagePalette.ivoryBg,
          appBar: AppBar(
            backgroundColor: Colors.white,
            foregroundColor: HeritagePalette.ytText,
            title: Text(tr?.title ?? rec.qrCode, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 16)),
            actions: [
              IconButton(
                icon: Icon(bookmarked ? Icons.bookmark : Icons.bookmark_border, color: HeritagePalette.ytPurple),
                onPressed: () => app.toggleQrBookmark(rec.id),
                tooltip: 'Bookmark Heritage',
              ),
            ],
          ),
        body: ListView(
          padding: const EdgeInsets.only(bottom: 28),
          children: [
            // Real Bundled Hero Photograph (always present, offline & online)
            SizedBox(
              height: 220,
              child: MonumentAssetImage(
                imageKey: rec.category,
                recordId: rec.id,
                title: tr?.title ?? rec.qrCode,
                height: 220,
              ),
            ),

            Padding(
              padding: const EdgeInsets.fromLTRB(16, 14, 16, 0),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // Metadata & QR Tag Row
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                        decoration: BoxDecoration(
                          color: HeritagePalette.royalNavy,
                          borderRadius: BorderRadius.circular(20),
                        ),
                        child: Text(
                          'QR ${rec.qrCode}',
                          style: const TextStyle(color: HeritagePalette.antiqueGoldLight, fontSize: 11, fontFamily: 'monospace', fontWeight: FontWeight.w700),
                        ),
                      ),
                      Chip(
                        label: Text('${rec.city}, ${rec.region}', style: const TextStyle(fontSize: 11)),
                        visualDensity: VisualDensity.compact,
                      ),
                      Chip(
                        label: Text('${rec.scanCount} scans · Cached Offline', style: const TextStyle(fontSize: 11)),
                        backgroundColor: HeritagePalette.pastelSage,
                        visualDensity: VisualDensity.compact,
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Text(
                    tr?.title ?? rec.qrCode,
                    style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: HeritagePalette.ytText),
                  ),
                  if ((tr?.subtitle ?? '').isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(tr!.subtitle, style: const TextStyle(fontSize: 13, color: HeritagePalette.ytLavender, fontWeight: FontWeight.w600)),
                  ],
                  if (rec.era.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(rec.era, style: const TextStyle(fontSize: 12, color: HeritagePalette.ytMuted)),
                  ],

                  // Per-article Language & Original/Translated Switcher
                  const SizedBox(height: 14),
                  Card(
                    color: HeritagePalette.ytSurface,
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: Column(
                        children: [
                          Row(
                            children: [
                              const Icon(Icons.translate, size: 18, color: HeritagePalette.ytPurple),
                              const SizedBox(width: 8),
                              Expanded(
                                child: DropdownButtonFormField<String>(
                                  initialValue: HpLocalization.meta(_articleLang).code,
                                  dropdownColor: HeritagePalette.ytSurfaceAlt,
                                  style: const TextStyle(color: HeritagePalette.ytText, fontSize: 13),
                                  decoration: InputDecoration(
                                    isDense: true,
                                    labelText: HpLocalization.t(uiLang, 'original_vs_translated'),
                                  ),
                                  items: app.supportedLanguages
                                      .map((l) => DropdownMenuItem(value: l.code, child: Text('${l.nativeName} (${l.name})')))
                                      .toList(),
                                  onChanged: (v) {
                                    if (v != null) _switchArticleLanguage(v);
                                  },
                                ),
                              ),
                              const SizedBox(width: 8),
                              FilterChip(
                                label: Text(_showOriginal ? 'Original' : 'Translated', style: const TextStyle(fontSize: 11)),
                                selected: _showOriginal,
                                onSelected: (v) => setState(() => _showOriginal = v),
                              ),
                            ],
                          ),
                          if (_translating) ...[
                            const SizedBox(height: 8),
                            const LinearProgressIndicator(),
                          ],
                          if ((tr?.preservedTerms ?? []).isNotEmpty) ...[
                            const SizedBox(height: 8),
                            Align(
                              alignment: Alignment.centerLeft,
                              child: Text(
                                'Preserved Heritage Terms: ${tr!.preservedTerms.join(' · ')}',
                                style: const TextStyle(fontSize: 11, color: HeritagePalette.stoneGrey, fontStyle: FontStyle.italic),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),

                  // Audio Narration & Live Subtitles Card
                  const SizedBox(height: 12),
                  Card(
                    color: HeritagePalette.pastelHeroCream,
                    child: Padding(
                      padding: const EdgeInsets.all(14),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Expanded(
                                child: Row(
                                  children: [
                                    const Icon(Icons.headphones, color: HeritagePalette.royalNavy, size: 19),
                                    const SizedBox(width: 8),
                                    Expanded(
                                      child: Text(
                                        HpLocalization.t(uiLang, 'audio_narration'),
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(color: HeritagePalette.royalNavy, fontWeight: FontWeight.w700, fontSize: 13.5),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              const SizedBox(width: 8),
                              FilledButton.icon(
                                style: FilledButton.styleFrom(
                                  backgroundColor: _speaking ? HeritagePalette.crimson : HeritagePalette.royalNavy,
                                  foregroundColor: Colors.white,
                                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                                ),
                                onPressed: () => _toggleAudio(tr),
                                icon: Icon(_speaking ? Icons.stop : Icons.play_arrow, size: 17),
                                label: Text(
                                  HpLocalization.t(uiLang, _speaking ? 'stop_audio' : 'play_audio'),
                                  style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 8),
                          Container(
                            padding: const EdgeInsets.all(10),
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(color: HeritagePalette.stoneBorder),
                            ),
                            child: Text(
                              tr?.audioScript.isNotEmpty == true ? tr!.audioScript : (tr?.originHistory ?? ''),
                              style: const TextStyle(color: HeritagePalette.ytText, fontSize: 12.5, height: 1.45),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),

                  // Structured Heritage Information Sections
                  if (tr != null) ...[
                    const SizedBox(height: 12),
                    _InfoSection(
                      icon: Icons.history_edu,
                      title: HpLocalization.t(uiLang, 'origin_history'),
                      body: tr.originHistory,
                    ),
                    if (tr.timeline.isNotEmpty)
                      Card(
                        margin: const EdgeInsets.only(bottom: 10),
                        child: Padding(
                          padding: const EdgeInsets.all(14),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  const Icon(Icons.timeline, size: 18, color: HeritagePalette.ytPurple),
                                  const SizedBox(width: 8),
                                  Text(HpLocalization.t(uiLang, 'timeline'), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14, color: HeritagePalette.ytText)),
                                ],
                              ),
                              const SizedBox(height: 10),
                              ...tr.timeline.map((ev) => Padding(
                                    padding: const EdgeInsets.only(bottom: 8),
                                    child: Row(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Container(
                                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                          decoration: BoxDecoration(
                                            color: HeritagePalette.ytPurpleDeep.withValues(alpha: 0.4),
                                            borderRadius: BorderRadius.circular(8),
                                          ),
                                          child: Text(ev.year, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: HeritagePalette.ytLavender)),
                                        ),
                                        const SizedBox(width: 10),
                                        Expanded(child: Text(ev.event, style: const TextStyle(fontSize: 12.5, height: 1.4, color: HeritagePalette.ytText))),
                                      ],
                                    ),
                                  )),
                            ],
                          ),
                        ),
                      ),
                    _InfoSection(
                      icon: Icons.account_balance,
                      title: HpLocalization.t(uiLang, 'architecture'),
                      body: tr.architecturalSignificance,
                    ),
                    _InfoSection(
                      icon: Icons.temple_hindu,
                      title: HpLocalization.t(uiLang, 'cultural_traditions'),
                      body: tr.culturalImportance,
                    ),
                    if (tr.interestingFacts.isNotEmpty)
                      Card(
                        margin: const EdgeInsets.only(bottom: 10),
                        child: Padding(
                          padding: const EdgeInsets.all(14),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  const Icon(Icons.lightbulb_outline, size: 18, color: HeritagePalette.antiqueGold),
                                  const SizedBox(width: 8),
                                  Text(HpLocalization.t(uiLang, 'interesting_facts'), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14)),
                                ],
                              ),
                              const SizedBox(height: 8),
                              ...tr.interestingFacts.map((f) => Padding(
                                    padding: const EdgeInsets.only(bottom: 6),
                                    child: Row(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        const Text('• ', style: TextStyle(fontWeight: FontWeight.w800, color: HeritagePalette.antiqueGold)),
                                        Expanded(child: Text(f, style: const TextStyle(fontSize: 12.5, height: 1.4))),
                                      ],
                                    ),
                                  )),
                            ],
                          ),
                        ),
                      ),
                  ],

                  // Map Navigation + Direct Report Problem Buttons (works offline & online)
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      if (widget.onOpenOnMap != null)
                        OutlinedButton.icon(
                          onPressed: () {
                            Navigator.of(context).pop();
                            widget.onOpenOnMap!();
                          },
                          icon: const Icon(Icons.map),
                          label: Text(HpLocalization.t(uiLang, 'nav_explore')),
                        ),
                      if (rec.lat != null && rec.lng != null)
                        FilledButton.icon(
                          style: FilledButton.styleFrom(backgroundColor: HeritagePalette.ytPurpleDeep),
                          onPressed: _openGoogleDirections,
                          icon: const Icon(Icons.directions, color: Colors.white),
                          label: Text(HpLocalization.t(uiLang, 'navigate_map'), style: const TextStyle(color: Colors.white)),
                        ),
                      FilledButton.icon(
                        style: FilledButton.styleFrom(backgroundColor: HeritagePalette.crimson),
                        onPressed: () async {
                          final noteCtrl = TextEditingController();
                          var sev = 'high';
                          var cat = 'safety_hazard';
                          List<int>? photoBytes;
                          await showModalBottomSheet<void>(
                            context: context,
                            isScrollControlled: true,
                            backgroundColor: HeritagePalette.ytSurface,
                            builder: (ctx) => StatefulBuilder(
                              builder: (ctx, setModalState) => Padding(
                                padding: EdgeInsets.fromLTRB(18, 16, 18, MediaQuery.of(ctx).viewInsets.bottom + 18),
                                child: SingleChildScrollView(
                                  child: Column(
                                    mainAxisSize: MainAxisSize.min,
                                    crossAxisAlignment: CrossAxisAlignment.stretch,
                                    children: [
                                      Text(
                                        '${app.tr('report_here')} · ${rec.qrCode}',
                                        style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
                                      ),
                                      const SizedBox(height: 10),
                                      DropdownButtonFormField<String>(
                                        isExpanded: true,
                                        initialValue: cat,
                                        decoration: InputDecoration(labelText: app.tr('report_title_lbl'), isDense: true),
                                        items: const [
                                          DropdownMenuItem(value: 'structural_crack', child: Text('Broken Stone / Wall Crack', maxLines: 1, overflow: TextOverflow.ellipsis)),
                                          DropdownMenuItem(value: 'water_seepage', child: Text('Water Leak / Damp Wall', maxLines: 1, overflow: TextOverflow.ellipsis)),
                                          DropdownMenuItem(value: 'safety_hazard', child: Text('Broken Step / Unsafe Area', maxLines: 1, overflow: TextOverflow.ellipsis)),
                                          DropdownMenuItem(value: 'litter_maintenance', child: Text('Missing Sign / Cleanup', maxLines: 1, overflow: TextOverflow.ellipsis)),
                                        ],
                                        onChanged: (v) => setModalState(() => cat = v ?? cat),
                                      ),
                                      const SizedBox(height: 8),
                                      Wrap(
                                        spacing: 8,
                                        children: [
                                          ('high', app.tr('sev_high')),
                                          ('medium', app.tr('sev_med')),
                                          ('low', app.tr('sev_low')),
                                        ].map((s) => ChoiceChip(label: Text(s.$2), selected: sev == s.$1, onSelected: (_) => setModalState(() => sev = s.$1))).toList(),
                                      ),
                                      const SizedBox(height: 8),
                                      TextField(
                                        controller: noteCtrl,
                                        decoration: InputDecoration(labelText: app.tr('report_desc_lbl')),
                                      ),
                                      const SizedBox(height: 8),
                                      OutlinedButton.icon(
                                        onPressed: () async {
                                          try {
                                            final p = await ImagePicker().pickImage(source: ImageSource.camera, imageQuality: 65, maxWidth: 640);
                                            if (p != null) {
                                              final b = await p.readAsBytes();
                                              if (ctx.mounted) setModalState(() => photoBytes = b);
                                            }
                                          } catch (_) {}
                                        },
                                        icon: const Icon(Icons.camera_alt_outlined, size: 17),
                                        label: Text(photoBytes != null ? 'Photo Attached' : app.tr('attach_photo')),
                                      ),
                                      const SizedBox(height: 10),
                                      FilledButton(
                                        style: FilledButton.styleFrom(backgroundColor: HeritagePalette.crimson),
                                        onPressed: () async {
                                          final res = await app.submitDamageReportOfflineAware(
                                            zoneId: (rec.siteId != null && rec.siteId!.isNotEmpty)
                                                ? (app.zones.where((z) => z.monumentId == rec.siteId).firstOrNull?.id ?? 'main-gopuram')
                                                : 'main-gopuram',
                                            category: cat,
                                            severity: sev,
                                            description: noteCtrl.text.trim().isNotEmpty ? noteCtrl.text.trim() : 'Issue at ${tr?.title ?? rec.qrCode}',
                                            photoBase64: photoBytes != null ? 'data:image/jpeg;base64,${base64Encode(photoBytes!)}' : null,
                                            qrCode: rec.qrCode,
                                          );
                                          if (ctx.mounted) Navigator.pop(ctx);
                                          if (context.mounted) UiFeedback.showSnack(context, res.message, key: 'detail_report_ok');
                                        },
                                        child: Text(app.tr('submit_report')),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                          );
                          noteCtrl.dispose();
                        },
                        icon: const Icon(Icons.report_problem_outlined, color: Colors.white),
                        label: Text(app.tr('report_here'), style: const TextStyle(color: Colors.white)),
                      ),
                    ],
                  ),

                  // Related Heritage Sites
                  if (rec.relatedSites.isNotEmpty) ...[
                    const SizedBox(height: 18),
                    Text(
                      HpLocalization.t(uiLang, 'related_sites'),
                      style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: HeritagePalette.ytText),
                    ),
                    const SizedBox(height: 8),
                    SizedBox(
                      height: 92,
                      child: ListView.separated(
                        scrollDirection: Axis.horizontal,
                        itemCount: rec.relatedSites.length,
                        separatorBuilder: (_, __) => const SizedBox(width: 10),
                        itemBuilder: (_, idx) {
                          final rel = rec.relatedSites[idx];
                          return InkWell(
                            onTap: () async {
                              try {
                                final target = await app.scanHeritageQr(rel['qrCode']?.toString() ?? '', source: 'related_link');
                                if (context.mounted) {
                                  Navigator.of(context).pushReplacement(
                                    MaterialPageRoute(builder: (_) => HeritageDetailScreen(record: target, onOpenOnMap: widget.onOpenOnMap)),
                                  );
                                }
                              } catch (_) {}
                            },
                            child: Container(
                              width: 215,
                              padding: const EdgeInsets.all(10),
                              decoration: BoxDecoration(
                                color: HeritagePalette.ytSurface,
                                borderRadius: BorderRadius.circular(14),
                                border: Border.all(color: HeritagePalette.ytBorder),
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  Text(rel['title']?.toString() ?? '', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13, color: HeritagePalette.ytText)),
                                  const SizedBox(height: 3),
                                  Text(rel['city']?.toString() ?? '', style: const TextStyle(fontSize: 11, color: HeritagePalette.ytMuted)),
                                  Text(rel['qrCode']?.toString() ?? '', style: const TextStyle(fontSize: 10, fontFamily: 'monospace', color: HeritagePalette.ytLavender)),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
      ),
    );
  }
}

class _InfoSection extends StatelessWidget {
  final IconData icon;
  final String title;
  final String body;

  const _InfoSection({required this.icon, required this.title, required this.body});

  @override
  Widget build(BuildContext context) {
    if (body.trim().isEmpty) return const SizedBox.shrink();
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(icon, size: 18, color: HeritagePalette.ytPurple),
                const SizedBox(width: 8),
                Expanded(child: Text(title, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14, color: HeritagePalette.ytText))),
              ],
            ),
            const SizedBox(height: 8),
            Text(body, style: const TextStyle(fontSize: 13, height: 1.48, color: HeritagePalette.ytMuted)),
          ],
        ),
      ),
    );
  }
}
