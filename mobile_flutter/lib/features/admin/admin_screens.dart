import 'dart:convert';
import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/ui_feedback.dart';
import '../../models/models.dart';
import '../../services/app_state.dart';
import '../../widgets/activity_planner_sheet.dart';
import '../../widgets/admin_stepup_dialog.dart';
import '../../widgets/google_style_map.dart';
import '../../widgets/heritage_3d_viewer.dart';
import '../../widgets/heritage_art.dart';
import 'admin_qr_multilingual_screen.dart';

class OperationsDashboardScreen extends StatefulWidget {
  const OperationsDashboardScreen({super.key});

  @override
  State<OperationsDashboardScreen> createState() => _OperationsDashboardScreenState();
}

class _OperationsDashboardScreenState extends State<OperationsDashboardScreen> {
  List<double> _histStress = [];
  List<String> _histLabels = [];
  String _selectedZoneId = 'inner-sanctum';
  bool _showAdmin3D = false;
  bool _executingDecision = false;

  @override
  void initState() {
    super.initState();
    _loadAnalytics();
  }

  Future<void> _loadAnalytics() async {
    final app = context.read<AppState>();
    if (app.demoMode) {
      setState(() {
        _histStress = app.zones.map((z) => z.stressScore.toDouble()).toList();
        _histLabels = app.zones.map((z) => 'Z${z.bleMinor}').toList();
      });
      return;
    }
    try {
      final res = await app.api.request('GET', '/api/admin/analytics', auth: true);
      final hist = (res['telemetryHistory'] as List?) ?? [];
      final last = hist.length > 8 ? hist.sublist(hist.length - 8) : hist;
      if (mounted) {
        setState(() {
          _histStress = last.map((r) => (r['stress_score'] as num).toDouble()).toList();
          _histLabels = last.map((r) => r['zone_id'].toString().substring(0, 3).toUpperCase()).toList();
        });
      }
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    final zones = app.zones;
    final totalOcc = zones.fold<int>(0, (s, z) => s + z.occupancy);
    final critZones = zones.where((z) => z.stressScore >= z.criticalThreshold || z.recoveryLocked).length;
    final avgStress = zones.isEmpty ? 0 : (zones.fold<int>(0, (s, z) => s + z.stressScore) / zones.length).round();
    final openSosList = app.sosAlerts.where((a) => a['status'] != 'resolved').toList();
    final openSos = openSosList.length;
    final openDamageList = app.damageReports.where((d) => d['status'] != 'resolved').toList();
    final openDmg = openDamageList.length;
    final decisions = List<Map<String, dynamic>>.from(app.adminDecisions?['decisions'] ?? []);

    return RefreshIndicator(
      onRefresh: () async {
        await app.refreshLiveAll();
        await _loadAnalytics();
      },
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (openSosList.isNotEmpty) ...[
            Container(
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(13),
              decoration: BoxDecoration(
                color: const Color(0xFFFDF1EF),
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: HeritagePalette.crimson, width: 1.4),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      const Icon(Icons.sos_rounded, color: HeritagePalette.crimson, size: 22),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          'URGENT LIVE SOS ($openSos active)',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(color: HeritagePalette.crimson, fontWeight: FontWeight.w800, fontSize: 13.5),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  ...openSosList.take(3).map((s) => Padding(
                        padding: const EdgeInsets.only(bottom: 6),
                        child: Row(
                          children: [
                            Expanded(
                              child: Text(
                                '${s['visitorName'] ?? 'Visitor'} · ${s['zoneId']} — ${s['message']}',
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(fontSize: 12, color: HeritagePalette.opsText, fontWeight: FontWeight.w600),
                              ),
                            ),
                            const SizedBox(width: 8),
                            FilledButton(
                              style: FilledButton.styleFrom(
                                backgroundColor: HeritagePalette.crimson,
                                foregroundColor: Colors.white,
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                                minimumSize: const Size(0, 32),
                              ),
                              onPressed: () async {
                                try {
                                  await app.api.request('PATCH', '/api/sos/${s['id']}', auth: true, body: {
                                    'status': 'resolved',
                                    'assignedOfficerId': app.currentUser?.id,
                                  });
                                  await app.refreshPublicCatalog();
                                } catch (_) {}
                              },
                              child: const Text('Resolve', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700)),
                            ),
                            const SizedBox(width: 4),
                            IconButton(
                              tooltip: 'Delete SOS',
                              visualDensity: VisualDensity.compact,
                              icon: const Icon(Icons.delete_outline, color: HeritagePalette.crimson, size: 20),
                              onPressed: () async {
                                final ok = await showDialog<bool>(
                                  context: context,
                                  builder: (ctx) => AlertDialog(
                                    title: const Text('Delete SOS Request?'),
                                    content: Text('Delete alert ${s['id']} permanently from portal & live board?'),
                                    actions: [
                                      TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
                                      FilledButton(
                                        style: FilledButton.styleFrom(backgroundColor: HeritagePalette.crimson),
                                        onPressed: () => Navigator.pop(ctx, true),
                                        child: const Text('Delete'),
                                      ),
                                    ],
                                  ),
                                );
                                if (ok != true || !context.mounted) return;
                                final res = await app.deleteSosAlert(s['id'].toString());
                                if (context.mounted) {
                                  UiFeedback.showSnack(context, res.message, key: 'adm_sos_del');
                                }
                              },
                            ),
                          ],
                        ),
                      )),
                ],
              ),
            ),
          ],
          if (openDamageList.isNotEmpty) ...[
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
                          child: Row(
                            children: [
                              const Icon(Icons.report_problem_outlined, color: HeritagePalette.antiqueGold, size: 19),
                              const SizedBox(width: 7),
                              Expanded(
                                child: Text(
                                  'Live Visitor Reports & Photos ($openDmg)',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5, color: HeritagePalette.opsText),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    ...openDamageList.take(3).map((d) {
                      final rawImg = (d['photoDataUrl'] ?? d['photoBase64'] ?? d['photoHint'])?.toString().trim();
                      Uint8List? imgBytes;
                      if (rawImg != null && (rawImg.startsWith('data:image/') || rawImg.length > 100)) {
                        try {
                          imgBytes = base64Decode(rawImg.contains(',') ? rawImg.split(',').last : rawImg);
                        } catch (_) {}
                      }
                      return Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: HeritagePalette.opsSurfaceAlt,
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: HeritagePalette.opsBorder),
                          ),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              if (imgBytes != null) ...[
                                InkWell(
                                  onTap: () => showDialog<void>(
                                    context: context,
                                    builder: (ctx) => Dialog(
                                      child: Column(
                                        mainAxisSize: MainAxisSize.min,
                                        children: [
                                          Image.memory(imgBytes!, fit: BoxFit.contain),
                                          Padding(
                                            padding: const EdgeInsets.all(12),
                                            child: Text(d['description']?.toString() ?? '', style: const TextStyle(fontSize: 13)),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ),
                                  child: ClipRRect(
                                    borderRadius: BorderRadius.circular(8),
                                    child: Image.memory(imgBytes, width: 62, height: 62, fit: BoxFit.cover),
                                  ),
                                ),
                                const SizedBox(width: 10),
                              ],
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      '${d['id']} · ${(d['severity'] ?? 'medium').toString().toUpperCase()}',
                                      style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: HeritagePalette.opsAccent),
                                    ),
                                    Text(
                                      d['description']?.toString() ?? '',
                                      maxLines: 2,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(fontSize: 12.5, color: HeritagePalette.opsText, fontWeight: FontWeight.w600),
                                    ),
                                  ],
                                ),
                              ),
                              const SizedBox(width: 6),
                              TextButton(
                                onPressed: () async {
                                  try {
                                    await app.api.request('PATCH', '/api/damage-reports/${d['id']}', auth: true, body: {
                                      'status': 'resolved',
                                      'assignedOfficerId': app.currentUser?.id,
                                    });
                                    await app.refreshPublicCatalog();
                                  } catch (_) {}
                                },
                                child: const Text('Fix', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                              ),
                              IconButton(
                                tooltip: 'Delete Report',
                                visualDensity: VisualDensity.compact,
                                icon: const Icon(Icons.delete_outline, size: 18, color: HeritagePalette.crimson),
                                onPressed: () async {
                                  final ok = await showDialog<bool>(
                                    context: context,
                                    builder: (ctx) => AlertDialog(
                                      title: const Text('Delete Damage Report?'),
                                      content: Text('Delete report ${d['id']} permanently?'),
                                      actions: [
                                        TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
                                        FilledButton(
                                          style: FilledButton.styleFrom(backgroundColor: HeritagePalette.crimson),
                                          onPressed: () => Navigator.pop(ctx, true),
                                          child: const Text('Delete'),
                                        ),
                                      ],
                                    ),
                                  );
                                  if (ok != true || !context.mounted) return;
                                  final res = await app.deleteDamageReport(d['id'].toString());
                                  if (context.mounted) {
                                    UiFeedback.showSnack(context, res.message, key: 'adm_dmg_del');
                                  }
                                },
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
          ],
          GridView.count(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            crossAxisCount: 2,
            mainAxisSpacing: 10,
            crossAxisSpacing: 10,
            childAspectRatio: 1.55,
            children: [
              _KpiTile(label: 'Visitors Inside', value: '$totalOcc', accent: HeritagePalette.opsAccent),
              _KpiTile(label: 'Avg Stress Budget', value: '$avgStress%', accent: HeritagePalette.antiqueGold),
              _KpiTile(label: 'Critical / Locked', value: '$critZones / ${zones.length}', accent: HeritagePalette.crimson),
              _KpiTile(label: 'SOS / Damage Open', value: '$openSos / $openDmg', accent: HeritagePalette.opsGreen),
            ],
          ),
          const SizedBox(height: 12),

          // Management Shortcuts (QR Plaques & Multilingual Studio + Ops Actions)
          Card(
            color: HeritagePalette.royalNavy,
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Row(
                children: [
                  const Icon(Icons.qr_code_2, color: HeritagePalette.antiqueGoldLight, size: 28),
                  const SizedBox(width: 12),
                  const Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'QR Plaques & Multilingual CMS',
                          style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 13.5),
                        ),
                        Text(
                          'Generate PNG/PDF QR codes, edit & approve 17+ native translations',
                          style: TextStyle(color: Colors.white70, fontSize: 11),
                        ),
                      ],
                    ),
                  ),
                  FilledButton(
                    style: FilledButton.styleFrom(
                      backgroundColor: HeritagePalette.antiqueGold,
                      foregroundColor: HeritagePalette.royalNavy,
                    ),
                    onPressed: () => Navigator.of(context).push(
                      MaterialPageRoute(builder: (_) => const AdminQrMultilingualScreen()),
                    ),
                    child: const Text('Open CMS', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12)),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 14),

          // Real-World On-the-Spot Decision Maker Panel
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Expanded(
                        child: Row(
                          children: [
                            Icon(Icons.bolt, size: 18, color: HeritagePalette.opsAccent),
                            SizedBox(width: 6),
                            Expanded(
                              child: Text(
                                'On-the-Spot Decision Maker',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 8),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                        decoration: BoxDecoration(
                          color: (app.adminStepUpVerified ? HeritagePalette.opsGreen : HeritagePalette.opsGold).withValues(alpha: 0.16),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Text(
                          app.adminStepUpVerified ? '2FA CLEARED' : '2FA LOCKED',
                          style: TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w700,
                            color: app.adminStepUpVerified ? HeritagePalette.opsGreen : HeritagePalette.opsGold,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text(
                    'Confidence: ${app.adminDecisions?['confidencePct'] ?? 85}% · Actionable recommendations from live telemetry & queues',
                    style: const TextStyle(fontSize: 11, color: HeritagePalette.opsMuted),
                  ),
                  const SizedBox(height: 10),
                  if (decisions.isEmpty)
                    const Text('Refreshing live decision queue...', style: TextStyle(fontSize: 12, color: HeritagePalette.opsMuted))
                  else
                    ...decisions.take(3).map((dec) {
                      final urgency = dec['urgency']?.toString() ?? 'normal';
                      final reqStepUp = dec['requiresStepUp'] == true;
                      final col = urgency == 'critical'
                          ? HeritagePalette.crimson
                          : urgency == 'high'
                              ? HeritagePalette.opsAccent
                              : urgency == 'moderate'
                                  ? HeritagePalette.opsGold
                                  : HeritagePalette.opsGreen;
                      return Container(
                        margin: const EdgeInsets.only(bottom: 10),
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: HeritagePalette.opsSurfaceAlt,
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: col.withValues(alpha: 0.45)),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                                  decoration: BoxDecoration(color: col.withValues(alpha: 0.2), borderRadius: BorderRadius.circular(8)),
                                  child: Text(urgency.toUpperCase(), style: TextStyle(fontSize: 9.5, fontWeight: FontWeight.w700, color: col)),
                                ),
                                if (reqStepUp)
                                  const Text('Requires 2FA Clearance', style: TextStyle(fontSize: 10, color: HeritagePalette.opsGold)),
                              ],
                            ),
                            const SizedBox(height: 6),
                            Text(dec['title']?.toString() ?? '', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                            const SizedBox(height: 3),
                            Text(dec['summary']?.toString() ?? '', style: const TextStyle(fontSize: 11.5, color: HeritagePalette.opsMuted, height: 1.35)),
                            const SizedBox(height: 10),
                            SizedBox(
                              width: double.infinity,
                              child: FilledButton.icon(
                                style: FilledButton.styleFrom(backgroundColor: col, padding: const EdgeInsets.symmetric(vertical: 9)),
                                onPressed: _executingDecision
                                    ? null
                                    : () async {
                                        if (reqStepUp) {
                                          final ok = await ensureAdminStepUpClearance(context);
                                          if (!ok) return;
                                        }
                                        setState(() => _executingDecision = true);
                                        try {
                                          final msg = await app.executeAdminDecision(dec);
                                          if (context.mounted) {
                                            ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg)));
                                          }
                                        } catch (e) {
                                          if (context.mounted) {
                                            ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Failed: $e')));
                                          }
                                        } finally {
                                          if (mounted) setState(() => _executingDecision = false);
                                        }
                                      },
                                icon: const Icon(Icons.play_arrow, size: 16),
                                label: Text(dec['actionLabel']?.toString() ?? 'Execute Decision', style: const TextStyle(fontSize: 12)),
                              ),
                            ),
                          ],
                        ),
                      );
                    }),
                  const SizedBox(height: 6),
                  Align(
                    alignment: Alignment.centerRight,
                    child: TextButton.icon(
                      onPressed: () => showAssignActivitySheet(context, authorityMode: true),
                      icon: const Icon(Icons.assignment_ind_outlined, size: 16, color: HeritagePalette.opsAccent),
                      label: const Text('Assign Officer / Crew Activity', style: TextStyle(fontSize: 12, color: HeritagePalette.opsAccent)),
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 14),

          GoogleStyleMonumentMap(
            showCampusZones: true,
            zones: zones,
            selectedZoneId: _selectedZoneId,
            onSelectZone: (id) => setState(() => _selectedZoneId = id),
            darkMode: false,
            offlineMode: !app.backendOnline || app.demoMode,
            height: 260,
          ),
          const SizedBox(height: 14),

          // On-Demand Classic 3D Authority Structural Stress Twin
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Expanded(
                        child: Row(
                          children: [
                            Icon(Icons.view_in_ar, color: HeritagePalette.opsAccent, size: 18),
                            SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                '3D Structural Stress Twin',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5),
                              ),
                            ),
                          ],
                        ),
                      ),
                      TextButton(
                        onPressed: () => setState(() => _showAdmin3D = !_showAdmin3D),
                        child: Text(_showAdmin3D ? 'Collapse' : 'Open 3D Twin'),
                      ),
                    ],
                  ),
                  if (_showAdmin3D) ...[
                    const SizedBox(height: 8),
                    Interactive3DMonumentWidget(
                      zones: zones,
                      selectedZoneId: _selectedZoneId,
                      onSelectZone: (id) => setState(() => _selectedZoneId = id),
                      darkMode: false,
                      height: 260,
                    ),
                  ],
                ],
              ),
            ),
          ),
          const SizedBox(height: 14),

          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('Stress Budget Telemetry Trend', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 14)),
                  const SizedBox(height: 4),
                  const Text('Red line marks 85% conservation recovery threshold', style: TextStyle(fontSize: 11, color: HeritagePalette.opsMuted)),
                  const SizedBox(height: 10),
                  StressHistoryChart(
                    values: _histStress,
                    labels: _histLabels,
                    barColor: HeritagePalette.opsAccent,
                    darkMode: false,
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _KpiTile extends StatelessWidget {
  final String label;
  final String value;
  final Color accent;
  const _KpiTile({required this.label, required this.value, required this.accent});

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(label, style: const TextStyle(fontSize: 11.5, color: HeritagePalette.opsMuted)),
            Text(value, style: AppTheme.monoMetric(context, size: 22, color: accent)),
          ],
        ),
      ),
    );
  }
}

