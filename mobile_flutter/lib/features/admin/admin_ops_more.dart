import 'dart:convert';
import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/ui_feedback.dart';
import '../../services/app_state.dart';
import '../../widgets/admin_stepup_dialog.dart';
import '../../widgets/profile_editor_sheet.dart';

class DispatchAndTriageScreen extends StatelessWidget {
  const DispatchAndTriageScreen({super.key});

  Future<void> _resolveSos(BuildContext context, String id) async {
    final app = context.read<AppState>();
    if (!app.backendOnline || app.demoMode) {
      for (final a in app.sosAlerts) {
        if (a['id']?.toString() == id) a['status'] = 'resolved';
      }
      if (context.mounted) UiFeedback.showSnack(context, 'Marked SOS resolved locally.', key: 'sos_ok');
      return;
    }
    try {
      await app.api.request('PATCH', '/api/sos/$id', auth: true, body: {
        'status': 'resolved',
        'assignedOfficerId': app.currentUser?.id,
      });
      await app.refreshPublicCatalog();
    } catch (e) {
      if (context.mounted) {
        UiFeedback.showSnack(context, 'Could not update SOS: $e', key: 'sos_err');
      }
    }
  }

  Future<void> _deleteSos(BuildContext context, String id) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Delete SOS Alert?'),
        content: Text('Delete SOS request $id permanently from Admin Portal and database?'),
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
    final res = await context.read<AppState>().deleteSosAlert(id);
    if (context.mounted) {
      UiFeedback.showSnack(context, res.message, key: 'sos_del');
    }
  }

  Future<void> _resolveDamage(BuildContext context, String id) async {
    final app = context.read<AppState>();
    if (!app.backendOnline || app.demoMode) {
      for (final d in app.damageReports) {
        if (d['id']?.toString() == id) d['status'] = 'resolved';
      }
      if (context.mounted) UiFeedback.showSnack(context, 'Marked report fixed locally.', key: 'dmg_ok');
      return;
    }
    try {
      await app.api.request('PATCH', '/api/damage-reports/$id', auth: true, body: {
        'status': 'resolved',
        'assignedOfficerId': app.currentUser?.id,
      });
      await app.refreshPublicCatalog();
    } catch (e) {
      if (context.mounted) {
        UiFeedback.showSnack(context, 'Could not update report: $e', key: 'dmg_err');
      }
    }
  }

  Future<void> _deleteDamage(BuildContext context, String id) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Delete Damage Report?'),
        content: Text('Delete report $id and attached photo permanently from Admin Portal?'),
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
    final res = await context.read<AppState>().deleteDamageReport(id);
    if (context.mounted) {
      UiFeedback.showSnack(context, res.message, key: 'dmg_del');
    }
  }

  Future<void> _advanceQueue(BuildContext context, String spotId) async {
    final app = context.read<AppState>();
    try {
      await app.api.request('POST', '/api/photo-queue/$spotId/advance', auth: true);
      await app.refreshPublicCatalog();
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Queue advance failed: $e')));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Text('LIVE SOS ALERTS', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 1.1, color: HeritagePalette.crimson)),
        const SizedBox(height: 8),
        if (app.sosAlerts.isEmpty)
          const Card(
            child: Padding(
              padding: EdgeInsets.all(14),
              child: Text('No SOS alerts right now.', style: TextStyle(fontSize: 12.5, color: HeritagePalette.stoneGrey)),
            ),
          )
        else
          ...app.sosAlerts.take(15).map((a) {
            final isResolved = a['status'] == 'resolved';
            final id = a['id']?.toString() ?? '';
            return Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Card(
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              '$id · ${a['zoneId']} (${a['visitorName'] ?? 'Visitor'})',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5),
                            ),
                          ),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                            decoration: BoxDecoration(
                              color: (isResolved ? HeritagePalette.opsGreen : HeritagePalette.crimson).withValues(alpha: 0.14),
                              borderRadius: BorderRadius.circular(8),
                            ),
                            child: Text(
                              (a['status'] ?? 'dispatched').toString().toUpperCase(),
                              style: TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w800,
                                color: isResolved ? HeritagePalette.opsGreen : HeritagePalette.crimson,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 4),
                      Text(
                        '${a['message']}\nExit: ${a['assignedExit'] ?? 'North Main Gate'}',
                        style: const TextStyle(fontSize: 12, color: HeritagePalette.stoneGrey),
                      ),
                      const SizedBox(height: 10),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.end,
                        children: [
                          OutlinedButton.icon(
                            style: OutlinedButton.styleFrom(
                              foregroundColor: HeritagePalette.crimson,
                              side: const BorderSide(color: HeritagePalette.crimson),
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                            ),
                            onPressed: () => _deleteSos(context, id),
                            icon: const Icon(Icons.delete_outline, size: 16),
                            label: const Text('Delete', style: TextStyle(fontSize: 12)),
                          ),
                          const SizedBox(width: 8),
                          if (!isResolved)
                            FilledButton(
                              style: FilledButton.styleFrom(backgroundColor: HeritagePalette.opsAccent),
                              onPressed: () => _resolveSos(context, id),
                              child: const Text('Resolve'),
                            )
                          else
                            const Text('Resolved', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: HeritagePalette.opsGreen)),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            );
          }),
        const SizedBox(height: 14),

        const Text('DAMAGE TRIAGE & PHOTO REPORTS', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 1.1, color: HeritagePalette.antiqueGold)),
        const SizedBox(height: 8),
        ...app.damageReports.take(20).map((r) {
          final rawPhoto = (r['photoDataUrl'] ?? r['photoBase64'] ?? r['photoHint'])?.toString().trim();
          var photoBytes = <int>[];
          if (rawPhoto != null && (rawPhoto.startsWith('data:image/') || rawPhoto.length > 100)) {
            try {
              photoBytes = base64Decode(rawPhoto.contains(',') ? rawPhoto.split(',').last : rawPhoto);
            } catch (_) {}
          }
          return Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Card(
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Expanded(
                          child: Text(
                            '${r['id']} · ${r['zoneId']} (${r['category']})',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
                          ),
                        ),
                        if (r['status'] != 'resolved')
                          TextButton(
                            onPressed: () => _resolveDamage(context, r['id'].toString()),
                            child: const Text('Mark Fixed'),
                          )
                        else
                          const Text('Fixed', style: TextStyle(fontSize: 11, color: HeritagePalette.opsGreen)),
                        IconButton(
                          tooltip: 'Delete Report',
                          visualDensity: VisualDensity.compact,
                          icon: const Icon(Icons.delete_outline, size: 19, color: HeritagePalette.crimson),
                          onPressed: () => _deleteDamage(context, r['id'].toString()),
                        ),
                      ],
                    ),
                    Text(r['description']?.toString() ?? '', style: const TextStyle(fontSize: 12.5, color: HeritagePalette.opsText)),
                    const SizedBox(height: 2),
                    Text(
                      'Severity: ${(r['severity'] ?? 'medium').toString().toUpperCase()} · Count: ${r['reportCount'] ?? 1}'
                      '${r['reporterName'] != null ? ' · By ${r['reporterName']}' : ''}',
                      style: const TextStyle(fontSize: 11, color: HeritagePalette.opsAccent, fontWeight: FontWeight.w600),
                    ),
                    if (photoBytes.isNotEmpty) ...[
                      const SizedBox(height: 8),
                      InkWell(
                        borderRadius: BorderRadius.circular(10),
                        onTap: () => showDialog<void>(
                          context: context,
                          builder: (ctx) => Dialog(
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                AppBar(
                                  backgroundColor: Colors.white,
                                  foregroundColor: HeritagePalette.opsText,
                                  elevation: 0,
                                  title: Text('${r['id']} · ${r['zoneId']}', style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w700)),
                                ),
                                Image.memory(
                                  Uint8List.fromList(photoBytes),
                                  fit: BoxFit.contain,
                                ),
                                Padding(
                                  padding: const EdgeInsets.all(12),
                                  child: Text(r['description']?.toString() ?? '', style: const TextStyle(fontSize: 13)),
                                ),
                              ],
                            ),
                          ),
                        ),
                        child: Stack(
                          children: [
                            ClipRRect(
                              borderRadius: BorderRadius.circular(10),
                              child: Image.memory(
                                Uint8List.fromList(photoBytes),
                                height: 155,
                                width: double.infinity,
                                fit: BoxFit.cover,
                              ),
                            ),
                            Positioned(
                              right: 8,
                              bottom: 8,
                              child: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                                decoration: BoxDecoration(
                                  color: Colors.black.withValues(alpha: 0.72),
                                  borderRadius: BorderRadius.circular(8),
                                ),
                                child: const Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Icon(Icons.zoom_in, size: 13, color: Colors.white),
                                    SizedBox(width: 4),
                                    Text('View Photo', style: TextStyle(color: Colors.white, fontSize: 10.5, fontWeight: FontWeight.w700)),
                                  ],
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          );
        }),

        const SizedBox(height: 14),
        const Text('PHOTO CHOKEPOINT QUEUES', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 1.1, color: HeritagePalette.opsMuted)),
        const SizedBox(height: 8),
        ...app.photoSpots.map((sp) => Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Card(
                child: ListTile(
                  title: Text(sp['name']?.toString() ?? '', style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600)),
                  subtitle: Text('Waiting: ${(sp['queue'] as List?)?.length ?? 0}'),
                  trailing: OutlinedButton(
                    onPressed: () => _advanceQueue(context, sp['id'].toString()),
                    child: const Text('Next Turn'),
                  ),
                ),
              ),
            )),
      ],
    );
  }
}

