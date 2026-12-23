import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/theme/app_theme.dart';
import '../../models/models.dart';
import '../../services/app_state.dart';
import '../../widgets/heritage_art.dart';
import '../../widgets/heritage_3d_viewer.dart';
import 'heritage_detail_screen.dart';

class VisitorHomeDashboard extends StatefulWidget {
  final ValueChanged<int>? onNavigateTab;
  final VoidCallback? onOpenQr;

  const VisitorHomeDashboard({super.key, this.onNavigateTab, this.onOpenQr});

  @override
  State<VisitorHomeDashboard> createState() => _VisitorHomeDashboardState();
}

class _VisitorHomeDashboardState extends State<VisitorHomeDashboard> {
  int _selectedDay = DateTime.now().day.clamp(19, 28);
  int _carouselPage = 0;

  void _openSideChatbot(BuildContext context) {
    showGeneralDialog<void>(
      context: context,
      barrierDismissible: true,
      barrierLabel: 'AI Chatbot',
      barrierColor: Colors.black.withValues(alpha: 0.62),
      transitionDuration: const Duration(milliseconds: 240),
      pageBuilder: (ctx, _, __) => Align(
        alignment: Alignment.centerRight,
        child: Material(
          color: Colors.transparent,
          child: SizedBox(
            width: MediaQuery.of(ctx).size.width > 420 ? 370 : MediaQuery.of(ctx).size.width * 0.88,
            height: double.infinity,
            child: const _SideChatbotDrawer(),
          ),
        ),
      ),
      transitionBuilder: (_, anim, __, child) {
        final offset = Tween<Offset>(begin: const Offset(1, 0), end: Offset.zero).animate(
          CurvedAnimation(parent: anim, curve: Curves.easeOutCubic),
        );
        return SlideTransition(position: offset, child: child);
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    final langTa = app.language == 'ta';
    final rawFirst = app.currentUser?.name.trim().split(' ').first ?? '';
    final firstName = (rawFirst.isEmpty ||
            rawFirst.toLowerCase() == 'visitor' ||
            rawFirst.toLowerCase() == 'offline' ||
            rawFirst.toLowerCase() == 'demo')
        ? 'Friend'
        : rawFirst;

    // 1. Visited places: combine scanned/cached QR plaques, passport stamps & checked-in passes
    final visitedItems = <({String title, String subtitle, String badge, String? imageUrl, String fallbackKey, HeritageQrRecordModel? qrRecord, MonumentModel? monument})>[];
    for (final rec in app.cachedQrRecords) {
      final tr = rec.translationFor(app.language);
      visitedItems.add((
        title: tr?.title ?? rec.qrCode,
        subtitle: '${rec.city} · ${rec.region}',
        badge: 'QR VISITED',
        imageUrl: rec.imageUrls.isNotEmpty ? rec.imageUrls.first : null,
        fallbackKey: 'brihadisvara',
        qrRecord: rec,
        monument: null,
      ));
    }
    for (final stamp in app.passportStamps) {
      final title = stamp['badgeTitle']?.toString() ?? stamp['monumentName']?.toString() ?? 'Verified Monument Stamp';
      if (visitedItems.any((v) => v.title.toLowerCase() == title.toLowerCase())) continue;
      final mon = app.monuments.isNotEmpty ? app.monuments.first : null;
      visitedItems.add((
        title: title,
        subtitle: stamp['stampedAt']?.toString().split('T').first ?? 'Passport Stamp',
        badge: 'PASSPORT ✓',
        imageUrl: null,
        fallbackKey: mon?.imageKey ?? 'brihadisvara',
        qrRecord: null,
        monument: mon,
      ));
    }
    if (visitedItems.isEmpty && app.heritageQrRecords.isNotEmpty) {
      for (final rec in app.heritageQrRecords.take(2)) {
        final tr = rec.translationFor(app.language);
        visitedItems.add((
          title: tr?.title ?? rec.qrCode,
          subtitle: '${rec.city} · Ready to Stamp',
          badge: 'PASSPORT PICK',
          imageUrl: rec.imageUrls.isNotEmpty ? rec.imageUrls.first : null,
          fallbackKey: 'brihadisvara',
          qrRecord: rec,
          monument: null,
        ));
      }
    }

    // 2. Tourist Place Images gallery items
    final galleryRecords = app.heritageQrRecords.take(6).toList();

    // 3. Smart Suggestion Cards
    final quietZones = [...app.zones]..sort((a, b) => a.stressScore.compareTo(b.stressScore));
    final quietZoneName = quietZones.isNotEmpty ? quietZones.first.name : 'Stepwell Pavilion';
    final quietPct = quietZones.isNotEmpty ? quietZones.first.stressScore : 22;

    // 4. Calendar days & events
    const days = [20, 21, 22, 23, 24, 25, 26];
    const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    final calendarNotes = _eventsForDay(_selectedDay, app);

    return Stack(
      children: [
        RefreshIndicator(
          color: HeritagePalette.ytPurple,
          backgroundColor: HeritagePalette.ytSurface,
          onRefresh: app.refreshLiveAll,
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 102),
            children: [
              // Clean Friendly Greeting Header
              Row(
                children: [
                  Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(
                        colors: [HeritagePalette.ytPurple, HeritagePalette.ytPurpleDeep],
                      ),
                      borderRadius: BorderRadius.circular(22),
                    ),
                    alignment: Alignment.center,
                    child: Text(
                      firstName.isNotEmpty ? firstName[0].toUpperCase() : 'H',
                      style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          langTa ? 'வணக்கம், $firstName!' : 'Hi, $firstName!',
                          style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: HeritagePalette.ytText),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          '${app.phoneLocationLabel} · Ready to explore',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 12, color: HeritagePalette.ytMuted),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 20),

              // 1. VISITED PLACES
              _SectionTitleRow(
                icon: Icons.verified_rounded,
                title: app.tr('visited_places'),
                trailing: '${visitedItems.length} saved',
              ),
              const SizedBox(height: 10),
              SizedBox(
                height: 184,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  itemCount: visitedItems.length,
                  separatorBuilder: (_, __) => const SizedBox(width: 12),
                  itemBuilder: (_, idx) {
                    final item = visitedItems[idx];
                    return InkWell(
                      borderRadius: BorderRadius.circular(16),
                      onTap: () {
                        if (item.qrRecord != null) {
                          Navigator.of(context).push(
                            MaterialPageRoute(
                              builder: (_) => HeritageDetailScreen(
                                record: item.qrRecord!,
                                onOpenOnMap: () => widget.onNavigateTab?.call(1),
                              ),
                            ),
                          );
                        } else if (item.monument != null) {
                          Navigator.of(context).push(
                            MaterialPageRoute(builder: (_) => MonumentDetailScreen(monument: item.monument!)),
                          );
                        }
                      },
                      child: Container(
                        width: 215,
                        clipBehavior: Clip.antiAlias,
                        decoration: BoxDecoration(
                          color: HeritagePalette.ytSurface,
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(color: HeritagePalette.ytBorder),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Stack(
                              children: [
                                SizedBox(
                                  height: 98,
                                  width: double.infinity,
                                  child: MonumentAssetImage(
                                    imageKey: item.fallbackKey,
                                    recordId: item.qrRecord?.id ?? item.monument?.id,
                                    title: item.title,
                                    height: 98,
                                  ),
                                ),
                                Positioned(
                                  top: 8,
                                  left: 8,
                                  child: Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                    decoration: BoxDecoration(
                                      color: HeritagePalette.royalNavy.withValues(alpha: 0.92),
                                      borderRadius: BorderRadius.circular(10),
                                    ),
                                    child: Text(
                                      item.badge,
                                      style: const TextStyle(color: Colors.white, fontSize: 9.5, fontWeight: FontWeight.w800),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                            Padding(
                              padding: const EdgeInsets.fromLTRB(10, 8, 10, 8),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    item.title,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, color: HeritagePalette.ytText),
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    item.subtitle,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(fontSize: 11, color: HeritagePalette.ytMuted),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                    );
                  },
                ),
              ),
              const SizedBox(height: 22),

              // 2. TOURIST PLACE IMAGES (YouTube Media Card Style)
              _SectionTitleRow(
                icon: Icons.photo_library_rounded,
                title: app.tr('tourist_images'),
                trailing: '${galleryRecords.length} photos',
              ),
              const SizedBox(height: 10),
              if (galleryRecords.isNotEmpty) ...[
                SizedBox(
                  height: 204,
                  child: PageView.builder(
                    itemCount: galleryRecords.length,
                    onPageChanged: (p) => setState(() => _carouselPage = p),
                    itemBuilder: (_, idx) {
                      final rec = galleryRecords[idx];
                      final tr = rec.translationFor(app.language);
                      return InkWell(
                        borderRadius: BorderRadius.circular(18),
                        onTap: () => Navigator.of(context).push(
                          MaterialPageRoute(
                            builder: (_) => HeritageDetailScreen(
                              record: rec,
                              onOpenOnMap: () => widget.onNavigateTab?.call(1),
                            ),
                          ),
                        ),
                        child: Container(
                          clipBehavior: Clip.antiAlias,
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(18),
                            border: Border.all(color: HeritagePalette.stoneBorder),
                          ),
                          child: Stack(
                            fit: StackFit.expand,
                            children: [
                              MonumentAssetImage(
                                imageKey: rec.category,
                                recordId: rec.id,
                                title: tr?.title ?? rec.qrCode,
                                height: 204,
                              ),
                              Container(
                                decoration: BoxDecoration(
                                  gradient: LinearGradient(
                                    begin: Alignment.topCenter,
                                    end: Alignment.bottomCenter,
                                    colors: [Colors.transparent, Colors.black.withValues(alpha: 0.78)],
                                  ),
                                ),
                              ),
                              Positioned(
                                top: 10,
                                right: 10,
                                child: Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                                  decoration: BoxDecoration(
                                    color: Colors.black.withValues(alpha: 0.65),
                                    borderRadius: BorderRadius.circular(12),
                                    border: Border.all(color: Colors.white.withValues(alpha: 0.35)),
                                  ),
                                  child: Text(
                                    '${idx + 1} / ${galleryRecords.length}',
                                    style: const TextStyle(color: Colors.white, fontSize: 10.5, fontWeight: FontWeight.w700),
                                  ),
                                ),
                              ),
                              Positioned(
                                bottom: 12,
                                left: 14,
                                right: 14,
                                child: Row(
                                  children: [
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            tr?.title ?? rec.qrCode,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w800),
                                          ),
                                          const SizedBox(height: 2),
                                          Text(
                                            '${rec.city}, ${rec.region} · ${rec.era}',
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: const TextStyle(color: Colors.white70, fontSize: 11.5),
                                          ),
                                        ],
                                      ),
                                    ),
                                    const SizedBox(width: 8),
                                    const CircleAvatar(
                                      radius: 17,
                                      backgroundColor: HeritagePalette.royalNavy,
                                      child: Icon(Icons.play_arrow_rounded, color: Colors.white, size: 22),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                ),
                const SizedBox(height: 8),
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: List.generate(
                    galleryRecords.length,
                    (i) => AnimatedContainer(
                      duration: const Duration(milliseconds: 200),
                      margin: const EdgeInsets.symmetric(horizontal: 3),
                      width: _carouselPage == i ? 18 : 6,
                      height: 6,
                      decoration: BoxDecoration(
                        color: _carouselPage == i ? HeritagePalette.ytPurple : HeritagePalette.ytBorder,
                        borderRadius: BorderRadius.circular(4),
                      ),
                    ),
                  ),
                ),
              ],
              const SizedBox(height: 20),

              // 3. SUGGESTION CARDS
              _SectionTitleRow(
                icon: Icons.auto_awesome_rounded,
                title: app.tr('suggestions_title'),
                trailing: 'Tap to open',
              ),
              const SizedBox(height: 10),
              GridView.count(
                crossAxisCount: 2,
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                crossAxisSpacing: 10,
                mainAxisSpacing: 10,
                childAspectRatio: 1.22,
                children: [
                  _SuggestionCard(
                    icon: Icons.spa_rounded,
                    accent: HeritagePalette.gmapGreen,
                    title: app.tr('best_spot_now'),
                    subtitle: '$quietZoneName ($quietPct% busy)',
                    onTap: () => widget.onNavigateTab?.call(1),
                  ),
                  _SuggestionCard(
                    icon: Icons.headphones_rounded,
                    accent: HeritagePalette.ytPurple,
                    title: app.tr('origin_history'),
                    subtitle: app.monuments.isNotEmpty ? app.monuments.first.name : 'Big Temple',
                    onTap: () {
                      if (app.monuments.isNotEmpty) {
                        Navigator.of(context).push(
                          MaterialPageRoute(builder: (_) => MonumentDetailScreen(monument: app.monuments.first)),
                        );
                      }
                    },
                  ),
                  _SuggestionCard(
                    icon: Icons.confirmation_num_rounded,
                    accent: HeritagePalette.amberWarn,
                    title: app.tr('plan_title'),
                    subtitle: 'QR Pass & Photo Helper',
                    onTap: () => widget.onNavigateTab?.call(2),
                  ),
                  _SuggestionCard(
                    icon: Icons.map_rounded,
                    accent: HeritagePalette.gmapBlue,
                    title: app.tr('nearby_discoveries'),
                    subtitle: app.nearbyPlaces.isNotEmpty ? '${app.nearbyPlaces.length} places ready' : 'Temples, stays & shops',
                    onTap: () => widget.onNavigateTab?.call(1),
                  ),
                ],
              ),
              const SizedBox(height: 22),

              // 4. HERITAGE & VISIT CALENDAR
              _SectionTitleRow(
                icon: Icons.calendar_month_rounded,
                title: app.tr('calendar_title'),
                trailing: 'Dec 2026',
              ),
              const SizedBox(height: 10),
              Card(
                color: HeritagePalette.ytSurface,
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: List.generate(days.length, (i) {
                          final d = days[i];
                          final active = d == _selectedDay;
                          final hasEvent = d == 22 || d == 25 || d == 26 || app.tickets.any((t) => t.visitDate.endsWith('-$d'));
                          return Expanded(
                            child: GestureDetector(
                              onTap: () => setState(() => _selectedDay = d),
                              child: Column(
                                children: [
                                  Text(
                                    weekdays[i],
                                    style: TextStyle(fontSize: 10.5, color: active ? HeritagePalette.ytLavender : HeritagePalette.ytMuted),
                                  ),
                                  const SizedBox(height: 5),
                                  Container(
                                    width: 36,
                                    height: 36,
                                    alignment: Alignment.center,
                                    decoration: BoxDecoration(
                                      color: active ? HeritagePalette.ytPurple : HeritagePalette.ytSurfaceAlt,
                                      shape: BoxShape.circle,
                                      border: Border.all(
                                        color: active ? HeritagePalette.ytLavender : HeritagePalette.ytBorder,
                                      ),
                                    ),
                                    child: Text(
                                      '$d',
                                      style: TextStyle(
                                        fontSize: 13,
                                        fontWeight: FontWeight.w800,
                                        color: active ? Colors.white : HeritagePalette.ytText,
                                      ),
                                    ),
                                  ),
                                  const SizedBox(height: 4),
                                  Container(
                                    width: 5,
                                    height: 5,
                                    decoration: BoxDecoration(
                                      shape: BoxShape.circle,
                                      color: hasEvent ? HeritagePalette.ytPurpleGlow : Colors.transparent,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          );
                        }),
                      ),
                      const Divider(height: 20, color: HeritagePalette.ytBorder),
                      ...calendarNotes.map((ev) => Padding(
                            padding: const EdgeInsets.only(bottom: 8),
                            child: Row(
                              children: [
                                Container(
                                  width: 4,
                                  height: 32,
                                  decoration: BoxDecoration(
                                    color: HeritagePalette.ytPurple,
                                    borderRadius: BorderRadius.circular(4),
                                  ),
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        ev.title,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: HeritagePalette.ytText),
                                      ),
                                      Text(
                                        ev.subtitle,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(fontSize: 11, color: HeritagePalette.ytMuted),
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                          )),
                      const SizedBox(height: 4),
                      Align(
                        alignment: Alignment.centerRight,
                        child: TextButton.icon(
                          onPressed: () => widget.onNavigateTab?.call(2),
                          icon: const Icon(Icons.event_available_rounded, size: 16, color: HeritagePalette.ytLavender),
                          label: const Text('Manage Visits in Plan', style: TextStyle(color: HeritagePalette.ytLavender, fontSize: 12.5)),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),

        // 5. SIDE AI CHATBOT (Edge-Docked Right Handle — Clear of Center QR FAB)
        Positioned(
          right: 0,
          bottom: 104,
          child: Material(
            color: Colors.transparent,
            child: InkWell(
              onTap: () => _openSideChatbot(context),
              borderRadius: const BorderRadius.horizontal(left: Radius.circular(24)),
              child: Container(
                padding: const EdgeInsets.fromLTRB(13, 12, 11, 12),
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [HeritagePalette.ytPurple, HeritagePalette.ytPurpleDeep],
                  ),
                  borderRadius: const BorderRadius.horizontal(left: Radius.circular(24)),
                  border: Border.all(color: HeritagePalette.ytLavender.withValues(alpha: 0.65), width: 1.2),
                  boxShadow: [
                    BoxShadow(
                      color: HeritagePalette.ytPurple.withValues(alpha: 0.45),
                      blurRadius: 14,
                      offset: const Offset(-2, 4),
                    ),
                  ],
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.smart_toy_rounded, color: Colors.white, size: 22),
                    const SizedBox(height: 4),
                    Text(
                      app.tr('ai_chatbot'),
                      style: const TextStyle(color: Colors.white, fontSize: 10.5, fontWeight: FontWeight.w800),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }

  List<({String title, String subtitle})> _eventsForDay(int day, AppState app) {
    final list = <({String title, String subtitle})>[];
    for (final t in app.tickets) {
      if (t.visitDate.endsWith('-$day') || day == DateTime.now().day) {
        list.add((title: 'Booked: ${t.monumentName}', subtitle: '${t.timeSlot} · ${t.visitorCount} visitors'));
      }
    }
    for (final a in app.activities.take(2)) {
      list.add((title: 'Planned: ${a.title}', subtitle: '${a.durationMin} mins · ${a.preferredPeriod.replaceAll('_', ' ')}'));
    }
    if (day == 26 || day == 27 || day == 28) {
      list.add((title: 'Tamil Heritage Festival', subtitle: 'Evening cultural lamps & dance · Brihadisvara Courtyard'));
    } else if (day == 25) {
      list.add((title: 'Christmas & Holiday Morning Walk', subtitle: 'Best quiet window: 06:30 – 08:30 AM'));
    } else if (list.isEmpty) {
      list.add((title: 'Cool Heritage Window (Dec $day)', subtitle: 'Recommended entry: 06:30–08:30 AM or 04:30–06:00 PM'));
    }
    return list;
  }
}

class _SectionTitleRow extends StatelessWidget {
  final IconData icon;
  final String title;
  final String trailing;

  const _SectionTitleRow({required this.icon, required this.title, required this.trailing});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Icon(icon, size: 19, color: HeritagePalette.ytPurple),
        const SizedBox(width: 7),
        Expanded(
          child: Text(
            title,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontSize: 16.5, fontWeight: FontWeight.w800, color: HeritagePalette.ytText),
          ),
        ),
        Text(trailing, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: HeritagePalette.ytMuted)),
      ],
    );
  }
}

class _SuggestionCard extends StatelessWidget {
  final IconData icon;
  final Color accent;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  const _SuggestionCard({
    required this.icon,
    required this.accent,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Container(
        padding: const EdgeInsets.all(13),
        decoration: BoxDecoration(
          color: HeritagePalette.ytSurface,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: HeritagePalette.ytBorder),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                CircleAvatar(
                  radius: 17,
                  backgroundColor: accent.withValues(alpha: 0.18),
                  child: Icon(icon, size: 18, color: accent),
                ),
                const Icon(Icons.arrow_forward_ios_rounded, size: 13, color: HeritagePalette.ytMuted),
              ],
            ),
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800, color: HeritagePalette.ytText),
                ),
                const SizedBox(height: 2),
                Text(
                  subtitle,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 11.5, color: HeritagePalette.ytMuted, height: 1.25),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _SideChatbotDrawer extends StatefulWidget {
  const _SideChatbotDrawer();

  @override
  State<_SideChatbotDrawer> createState() => _SideChatbotDrawerState();
}

class _SideChatbotDrawerState extends State<_SideChatbotDrawer> {
  final TextEditingController _ctrl = TextEditingController();
  final List<({bool fromUser, String text})> _msgs = [
    (
      fromUser: false,
      text: 'Hi! Ask me about quiet zones, temple stories, tickets, or wheelchair-friendly paths!'
    ),
  ];
  bool _sending = false;

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  Future<void> _send([String? preset]) async {
    final text = (preset ?? _ctrl.text).trim();
    if (text.isEmpty || _sending) return;
    final app = context.read<AppState>();
    setState(() {
      _msgs.add((fromUser: true, text: text));
      if (preset == null) _ctrl.clear();
      _sending = true;
    });
    try {
      final reply = await app.askChatbotOfflineAware(text);
      if (mounted) {
        setState(() => _msgs.add((fromUser: false, text: reply)));
      }
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final quickPrompts = const [
      'Tell me about Meenakshi Temple',
      'Who built Hampi Chariot?',
      'Why are Chola temples cool?',
      'Entry ticket fee?',
    ];

    return Container(
      decoration: const BoxDecoration(
        color: HeritagePalette.ivoryBg,
        borderRadius: BorderRadius.horizontal(left: Radius.circular(24)),
        border: Border(left: BorderSide(color: HeritagePalette.stoneBorder, width: 1.5)),
      ),
      child: SafeArea(
        child: Padding(
          padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
          child: Column(
            children: [
              Container(
                padding: const EdgeInsets.fromLTRB(16, 12, 10, 12),
                decoration: const BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.only(topLeft: Radius.circular(24)),
                  border: Border(bottom: BorderSide(color: HeritagePalette.stoneBorder)),
                ),
                child: Row(
                  children: [
                    const CircleAvatar(
                      radius: 16,
                      backgroundColor: HeritagePalette.royalNavy,
                      child: Icon(Icons.smart_toy_rounded, color: Colors.white, size: 18),
                    ),
                    const SizedBox(width: 10),
                    const Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('Heritage AI Chat', style: TextStyle(fontSize: 15.5, fontWeight: FontWeight.w800, color: HeritagePalette.royalNavy)),
                          Text('Answers strictly to your question', style: TextStyle(fontSize: 11, color: HeritagePalette.ytMuted)),
                        ],
                      ),
                    ),
                    IconButton(
                      icon: const Icon(Icons.close_rounded, color: HeritagePalette.ytMuted),
                      onPressed: () => Navigator.of(context).pop(),
                    ),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 10, 12, 6),
                child: Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: quickPrompts
                      .map((p) => ActionChip(
                            label: Text(p, style: const TextStyle(fontSize: 11, color: HeritagePalette.royalNavy, fontWeight: FontWeight.w600)),
                            backgroundColor: HeritagePalette.antiqueGoldLight,
                            side: const BorderSide(color: HeritagePalette.stoneBorder),
                            onPressed: () => _send(p),
                          ))
                      .toList(),
                ),
              ),
              Expanded(
                child: ListView.builder(
                  padding: const EdgeInsets.all(12),
                  itemCount: _msgs.length,
                  itemBuilder: (_, i) {
                    final m = _msgs[i];
                    return Align(
                      alignment: m.fromUser ? Alignment.centerRight : Alignment.centerLeft,
                      child: Container(
                        margin: const EdgeInsets.only(bottom: 8),
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                        constraints: const BoxConstraints(maxWidth: 280),
                        decoration: BoxDecoration(
                          color: m.fromUser ? HeritagePalette.royalNavy : Colors.white,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(
                            color: m.fromUser ? HeritagePalette.royalNavy : HeritagePalette.stoneBorder,
                          ),
                        ),
                        child: Text(
                          m.text,
                          style: TextStyle(
                            fontSize: 13,
                            height: 1.4,
                            color: m.fromUser ? Colors.white : HeritagePalette.ytText,
                          ),
                        ),
                      ),
                    );
                  },
                ),
              ),
              if (_sending)
                const Padding(
                  padding: EdgeInsets.symmetric(horizontal: 16, vertical: 4),
                  child: LinearProgressIndicator(color: HeritagePalette.royalNavy),
                ),
              Container(
                padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
                decoration: const BoxDecoration(
                  color: Colors.white,
                  border: Border(top: BorderSide(color: HeritagePalette.stoneBorder)),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _ctrl,
                        style: const TextStyle(color: HeritagePalette.ytText, fontSize: 13.5),
                        onSubmitted: (_) => _send(),
                        decoration: const InputDecoration(
                          hintText: 'Ask any question...',
                          isDense: true,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    IconButton.filled(
                      style: IconButton.styleFrom(backgroundColor: HeritagePalette.royalNavy),
                      onPressed: _sending ? null : () => _send(),
                      icon: const Icon(Icons.send_rounded, color: Colors.white, size: 19),
                    ),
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

class MonumentDetailScreen extends StatefulWidget {
  final MonumentModel monument;
  const MonumentDetailScreen({super.key, required this.monument});

  @override
  State<MonumentDetailScreen> createState() => _MonumentDetailScreenState();
}

class _MonumentDetailScreenState extends State<MonumentDetailScreen> {
  Map<String, dynamic>? _story;
  Map<String, dynamic>? _intel;
  bool _loadingStory = false;
  bool _show3DModel = false;
  String? _selected3DZoneId = 'inner-sanctum';
  final _claimCtrl = TextEditingController(text: 'Guide claims secret gold chamber beneath pillar');
  Map<String, dynamic>? _factReply;

  @override
  void initState() {
    super.initState();
    _loadContextData();
  }

  Future<void> _loadContextData() async {
    final app = context.read<AppState>();
    setState(() => _loadingStory = true);
    try {
      final story = await app.api.request('POST', '/api/ai/story', body: {
        'monumentId': widget.monument.id,
        'language': app.language,
      });
      final intel = await app.api.request('GET', '/api/monuments/${widget.monument.id}/intelligence');
      if (mounted) {
        setState(() {
          _story = story;
          _intel = intel;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _story = {
            'documentedFacts': [widget.monument.historyEn, widget.monument.architectureEn],
            'interpretations': ['Architectural alignment supports passive thermal airflow.'],
          };
        });
      }
    } finally {
      if (mounted) setState(() => _loadingStory = false);
    }
  }

  Future<void> _checkFact() async {
    final app = context.read<AppState>();
    try {
      final res = await app.api.request('POST', '/api/fact-check', body: {'claim': _claimCtrl.text});
      setState(() => _factReply = res);
    } catch (_) {
      setState(() => _factReply = {'verdict': 'OFFLINE', 'officialFact': 'Connect to check new claims.'});
    }
  }

  @override
  void dispose() {
    _claimCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    final langTa = app.language == 'ta';
    final m = widget.monument;

    return Theme(
      data: AppTheme.visitorTheme(),
      child: Scaffold(
        backgroundColor: HeritagePalette.ivoryBg,
        appBar: AppBar(
          backgroundColor: Colors.white,
          foregroundColor: HeritagePalette.ytText,
          bottom: PreferredSize(
            preferredSize: const Size.fromHeight(1),
            child: Container(height: 1, color: HeritagePalette.stoneBorder),
          ),
          title: Text(langTa ? m.nameTa : m.name, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
          actions: [
            TextButton(
              onPressed: () async {
                await app.setLanguage(langTa ? 'en' : 'ta');
                _loadContextData();
              },
              child: Text(langTa ? 'EN' : 'தமிழ்', style: const TextStyle(fontWeight: FontWeight.w700, color: HeritagePalette.royalNavy)),
            ),
          ],
        ),
        body: ListView(
          padding: const EdgeInsets.all(18),
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(18),
              child: MonumentAssetImage(imageKey: m.imageKey, recordId: m.id, title: m.name, height: 210),
            ),
            const SizedBox(height: 14),
            // On-Demand Interactive 3D Heritage Architecture View
            Card(
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Expanded(
                          child: Row(
                            children: [
                              Icon(Icons.view_in_ar, color: HeritagePalette.royalNavy, size: 20),
                              SizedBox(width: 8),
                              Flexible(
                                child: Text(
                                  'Interactive 3D Temple Twin',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(fontWeight: FontWeight.w700, fontSize: 14, color: HeritagePalette.ytText),
                                ),
                              ),
                            ],
                          ),
                        ),
                        FilledButton(
                          style: FilledButton.styleFrom(
                            backgroundColor: _show3DModel ? HeritagePalette.ivoryMuted : HeritagePalette.royalNavy,
                            foregroundColor: _show3DModel ? HeritagePalette.royalNavy : Colors.white,
                            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                          ),
                          onPressed: () => setState(() => _show3DModel = !_show3DModel),
                          child: Text(_show3DModel ? 'Hide 3D' : 'Launch 3D', style: const TextStyle(fontSize: 12)),
                        ),
                      ],
                    ),
                    if (_show3DModel) ...[
                      const SizedBox(height: 10),
                      Interactive3DMonumentWidget(
                        zones: app.zones,
                        selectedZoneId: _selected3DZoneId,
                        onSelectZone: (id) => setState(() => _selected3DZoneId = id),
                        darkMode: false,
                        height: 270,
                      ),
                    ] else ...[
                      const SizedBox(height: 4),
                      const Text(
                        'Rotate 360°, toggle sunlight rays & tap zone beacons.',
                        style: TextStyle(fontSize: 12, color: HeritagePalette.ytMuted),
                      ),
                    ],
                  ],
                ),
              ),
            ),
            const SizedBox(height: 14),
            const Text('Stories & Guidance', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: HeritagePalette.ytText)),
            const SizedBox(height: 12),
            if (_loadingStory)
              const Center(child: CircularProgressIndicator())
            else if (_story != null) ...[
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(color: HeritagePalette.pastelSage, borderRadius: BorderRadius.circular(18), border: Border.all(color: HeritagePalette.ytBorder)),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('KEY FACTS', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: HeritagePalette.gmapGreen)),
                    const SizedBox(height: 6),
                    ...((_story!['documentedFacts'] as List?) ?? []).map((f) => Padding(
                          padding: const EdgeInsets.only(bottom: 4),
                          child: Text('• $f', style: const TextStyle(fontSize: 13, height: 1.4, color: HeritagePalette.ytText)),
                        )),
                  ],
                ),
              ),
              const SizedBox(height: 10),
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(color: HeritagePalette.pastelLilac, borderRadius: BorderRadius.circular(18), border: Border.all(color: HeritagePalette.ytBorder)),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('LOCAL MEANING', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: HeritagePalette.ytLavender)),
                    const SizedBox(height: 6),
                    ...((_story!['interpretations'] as List?) ?? []).map((i) => Text('• $i', style: const TextStyle(fontSize: 13, height: 1.4, color: HeritagePalette.ytText))),
                  ],
                ),
              ),
            ],
            if (_intel != null) ...[
              const SizedBox(height: 10),
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(color: HeritagePalette.pastelSky, borderRadius: BorderRadius.circular(18), border: Border.all(color: HeritagePalette.ytBorder)),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('CROWD FORECAST', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: HeritagePalette.gmapBlue)),
                    const SizedBox(height: 4),
                    Text(_intel!['disclaimer']?.toString() ?? '', style: const TextStyle(fontSize: 12, color: HeritagePalette.ytMuted)),
                    const SizedBox(height: 6),
                    ...((_intel!['forecasts'] as List?) ?? []).take(3).map((f) => Text(
                          '+${f['horizonMinutes']}m: ~${f['estimatedWaitMinutes']}m wait (${f['confidenceLabel']})',
                          style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: HeritagePalette.ytText),
                        )),
                  ],
                ),
              ),
            ],
            const SizedBox(height: 10),
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(color: HeritagePalette.pastelButter, borderRadius: BorderRadius.circular(18), border: Border.all(color: HeritagePalette.ytBorder)),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Text('CHECK A FACT', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: HeritagePalette.amberWarn)),
                  const SizedBox(height: 8),
                  TextField(controller: _claimCtrl, style: const TextStyle(color: HeritagePalette.ytText), decoration: const InputDecoration(hintText: 'Enter guide claim...')),
                  const SizedBox(height: 8),
                  FilledButton(
                    style: FilledButton.styleFrom(backgroundColor: HeritagePalette.ytPurpleDeep),
                    onPressed: _checkFact,
                    child: const Text('Verify Claim', style: TextStyle(color: Colors.white)),
                  ),
                  if (_factReply != null) ...[
                    const SizedBox(height: 8),
                    Text('${_factReply!['verdict']}: ${_factReply!['officialFact']}', style: const TextStyle(fontSize: 12.5, color: HeritagePalette.ytText)),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