class MicroZonesMonitorScreen extends StatelessWidget {
  const MicroZonesMonitorScreen({super.key});

  Future<void> _toggleLock(BuildContext context, ZoneModel zone) async {
    final app = context.read<AppState>();
    final cleared = await ensureAdminStepUpClearance(context);
    if (!cleared) return;
    try {
      await app.api.request('POST', '/api/zones/${zone.id}/recovery-lock', auth: true, body: {
        'locked': !zone.recoveryLocked,
        'note': 'Authorized officer toggle with 2FA clearance',
      });
      await app.refreshLiveAll();
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Lock toggle failed: $e')));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    return ListView.separated(
      padding: const EdgeInsets.all(16),
      itemCount: app.zones.length,
      separatorBuilder: (_, __) => const SizedBox(height: 12),
      itemBuilder: (context, i) {
        final z = app.zones[i];
        final isWarn = z.stressScore >= z.warningThreshold;
        final isCrit = z.stressScore >= z.criticalThreshold || z.recoveryLocked;
        return Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('${z.id} · ${z.nodeId}', style: const TextStyle(fontSize: 10.5, fontFamily: 'monospace', color: HeritagePalette.opsMuted)),
                          Text(z.name, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
                        ],
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                      decoration: BoxDecoration(
                        color: (isCrit ? HeritagePalette.crimson : isWarn ? HeritagePalette.opsGold : HeritagePalette.opsGreen).withValues(alpha: 0.16),
                        borderRadius: BorderRadius.circular(14),
                      ),
                      child: Text(
                        z.recoveryLocked ? 'RECOVERY LOCK (${z.stressScore}%)' : '${z.stressScore}% Stress',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          color: isCrit ? HeritagePalette.crimson : isWarn ? HeritagePalette.opsGold : HeritagePalette.opsGreen,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Text(
                  'Occ: ${z.occupancy}/${z.capacity} · ${z.temperatureC}°C · ${z.humidityPct}% RH · ${z.co2Ppm} ppm · ${z.noiseDb} dB · ${z.vibrationG} g',
                  style: const TextStyle(fontSize: 11.5, fontFamily: 'monospace', color: HeritagePalette.opsMuted),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: FilledButton.icon(
                        style: FilledButton.styleFrom(
                          backgroundColor: z.recoveryLocked ? HeritagePalette.opsGreen : HeritagePalette.crimson,
                        ),
                        onPressed: () => _toggleLock(context, z),
                        icon: Icon(z.recoveryLocked ? Icons.lock_open : Icons.lock, size: 16),
                        label: Text(z.recoveryLocked ? 'Authorize Reopen' : 'Engage Cooling Lock'),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}

class CrowdFlowAndSimulatorScreen extends StatefulWidget {
  const CrowdFlowAndSimulatorScreen({super.key});

  @override
  State<CrowdFlowAndSimulatorScreen> createState() => _CrowdFlowAndSimulatorScreenState();
}

class _CrowdFlowAndSimulatorScreenState extends State<CrowdFlowAndSimulatorScreen> {
  bool _rainRush = true;
  bool _closeEastGate = false;
  bool _festivalProcession = false;
  bool _vipMovement = false;
  double _crowdMultiplier = 1.4;
  Map<String, dynamic>? _sim;
  List<Map<String, dynamic>> _dispersal = [];

  @override
  void initState() {
    super.initState();
    _runSim();
  }

  Future<void> _runSim() async {
    final app = context.read<AppState>();
    try {
      final sim = await app.api.request('POST', '/api/simulate/flow', auth: true, body: {
        'rainRush': _rainRush,
        'closeEastGate': _closeEastGate,
        'festivalProcession': _festivalProcession,
        'vipMovement': _vipMovement,
        'crowdMultiplier': _crowdMultiplier,
      });
      final disp = await app.api.request('GET', '/api/evacuation/dispersal${_closeEastGate ? '?closed=EXIT-EAST' : ''}');
      if (mounted) {
        setState(() {
          _sim = sim;
          _dispersal = List<Map<String, dynamic>>.from(disp['routes'] ?? []);
        });
      }
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    final timeline = (_sim?['timeline'] as List?) ?? [];
    final peaks = timeline.map((step) {
      final zones = (step['zones'] as List?) ?? [];
      double maxUtil = 0;
      for (final z in zones) {
        final u = (z['utilizationPct'] as num?)?.toDouble() ?? 0;
        if (u > maxUtil) maxUtil = u;
      }
      return maxUtil;
    }).toList();
    final labels = timeline.map((s) => '+${s['minute']}m').toList();

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('What-If Surge Simulator (10–60 Min)', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Sudden Rainfall Shelter Rush', style: TextStyle(fontSize: 13)),
                  value: _rainRush,
                  onChanged: (v) {
                    setState(() => _rainRush = v);
                    _runSim();
                  },
                ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Close East Garden Gate', style: TextStyle(fontSize: 13)),
                  value: _closeEastGate,
                  onChanged: (v) {
                    setState(() => _closeEastGate = v);
                    _runSim();
                  },
                ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Festival Procession / VIP Hold', style: TextStyle(fontSize: 13)),
                  value: _festivalProcession || _vipMovement,
                  onChanged: (v) {
                    setState(() {
                      _festivalProcession = v;
                      _vipMovement = v;
                    });
                    _runSim();
                  },
                ),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text('Crowd Arrival Multiplier', style: TextStyle(fontSize: 12.5)),
                    Text('${_crowdMultiplier.toStringAsFixed(1)}x', style: AppTheme.monoMetric(context, size: 14)),
                  ],
                ),
                Slider(
                  min: 1.0,
                  max: 2.4,
                  divisions: 14,
                  value: _crowdMultiplier,
                  onChanged: (v) => setState(() => _crowdMultiplier = v),
                  onChangeEnd: (_) => _runSim(),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),

        if (peaks.isNotEmpty)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Bottlenecks: ${((_sim?['bottleneckZones'] as List?) ?? []).join(', ')}',
                    style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: HeritagePalette.opsAccent),
                  ),
                  const SizedBox(height: 10),
                  StressHistoryChart(values: peaks, labels: labels, barColor: HeritagePalette.opsAccent),
                ],
              ),
            ),
          ),
        const SizedBox(height: 12),

        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Multi-Exit Dispersal Balancing', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 14)),
                const SizedBox(height: 8),
                ..._dispersal.map((r) => Padding(
                      padding: const EdgeInsets.symmetric(vertical: 5),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Expanded(child: Text('${r['fromZoneName']} -> ${r['assignedExitName']}', style: const TextStyle(fontSize: 12.5))),
                          Text('~${r['estimatedClearMinutes']}m', style: AppTheme.monoMetric(context, size: 12.5, color: HeritagePalette.opsGreen)),
                        ],
                      ),
                    )),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