class DevicesAnalyticsAndSettingsScreen extends StatefulWidget {
  const DevicesAnalyticsAndSettingsScreen({super.key});

  @override
  State<DevicesAnalyticsAndSettingsScreen> createState() => _DevicesAnalyticsAndSettingsScreenState();
}

class _DevicesAnalyticsAndSettingsScreenState extends State<DevicesAnalyticsAndSettingsScreen> {
  final _ticketQrCtrl = TextEditingController();
  String? _ticketVerifyMsg;
  String? _signedArtisanToken;
  String? _csvPreview;

  @override
  void dispose() {
    _ticketQrCtrl.dispose();
    super.dispose();
  }

  Future<void> _verifyTicket() async {
    final app = context.read<AppState>();
    try {
      final res = await app.api.request('POST', '/api/tickets/verify', auth: true, body: {'qrToken': _ticketQrCtrl.text.trim()});
      setState(() => _ticketVerifyMsg = res['valid'] == true
          ? 'Checked in ${res['ticket']['id']} (${res['ticket']['monument_id']})'
          : 'Invalid: ${res['reason']}');
    } catch (e) {
      setState(() => _ticketVerifyMsg = 'Verify failed: $e');
    }
  }

  Future<void> _signArtisan() async {
    final app = context.read<AppState>();
    try {
      final res = await app.api.request('POST', '/api/admin/artisans/sign', auth: true, body: {'artisanId': 'ART-01', 'batchCode': 'GI-2026'});
      setState(() => _signedArtisanToken = res['token']?.toString());
    } catch (e) {
      setState(() => _signedArtisanToken = 'Error: $e');
    }
  }

