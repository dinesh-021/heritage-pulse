import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/theme/app_theme.dart';
import '../../services/app_state.dart';
import '../../widgets/heritage_art.dart';

class OnboardingScreen extends StatefulWidget {
  final VoidCallback onComplete;

  const OnboardingScreen({super.key, required this.onComplete});

  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends State<OnboardingScreen> {
  final PageController _controller = PageController();
  int _page = 0;

  static const _slides = [
    (
      key: 'brihadisvara',
      icon: Icons.wifi_off_rounded,
      tag: 'OFFLINE READY',
      titleKey: 'onb_1_title',
      bodyKey: 'onb_1_body',
    ),
    (
      key: 'shore_temple',
      icon: Icons.translate_rounded,
      tag: 'SIMPLE WORDS',
      titleKey: 'onb_2_title',
      bodyKey: 'onb_2_body',
    ),
    (
      key: 'hampi_chariot',
      icon: Icons.qr_code_scanner_rounded,
      tag: 'SCAN & REPORT',
      titleKey: 'onb_3_title',
      bodyKey: 'onb_3_body',
    ),
    (
      key: 'brihadisvara',
      icon: Icons.sos_rounded,
      tag: 'SAFE SOS',
      titleKey: 'onb_4_title',
      bodyKey: 'onb_4_body',
    ),
  ];

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();

    return Scaffold(
      backgroundColor: HeritagePalette.ivoryBg,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Row(
                    children: [
                      const HeritageCrest(size: 36),
                      const SizedBox(width: 10),
                      Text(app.tr('app_title'), style: AppTheme.serifTitle(context, size: 18)),
                    ],
                  ),
                  TextButton(
                    onPressed: widget.onComplete,
                    child: Text(app.tr('skip_btn'), style: const TextStyle(color: HeritagePalette.stoneGrey)),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Expanded(
                child: PageView.builder(
                  controller: _controller,
                  onPageChanged: (i) => setState(() => _page = i),
                  itemCount: _slides.length,
                  itemBuilder: (context, i) {
                    final s = _slides[i];
                    return SingleChildScrollView(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          ClipRRect(
                            borderRadius: BorderRadius.circular(18),
                            child: MonumentAssetImage(imageKey: s.key, height: 210),
                          ),
                          const SizedBox(height: 22),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                            decoration: BoxDecoration(
                              color: HeritagePalette.ytLavender,
                              borderRadius: BorderRadius.circular(20),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(s.icon, size: 15, color: HeritagePalette.ytPurpleDeep),
                                const SizedBox(width: 6),
                                Text(
                                  s.tag,
                                  style: const TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w800,
                                    letterSpacing: 1.0,
                                    color: HeritagePalette.ytPurpleDeep,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 12),
                          Text(app.tr(s.titleKey), style: AppTheme.serifTitle(context, size: 24)),
                          const SizedBox(height: 10),
                          Text(
                            app.tr(s.bodyKey),
                            style: const TextStyle(
                              fontSize: 15,
                              height: 1.5,
                              color: HeritagePalette.stoneGrey,
                            ),
                          ),
                        ],
                      ),
                    );
                  },
                ),
              ),
              const SizedBox(height: 8),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Row(
                    children: List.generate(
                      _slides.length,
                      (i) => AnimatedContainer(
                        duration: const Duration(milliseconds: 220),
                        margin: const EdgeInsets.only(right: 6),
                        width: _page == i ? 22 : 8,
                        height: 8,
                        decoration: BoxDecoration(
                          color: _page == i ? HeritagePalette.ytPurple : HeritagePalette.ytBorder,
                          borderRadius: BorderRadius.circular(4),
                        ),
                      ),
                    ),
                  ),
                  FilledButton(
                    style: FilledButton.styleFrom(
                      backgroundColor: HeritagePalette.ytPurpleDeep,
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 14),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                    onPressed: () {
                      if (_page < _slides.length - 1) {
                        _controller.nextPage(
                          duration: const Duration(milliseconds: 260),
                          curve: Curves.easeOut,
                        );
                      } else {
                        widget.onComplete();
                      }
                    },
                    child: Text(_page == _slides.length - 1 ? app.tr('get_started') : app.tr('next_btn')),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
