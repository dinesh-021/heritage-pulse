import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/ui_feedback.dart';
import '../../services/app_state.dart';
import 'admin_ops_more.dart';
import 'admin_qr_multilingual_screen.dart';
import 'admin_screens.dart';

class AdminShell extends StatefulWidget {
  const AdminShell({super.key});

  @override
  State<AdminShell> createState() => _AdminShellState();
}

class _AdminShellState extends State<AdminShell> {
  int _tab = 0;

  static const _items = [
    (icon: Icons.dashboard_outlined, label: 'Ops'),
    (icon: Icons.sensors_outlined, label: 'Zones'),
    (icon: Icons.alt_route_outlined, label: 'Flows'),
    (icon: Icons.warning_amber_outlined, label: 'Triage'),
    (icon: Icons.tune_outlined, label: 'Control'),
  ];

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();

    // Hard client-side guard complementing backend RBAC
    if (!(app.currentUser?.isAuthority ?? false)) {
      return const Scaffold(body: Center(child: Text('Staff login required')));
    }

    if (app.errorMessage != null) {
      final err = app.errorMessage!;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) {
          UiFeedback.showSnack(context, err, key: 'admin_err');
          app.clearError();
        }
      });
    }

    const screens = [
      OperationsDashboardScreen(),
      MicroZonesMonitorScreen(),
      CrowdFlowAndSimulatorScreen(),
      DispatchAndTriageScreen(),
      DevicesAnalyticsAndSettingsScreen(),
    ];

    // Minimal Classic Authority Operations Console (Light architectural theme)
    return Theme(
      data: AppTheme.authorityTheme(),
      child: Scaffold(
        backgroundColor: HeritagePalette.opsBg,
        body: SafeArea(
          bottom: false,
          child: Column(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                decoration: const BoxDecoration(
                  color: HeritagePalette.opsSurface,
                  border: Border(bottom: BorderSide(color: HeritagePalette.opsBorder)),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            app.tr('admin_panel').toUpperCase(),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, letterSpacing: 0.9, color: HeritagePalette.opsAccent),
                          ),
                          Text(
                            '${app.currentUser?.name ?? 'Staff'} (${app.currentUser?.role ?? ''})',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 12.5, color: HeritagePalette.opsText, fontWeight: FontWeight.w600),
                          ),
                        ],
                      ),
                    ),
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        IconButton(
                          visualDensity: VisualDensity.compact,
                          onPressed: () => Navigator.of(context).push(
                            MaterialPageRoute(builder: (_) => const AdminQrMultilingualScreen()),
                          ),
                          icon: const Icon(Icons.qr_code_2, size: 22, color: HeritagePalette.royalNavy),
                          tooltip: app.tr('admin_qr_cms'),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                          decoration: BoxDecoration(
                            color: HeritagePalette.opsSurfaceAlt,
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(
                              color: app.wsConnected ? HeritagePalette.opsGreen : HeritagePalette.opsAccent,
                            ),
                          ),
                          child: Text(
                            !app.backendOnline
                                ? app.tr('offline_badge')
                                : (app.wsConnected ? 'LIVE' : 'SYNC 4S'),
                            style: TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.w700,
                              color: app.wsConnected ? HeritagePalette.opsGreen : HeritagePalette.opsAccent,
                            ),
                          ),
                        ),
                        IconButton(
                          visualDensity: VisualDensity.compact,
                          onPressed: app.signOut,
                          icon: const Icon(Icons.logout, size: 19, color: HeritagePalette.opsMuted),
                          tooltip: app.tr('sign_out'),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              Expanded(
                child: IndexedStack(
                  index: _tab,
                  children: screens,
                ),
              ),
            ],
          ),
        ),
        bottomNavigationBar: SafeArea(
          child: Container(
            height: 64,
            decoration: const BoxDecoration(
              color: HeritagePalette.opsSurface,
              border: Border(top: BorderSide(color: HeritagePalette.opsBorder)),
            ),
            child: Row(
              children: List.generate(_items.length, (i) {
                final item = _items[i];
                final active = _tab == i;
                return Expanded(
                  child: InkWell(
                    onTap: () => setState(() => _tab = i),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(
                          item.icon,
                          size: 21,
                          color: active ? HeritagePalette.opsAccent : HeritagePalette.opsMuted,
                        ),
                        const SizedBox(height: 3),
                        Text(
                          item.label,
                          style: TextStyle(
                            fontSize: 10.5,
                            fontWeight: active ? FontWeight.w700 : FontWeight.w500,
                            color: active ? HeritagePalette.opsText : HeritagePalette.opsMuted,
                          ),
                        ),
                      ],
                    ),
                  ),
                );
              }),
            ),
          ),
        ),
      ),
    );
  }
}