  Future<void> _exportCsv() async {
    final app = context.read<AppState>();
    try {
      final csv = await app.api.requestRaw('/api/admin/analytics/export');
      setState(() => _csvPreview = csv.split('\n').take(6).join('\n'));
    } catch (e) {
      setState(() => _csvPreview = 'Export failed: $e');
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Text('WIFI ROUTER & ZONE MONITORS', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 1.1, color: HeritagePalette.opsAccent)),
        const SizedBox(height: 8),
        ...app.hardwareNodes.map((n) => Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Card(
                child: ListTile(
                  title: Text('${n['nodeId']} (${n['zoneId']})', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                  subtitle: Text('Zone Channel #${n['bleMinor']} · Updates: ${n['packetCount'] ?? 0} · ${n['calibrationStatus'] ?? 'active'}',
                      style: const TextStyle(fontSize: 11.5, fontFamily: 'monospace')),
                  trailing: Text(
                    (n['status'] ?? 'offline').toString().toUpperCase(),
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                      color: n['status'] == 'online' ? HeritagePalette.opsGreen : HeritagePalette.opsMuted,
                    ),
                  ),
                ),
              ),
            )),
        const SizedBox(height: 14),

        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text('Gate QR Ticket Check-In', style: TextStyle(fontWeight: FontWeight.w700)),
                const SizedBox(height: 8),
                TextField(controller: _ticketQrCtrl, decoration: const InputDecoration(hintText: 'HP-TKT:...')),
                const SizedBox(height: 8),
                FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: HeritagePalette.opsAccent),
                  onPressed: _verifyTicket,
                  child: const Text('Verify Visitor QR'),
                ),
                if (_ticketVerifyMsg != null) ...[
                  const SizedBox(height: 6),
                  Text(_ticketVerifyMsg!, style: const TextStyle(fontSize: 12)),
                ],
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),

        // Strict Security & RBAC Control Card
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
                      child: Text(
                        'Security & Admin Clearance',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(
                        color: (app.adminStepUpVerified ? HeritagePalette.opsGreen : HeritagePalette.opsGold).withValues(alpha: 0.16),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Text(
                        app.adminStepUpVerified ? 'STEP-UP ACTIVE' : 'PIN / OTP LOCKED',
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w700,
                          color: app.adminStepUpVerified ? HeritagePalette.opsGreen : HeritagePalette.opsGold,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Text(
                  'Portal Separation: Enforced · Denied Attempts Logged: ${app.securityPosture?['deniedAttemptsLogged'] ?? 0}',
                  style: const TextStyle(fontSize: 11.5, color: HeritagePalette.opsMuted),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: () async {
                          await ensureAdminStepUpClearance(context);
                        },
                        icon: const Icon(Icons.verified_user_outlined, size: 15),
                        label: const Text('Unlock 2FA Clearance'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: OutlinedButton(
                        onPressed: () async {
                          try {
                            await app.api.revokeSessions();
                            if (context.mounted) {
                              ScaffoldMessenger.of(context).showSnackBar(
                                const SnackBar(content: Text('All refresh sessions revoked.')),
                              );
                            }
                          } catch (_) {}
                        },
                        child: const Text('Revoke Sessions'),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                OutlinedButton.icon(
                  onPressed: () => showProfileEditorSheet(context, darkMode: false),
                  icon: const Icon(Icons.badge_outlined, size: 16),
                  label: Text('Edit Officer Profile (${app.currentUser?.name ?? 'Officer'})'),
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
                const Text('Artisan QR Signing & CSV Analytics Export', style: TextStyle(fontWeight: FontWeight.w700)),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton(onPressed: _signArtisan, child: const Text('Sign Artisan Tag')),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: FilledButton(
                        style: FilledButton.styleFrom(backgroundColor: HeritagePalette.opsAccent),
                        onPressed: _exportCsv,
                        child: const Text('Export CSV'),
                      ),
                    ),
                  ],
                ),
                if (_signedArtisanToken != null) ...[
                  const SizedBox(height: 8),
                  SelectableText(_signedArtisanToken!, style: const TextStyle(fontFamily: 'monospace', fontSize: 11.5, color: HeritagePalette.opsGreen)),
                ],
                if (_csvPreview != null) ...[
                  const SizedBox(height: 8),
                  SelectableText(_csvPreview!, style: const TextStyle(fontFamily: 'monospace', fontSize: 10.5, color: HeritagePalette.opsMuted)),
                ],
              ],
            ),
          ),
        ),
      ],
    );
  }
}
