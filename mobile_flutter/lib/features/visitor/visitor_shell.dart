import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/ui_feedback.dart';
import '../../services/app_state.dart';
import '../auth/language_selector_screen.dart';
import 'home_and_discovery.dart';
import 'crowd_map_and_plan.dart';
import 'qr_scanner_screen.dart';
import 'safety_artisans_profile.dart';
import 'geo_camera_place_screen.dart';

class VisitorShell extends StatefulWidget {
  const VisitorShell({super.key});

  @override
  State<VisitorShell> createState() => _VisitorShellState();
}

class _VisitorShellState extends State<VisitorShell> {
  int _tab = 0;
  bool _guidePromptedThisSession = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final app = context.read<AppState>();
      if (!app.hasSeenHomeGuide && !_guidePromptedThisSession) {
        _guidePromptedThisSession = true;
        _showFirstTimeGuideDialog(context, app);
      }
    });
  }

  void _openQrScanner() {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => QrScannerScreen(
          onOpenOnMap: () {
            if (mounted) setState(() => _tab = 1);
          },
        ),
      ),
    );
  }

  void _showFirstTimeGuideDialog(BuildContext context, AppState app) {
    showDialog<void>(
      context: context,
      barrierDismissible: true,
      builder: (ctx) => AlertDialog(
        backgroundColor: Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: Row(
          children: [
            const CircleAvatar(
              radius: 16,
              backgroundColor: HeritagePalette.ytPurpleDeep,
              child: Icon(Icons.explore_outlined, size: 18, color: Colors.white),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                app.tr('guide_title'),
                style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: HeritagePalette.ytText),
              ),
            ),
          ],
        ),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                app.tr('guide_subtitle'),
                style: const TextStyle(fontSize: 12.5, color: HeritagePalette.stoneGrey),
              ),
              const SizedBox(height: 12),
              _GuideStepRow(
                icon: Icons.home_rounded,
                color: HeritagePalette.ytPurpleDeep,
                title: app.tr('guide_step_1_t'),
                desc: app.tr('guide_step_1_d'),
                onTap: () {
                  Navigator.pop(ctx);
                  app.markHomeGuideSeen();
                  setState(() => _tab = 0);
                },
              ),
              _GuideStepRow(
                icon: Icons.map_outlined,
                color: HeritagePalette.gmapBlue,
                title: app.tr('guide_step_2_t'),
                desc: app.tr('guide_step_2_d'),
                onTap: () {
                  Navigator.pop(ctx);
                  app.markHomeGuideSeen();
                  setState(() => _tab = 1);
                },
              ),
              _GuideStepRow(
                icon: Icons.qr_code_scanner_rounded,
                color: HeritagePalette.antiqueGold,
                title: app.tr('guide_step_3_t'),
                desc: app.tr('guide_step_3_d'),
                onTap: () {
                  Navigator.pop(ctx);
                  app.markHomeGuideSeen();
                  _openQrScanner();
                },
              ),
              _GuideStepRow(
                icon: Icons.sos_rounded,
                color: HeritagePalette.crimson,
                title: app.tr('guide_step_4_t'),
                desc: app.tr('guide_step_4_d'),
                onTap: () {
                  Navigator.pop(ctx);
                  app.markHomeGuideSeen();
                  setState(() => _tab = 3);
                },
              ),
            ],
          ),
        ),
        actions: [
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: HeritagePalette.ytPurpleDeep),
            onPressed: () {
              app.markHomeGuideSeen();
              Navigator.pop(ctx);
            },
            child: Text(app.tr('guide_got_it')),
          ),
        ],
      ),
    );
  }

  void _showNotificationsSheet(BuildContext context, AppState app) {
    final items = app.visitorNotifications;
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: HeritagePalette.ytSurface,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(18, 16, 18, 20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(8),
                    decoration: BoxDecoration(
                      color: HeritagePalette.ytPurpleDeep.withValues(alpha: 0.14),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: const Icon(Icons.notifications_active_outlined, color: HeritagePalette.ytPurpleDeep, size: 20),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      app.tr('notifications_title'),
                      style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: HeritagePalette.ytText),
                    ),
                  ),
                  IconButton(
                    icon: const Icon(Icons.close, color: HeritagePalette.ytMuted),
                    onPressed: () => Navigator.pop(ctx),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              ConstrainedBox(
                constraints: BoxConstraints(maxHeight: MediaQuery.of(ctx).size.height * 0.55),
                child: items.isEmpty
                    ? const Padding(
                        padding: EdgeInsets.all(20),
                        child: Center(
                          child: Text(
                            'No new alerts right now.',
                            style: TextStyle(color: HeritagePalette.ytMuted, fontSize: 13),
                          ),
                        ),
                      )
                    : ListView.separated(
                        shrinkWrap: true,
                        itemCount: items.length,
                        separatorBuilder: (_, __) => const SizedBox(height: 8),
                        itemBuilder: (_, i) {
                          final n = items[i];
                          final kind = n['kind']?.toString() ?? 'event';
                          final IconData icon;
                          final Color accent;
                          switch (kind) {
                            case 'sos':
                              icon = Icons.emergency_share;
                              accent = HeritagePalette.crimson;
                            case 'warning':
                            case 'crowd':
                              icon = Icons.groups_2_outlined;
                              accent = HeritagePalette.amberWarn;
                            case 'ticket':
                              icon = Icons.confirmation_number_outlined;
                              accent = HeritagePalette.forestGreen;
                            default:
                              icon = Icons.celebration_outlined;
                              accent = HeritagePalette.ytPurple;
                          }
                          return Container(
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: HeritagePalette.ytSurfaceAlt,
                              borderRadius: BorderRadius.circular(14),
                              border: Border.all(color: HeritagePalette.ytBorder),
                            ),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                CircleAvatar(
                                  radius: 17,
                                  backgroundColor: accent.withValues(alpha: 0.16),
                                  child: Icon(icon, size: 17, color: accent),
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(n['title']?.toString() ?? '', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: HeritagePalette.ytText)),
                                      const SizedBox(height: 3),
                                      Text(n['body']?.toString() ?? '', style: const TextStyle(fontSize: 11.5, color: HeritagePalette.ytMuted, height: 1.35)),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                          );
                        },
                      ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    final notiCount = app.visitorNotifications.length;

    // Show any session/network error ONCE without looping popups!
    if (app.errorMessage != null) {
      final err = app.errorMessage!;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) {
          UiFeedback.showSnack(context, err, key: 'app_error');
          app.clearError();
        }
      });
    }

    final screens = [
      VisitorHomeDashboard(onNavigateTab: (idx) => setState(() => _tab = idx), onOpenQr: _openQrScanner),
      const LiveCrowdMapScreen(),
      SmartVisitPlanScreen(onOpenSos: () => setState(() => _tab = 3)),
      const SafetyAndArtisansScreen(),
      const VisitorProfileScreen(),
    ];

    final navItems = [
      (tabIndex: 0, icon: Icons.home_outlined, activeIcon: Icons.home_rounded, label: app.tr('nav_home')),
      (tabIndex: 1, icon: Icons.map_outlined, activeIcon: Icons.map_rounded, label: app.tr('nav_explore')),
      (tabIndex: -1, icon: Icons.qr_code_scanner, activeIcon: Icons.qr_code_scanner, label: app.tr('nav_qr')),
      (tabIndex: 2, icon: Icons.confirmation_num_outlined, activeIcon: Icons.confirmation_num_rounded, label: app.tr('nav_plan')),
      (tabIndex: 3, icon: Icons.sos_outlined, activeIcon: Icons.sos_rounded, label: app.tr('nav_safety')),
      (tabIndex: 4, icon: Icons.menu_outlined, activeIcon: Icons.menu_rounded, label: app.tr('nav_profile')),
    ];

    return Theme(
      data: AppTheme.visitorTheme(),
      child: Scaffold(
        backgroundColor: HeritagePalette.ivoryBg,
        appBar: AppBar(
          backgroundColor: Colors.white,
          foregroundColor: HeritagePalette.ytText,
          elevation: 0,
          titleSpacing: 10,
          bottom: PreferredSize(
            preferredSize: const Size.fromHeight(1),
            child: Container(height: 1, color: HeritagePalette.stoneBorder),
          ),
          title: Row(
            children: [
              Container(
                padding: const EdgeInsets.all(5),
                decoration: BoxDecoration(
                  color: HeritagePalette.royalNavy,
                  borderRadius: BorderRadius.circular(9),
                ),
                child: const Icon(Icons.temple_hindu_rounded, color: Colors.white, size: 15),
              ),
              const SizedBox(width: 7),
              Expanded(
                child: Text(
                  app.tr('app_title'),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w800,
                    color: HeritagePalette.royalNavy,
                  ),
                ),
              ),
            ],
          ),
          actions: [
            IconButton(
              visualDensity: VisualDensity.compact,
              constraints: const BoxConstraints(minWidth: 32, minHeight: 34),
              padding: const EdgeInsets.symmetric(horizontal: 4),
              icon: const Icon(Icons.help_outline_rounded, color: HeritagePalette.ytPurpleDeep, size: 20),
              tooltip: app.tr('help_guide_btn'),
              onPressed: () => _showFirstTimeGuideDialog(context, app),
            ),
            TextButton.icon(
              style: TextButton.styleFrom(
                backgroundColor: HeritagePalette.antiqueGoldLight,
                padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                minimumSize: const Size(0, 30),
                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(16),
                  side: const BorderSide(color: HeritagePalette.stoneBorder),
                ),
              ),
              onPressed: () => Navigator.of(context).push(
                MaterialPageRoute(builder: (_) => const LanguageSelectorScreen(showBack: true)),
              ),
              icon: const Icon(Icons.translate, size: 13, color: HeritagePalette.royalNavy),
              label: Text(
                app.language.toUpperCase(),
                style: const TextStyle(color: HeritagePalette.royalNavy, fontSize: 10.5, fontWeight: FontWeight.w700),
              ),
            ),
            IconButton(
              visualDensity: VisualDensity.compact,
              constraints: const BoxConstraints(minWidth: 32, minHeight: 34),
              padding: const EdgeInsets.symmetric(horizontal: 4),
              icon: const Icon(Icons.camera_alt_outlined, color: HeritagePalette.royalNavy, size: 20),
              tooltip: 'Camera Finder',
              onPressed: () => Navigator.of(context).push(
                MaterialPageRoute(builder: (_) => const GeoCameraPlaceScreen(autoLaunchCamera: true)),
              ),
            ),
            IconButton(
              visualDensity: VisualDensity.compact,
              constraints: const BoxConstraints(minWidth: 32, minHeight: 34),
              padding: const EdgeInsets.symmetric(horizontal: 4),
              icon: Stack(
                clipBehavior: Clip.none,
                children: [
                  const Icon(Icons.notifications_outlined, color: HeritagePalette.royalNavy, size: 20),
                  if (notiCount > 0)
                    Positioned(
                      right: -4,
                      top: -3,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 1),
                        decoration: BoxDecoration(
                          color: HeritagePalette.crimson,
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Text(
                          notiCount > 9 ? '9+' : '$notiCount',
                          style: const TextStyle(fontSize: 9, fontWeight: FontWeight.w800, color: Colors.white),
                        ),
                      ),
                    ),
                ],
              ),
              onPressed: () => _showNotificationsSheet(context, app),
              tooltip: app.tr('notifications_title'),
            ),
            const SizedBox(width: 2),
          ],
        ),
        body: Column(
          children: [
            if (!app.backendOnline)
              Container(
                width: double.infinity,
                color: HeritagePalette.pastelMint,
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                child: Row(
                  children: [
                    const Icon(Icons.wifi_off_rounded, size: 14, color: HeritagePalette.forestGreen),
                    const SizedBox(width: 6),
                    Expanded(
                      child: Text(
                        app.tr('offline_banner'),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: HeritagePalette.forestGreen),
                      ),
                    ),
                    if (app.totalPendingSyncCount > 0)
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                        decoration: BoxDecoration(
                          color: HeritagePalette.royalNavy,
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Text(
                          '${app.totalPendingSyncCount} saved',
                          style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: Colors.white),
                        ),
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
        floatingActionButton: FloatingActionButton(
          backgroundColor: HeritagePalette.royalNavy,
          foregroundColor: Colors.white,
          elevation: 4,
          shape: const CircleBorder(side: BorderSide(color: HeritagePalette.antiqueGold, width: 2.2)),
          onPressed: _openQrScanner,
          tooltip: app.tr('qr_scanner_title'),
          child: const Icon(Icons.qr_code_scanner_rounded, size: 24),
        ),
        floatingActionButtonLocation: FloatingActionButtonLocation.centerDocked,
        bottomNavigationBar: SafeArea(
          child: Container(
            height: 68,
            decoration: const BoxDecoration(
              color: Colors.white,
              border: Border(top: BorderSide(color: HeritagePalette.stoneBorder)),
            ),
            child: Row(
              children: navItems.map((item) {
                if (item.tabIndex == -1) {
                  return Expanded(
                    child: Padding(
                      padding: const EdgeInsets.only(top: 28),
                      child: Text(
                        item.label,
                        textAlign: TextAlign.center,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: HeritagePalette.royalNavy),
                      ),
                    ),
                  );
                }
                final selected = _tab == item.tabIndex;
                final isSos = item.tabIndex == 3;
                final activeCol = isSos ? HeritagePalette.crimson : HeritagePalette.royalNavy;
                return Expanded(
                  child: InkWell(
                    onTap: () => setState(() => _tab = item.tabIndex),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(
                          selected ? item.activeIcon : item.icon,
                          size: 22,
                          color: selected ? activeCol : (isSos ? HeritagePalette.crimson.withValues(alpha: 0.7) : HeritagePalette.stoneGrey),
                        ),
                        const SizedBox(height: 3),
                        Text(
                          item.label,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 10.5,
                            fontWeight: selected ? FontWeight.w800 : FontWeight.w500,
                            color: selected ? activeCol : HeritagePalette.stoneGrey,
                          ),
                        ),
                      ],
                    ),
                  ),
                );
              }).toList(),
            ),
          ),
        ),
      ),
    );
  }
}

class _GuideStepRow extends StatelessWidget {
  final IconData icon;
  final Color color;
  final String title;
  final String desc;
  final VoidCallback onTap;

  const _GuideStepRow({
    required this.icon,
    required this.color,
    required this.title,
    required this.desc,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 6, horizontal: 4),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            CircleAvatar(
              radius: 16,
              backgroundColor: color.withValues(alpha: 0.14),
              child: Icon(icon, size: 17, color: color),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800, color: color)),
                  const SizedBox(height: 2),
                  Text(desc, style: const TextStyle(fontSize: 12, color: HeritagePalette.ytMuted, height: 1.35)),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
